import uuid
from datetime import datetime, timezone

from flask import Blueprint, request
from botocore.exceptions import ClientError

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


manual_attendance_bp = Blueprint(
    "manual_attendance",
    __name__
)


VALID_STATUSES = {
    "present",
    "absent",
    "late",
    "excused"
}


# =========================================================
# DATABASE HELPERS
# =========================================================

def get_portal_item(pk, sk="PROFILE"):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": pk,
            "SK": sk
        }
    )

    return response.get("Item")


def get_session(session_id):
    table = get_table(Config.ATTENDANCE_TABLE)

    response = table.get_item(
        Key={
            "PK": f"SESSION#{session_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


def get_teacher_by_user_id(user_id):

    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "userId = :userId"
        ),
        ExpressionAttributeValues={
            ":entityType": "TEACHER",
            ":userId": user_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def get_student(student_id):

    return get_portal_item(
        f"STUDENT#{student_id}"
    )


def get_students_by_section(section_id):

    table = get_table(Config.PORTAL_TABLE)

    students = []

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType AND "
            "sectionId = :sectionId"
        ),
        "ExpressionAttributeValues": {
            ":entityType": "STUDENT",
            ":sectionId": section_id
        }
    }

    while True:

        response = table.scan(**scan_kwargs)

        students.extend(
            response.get("Items", [])
        )

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return students


def get_attendance_by_id(attendance_id):

    table = get_table(Config.ATTENDANCE_TABLE)

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType AND "
            "attendanceId = :attendanceId"
        ),
        "ExpressionAttributeValues": {
            ":entityType": "ATTENDANCE",
            ":attendanceId": attendance_id
        }
    }

    while True:

        response = table.scan(**scan_kwargs)

        items = response.get("Items", [])

        if items:
            return items[0]

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            return None

        scan_kwargs["ExclusiveStartKey"] = last_key


# =========================================================
# DATE AND SESSION VALIDATION
# =========================================================

def parse_datetime(value):

    if not value:
        return None

    try:

        if isinstance(value, datetime):
            parsed = value

        elif isinstance(value, str):

            parsed = datetime.fromisoformat(
                value.replace("Z", "+00:00")
            )

        else:
            return None

        if parsed.tzinfo is None:

            parsed = parsed.replace(
                tzinfo=timezone.utc
            )

        return parsed.astimezone(timezone.utc)

    except (ValueError, TypeError, AttributeError):

        return None


def is_expired(expires_at):

    expiry = parse_datetime(expires_at)

    if not expiry:
        return True

    return datetime.now(timezone.utc) >= expiry


def validate_session_for_marking(session):

    if session.get("attendanceLocked") is True:
        return {
            "success": False,
            "message": "Attendance for this session is locked."
        }, 409

    if session.get("status") != "active":
        return {
            "success": False,
            "message": "Attendance session is not active."
        }, 400

    if is_expired(session.get("expiresAt")):
        return {
            "success": False,
            "message": "Attendance session has expired."
        }, 400

    if not session.get("date"):
        return {
            "success": False,
            "message": "Attendance session date is missing."
        }, 400

    return None


# =========================================================
# ACTIVITY LOG
# =========================================================

def create_activity_log(
    user_id,
    role,
    action,
    resource_type,
    resource_id
):

    if not Config.ACTIVITY_LOGS_TABLE:
        return

    table = get_table(
        Config.ACTIVITY_LOGS_TABLE
    )

    now = datetime.now(timezone.utc).isoformat()

    log_id = str(uuid.uuid4())

    item = {
        "PK": f"USER#{user_id}",
        "SK": f"LOG#{now}#{log_id}",
        "entityType": "ACTIVITY_LOG",
        "logId": log_id,
        "userId": user_id,
        "role": role,
        "action": action,
        "resourceType": resource_type,
        "resourceId": resource_id,
        "createdAt": now
    }

    table.put_item(
        Item=item
    )


# =========================================================
# TEACHER VALIDATION
# =========================================================

def get_active_teacher():

    user_id = request.user.get("user_id")

    if not user_id:
        return None, {
            "success": False,
            "message": "Invalid authenticated user."
        }, 401

    teacher = get_teacher_by_user_id(user_id)

    if not teacher:
        return None, {
            "success": False,
            "message": "Teacher profile not found."
        }, 404

    if teacher.get("status") != "active":
        return None, {
            "success": False,
            "message": "Teacher account is inactive."
        }, 403

    return teacher, None, None


# =========================================================
# SAVE MANUAL ATTENDANCE
# =========================================================

@manual_attendance_bp.post(
    "/teacher/manual-attendance"
)
@token_required(["teacher"])
def save_manual_attendance():

    try:

        data = request.get_json(silent=True) or {}

        session_id = data.get("sessionId")

        if not isinstance(session_id, str):
            session_id = ""

        session_id = session_id.strip()

        attendance_list = data.get("attendance", [])

        # -------------------------------------------------
        # Request validation
        # -------------------------------------------------

        if not session_id:
            return {
                "success": False,
                "message": "Session ID is required."
            }, 400

        if not isinstance(attendance_list, list):
            return {
                "success": False,
                "message": "Attendance must be an array."
            }, 400

        if not attendance_list:
            return {
                "success": False,
                "message": "Attendance list cannot be empty."
            }, 400

        # -------------------------------------------------
        # Teacher
        # -------------------------------------------------

        teacher, error_response, error_code = (
            get_active_teacher()
        )

        if error_response:
            return error_response, error_code

        user_id = request.user.get("user_id")

        teacher_id = teacher.get("teacherId")

        # -------------------------------------------------
        # Session
        # -------------------------------------------------

        session = get_session(session_id)

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found."
            }, 404

        if session.get("teacherId") != teacher_id:
            return {
                "success": False,
                "message": "You are not authorized for this session."
            }, 403

        # -------------------------------------------------
        # Validate session
        # -------------------------------------------------

        validation_error = validate_session_for_marking(
            session
        )

        if validation_error:
            return validation_error

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        now = datetime.now(timezone.utc).isoformat()

        saved = []
        skipped = []

        # -------------------------------------------------
        # Process each student
        # -------------------------------------------------

        for record in attendance_list:

            if not isinstance(record, dict):

                skipped.append({
                    "studentId": "",
                    "message": "Invalid attendance record."
                })

                continue

            student_id = str(
                record.get("studentId", "")
            ).strip()

            # Every student defaults to Absent unless the teacher
            # explicitly selects another valid status.
            status = str(
                record.get("status") or "absent"
            ).strip().lower()

            # ---------------------------------------------
            # Student ID
            # ---------------------------------------------

            if not student_id:

                skipped.append({
                    "studentId": "",
                    "message": "Student ID is required."
                })

                continue

            # ---------------------------------------------
            # Status
            # ---------------------------------------------

            if status not in VALID_STATUSES:

                skipped.append({
                    "studentId": student_id,
                    "message": (
                        "Invalid status. Use present, absent, "
                        "late or excused."
                    )
                })

                continue

            # ---------------------------------------------
            # Student exists
            # ---------------------------------------------

            student = get_student(student_id)

            if not student:

                skipped.append({
                    "studentId": student_id,
                    "message": "Student not found."
                })

                continue

            # ---------------------------------------------
            # Student section validation
            # ---------------------------------------------

            if (
                student.get("sectionId")
                != session.get("sectionId")
            ):

                skipped.append({
                    "studentId": student_id,
                    "message": (
                        "Student does not belong to "
                        "this section."
                    )
                })

                continue

            # ---------------------------------------------
            # Student status
            # ---------------------------------------------

            if student.get("status") != "active":

                skipped.append({
                    "studentId": student_id,
                    "message": "Student account is inactive."
                })

                continue

            # ---------------------------------------------
            # Attendance key
            # ---------------------------------------------

            date = session.get("date")

            pk = f"STUDENT#{student_id}"

            sk = (
                f"ATTENDANCE#{date}#{session_id}"
            )

            # ---------------------------------------------
            # Create attendance
            # ---------------------------------------------

            attendance_id = str(uuid.uuid4())

            attendance = {
                "PK": pk,
                "SK": sk,
                "entityType": "ATTENDANCE",
                "attendanceId": attendance_id,
                "studentId": student_id,
                "subjectId": session.get("subjectId"),
                "sectionId": session.get("sectionId"),
                "sessionId": session_id,
                "date": date,
                "status": status,
                "source": "manual",
                "createdAt": now,
                "updatedAt": now,
                "markedBy": user_id,
                "markedByRole": "teacher"
            }

            # ---------------------------------------------
            # Conditional insert prevents duplicates
            # ---------------------------------------------

            try:

                attendance_table.put_item(
                    Item=attendance,
                    ConditionExpression=(
                        "attribute_not_exists(PK) "
                        "AND attribute_not_exists(SK)"
                    )
                )

                saved.append({
                    "attendanceId": attendance_id,
                    "studentId": student_id,
                    "status": status,
                    "source": "manual"
                })

            except ClientError as error:

                error_code = (
                    error.response
                    .get("Error", {})
                    .get("Code")
                )

                if error_code == "ConditionalCheckFailedException":

                    skipped.append({
                        "studentId": student_id,
                        "message": "Attendance already exists."
                    })

                    continue

                raise

        # -------------------------------------------------
        # Activity log
        # -------------------------------------------------

        if saved:

            create_activity_log(
                user_id=user_id,
                role="teacher",
                action="CREATE_MANUAL_ATTENDANCE",
                resource_type="ATTENDANCE_SESSION",
                resource_id=session_id
            )

        # -------------------------------------------------
        # Response
        # -------------------------------------------------

        return {
            "success": True,
            "message": "Manual attendance processed successfully.",
            "savedCount": len(saved),
            "skippedCount": len(skipped),
            "saved": saved,
            "skipped": skipped
        }, 201

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to save manual attendance.",
            "error": str(error)
        }, 500


# =========================================================
# GET ATTENDANCE FOR SESSION
# =========================================================

@manual_attendance_bp.get(
    "/teacher/manual-attendance/<session_id>"
)
@token_required(["teacher"])
def get_manual_attendance(session_id):

    try:

        # -------------------------------------------------
        # Teacher
        # -------------------------------------------------

        teacher, error_response, error_code = (
            get_active_teacher()
        )

        if error_response:
            return error_response, error_code

        # -------------------------------------------------
        # Session
        # -------------------------------------------------

        session = get_session(session_id)

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found."
            }, 404

        if (
            session.get("teacherId")
            != teacher.get("teacherId")
        ):

            return {
                "success": False,
                "message": "Access denied."
            }, 403

        # -------------------------------------------------
        # Students
        # -------------------------------------------------

        students = get_students_by_section(
            session.get("sectionId")
        )

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        attendance_records = []

        # -------------------------------------------------
        # Fetch attendance for every student
        # -------------------------------------------------

        for student in students:

            student_id = student.get("studentId")

            if not student_id:
                continue

            pk = f"STUDENT#{student_id}"

            sk = (
                f"ATTENDANCE#"
                f"{session.get('date')}#"
                f"{session_id}"
            )

            response = attendance_table.get_item(
                Key={
                    "PK": pk,
                    "SK": sk
                }
            )

            attendance = response.get("Item")

            attendance_records.append({

                "studentId": student_id,

                "name": student.get(
                    "name",
                    ""
                ),

                "admissionNumber": student.get(
                    "admissionNumber",
                    ""
                ),

                # Display Absent for students who have not scanned
                # or had a manual attendance record created yet.
                "status": (
                    attendance.get("status", "absent")
                    if attendance
                    else "absent"
                ),

                "hasRecord": bool(attendance),

                "attendanceId": (
                    attendance.get("attendanceId")
                    if attendance
                    else None
                ),

                "source": (
                    attendance.get("source")
                    if attendance
                    else None
                )

            })

        # -------------------------------------------------
        # Response
        # -------------------------------------------------

        return {
            "success": True,

            "session": {
                "sessionId": session.get("sessionId"),
                "subjectId": session.get("subjectId"),
                "sectionId": session.get("sectionId"),
                "date": session.get("date"),

                "attendanceLocked": session.get(
                    "attendanceLocked",
                    False
                ),

                "status": session.get("status"),

                "expiresAt": session.get("expiresAt")
            },

            "students": attendance_records

        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to get attendance.",
            "error": str(error)
        }, 500


# =========================================================
# UPDATE ATTENDANCE
# =========================================================

@manual_attendance_bp.put(
    "/teacher/manual-attendance/<attendance_id>"
)
@token_required(["teacher"])
def update_attendance(attendance_id):

    try:

        data = request.get_json(silent=True) or {}

        status = str(
            data.get("status", "")
        ).strip().lower()

        # -------------------------------------------------
        # Validate status
        # -------------------------------------------------

        if status not in VALID_STATUSES:

            return {
                "success": False,
                "message": (
                    "Invalid status. Use present, absent, "
                    "late or excused."
                )
            }, 400

        # -------------------------------------------------
        # Teacher
        # -------------------------------------------------

        teacher, error_response, error_code = (
            get_active_teacher()
        )

        if error_response:
            return error_response, error_code

        user_id = request.user.get("user_id")

        # -------------------------------------------------
        # Find attendance record
        # -------------------------------------------------

        attendance = get_attendance_by_id(
            attendance_id
        )

        if not attendance:

            return {
                "success": False,
                "message": "Attendance record not found."
            }, 404

        # -------------------------------------------------
        # Session
        # -------------------------------------------------

        session = get_session(
            attendance.get("sessionId")
        )

        if not session:

            return {
                "success": False,
                "message": "Attendance session not found."
            }, 404

        # -------------------------------------------------
        # Verify teacher ownership
        # -------------------------------------------------

        if (
            session.get("teacherId")
            != teacher.get("teacherId")
        ):

            return {
                "success": False,
                "message": "Access denied."
            }, 403

        # -------------------------------------------------
        # Validate session
        # -------------------------------------------------

        validation_error = validate_session_for_marking(
            session
        )

        if validation_error:
            return validation_error

        # -------------------------------------------------
        # Update attendance
        # -------------------------------------------------

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        now = datetime.now(timezone.utc).isoformat()

        attendance_table.update_item(
            Key={
                "PK": attendance["PK"],
                "SK": attendance["SK"]
            },

            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),

            ExpressionAttributeNames={
                "#status": "status"
            },

            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now,
                ":updatedBy": user_id
            }
        )

        # -------------------------------------------------
        # Activity log
        # -------------------------------------------------

        create_activity_log(
            user_id=user_id,
            role="teacher",
            action="UPDATE_ATTENDANCE",
            resource_type="ATTENDANCE",
            resource_id=attendance_id
        )

        # -------------------------------------------------
        # Response
        # -------------------------------------------------

        return {
            "success": True,
            "message": "Attendance updated successfully.",
            "attendanceId": attendance_id,
            "status": status,
            "source": attendance.get("source")
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to update attendance.",
            "error": str(error)
        }, 500


# =========================================================
# LOCK ATTENDANCE
# =========================================================

@manual_attendance_bp.post(
    "/teacher/manual-attendance/<session_id>/lock"
)
@token_required(["teacher"])
def lock_attendance(session_id):

    try:

        # -------------------------------------------------
        # Teacher
        # -------------------------------------------------

        teacher, error_response, error_code = (
            get_active_teacher()
        )

        if error_response:
            return error_response, error_code

        user_id = request.user.get("user_id")

        # -------------------------------------------------
        # Session
        # -------------------------------------------------

        session = get_session(session_id)

        if not session:

            return {
                "success": False,
                "message": "Attendance session not found."
            }, 404

        # -------------------------------------------------
        # Ownership
        # -------------------------------------------------

        if (
            session.get("teacherId")
            != teacher.get("teacherId")
        ):

            return {
                "success": False,
                "message": "Access denied."
            }, 403

        # -------------------------------------------------
        # Already locked
        # -------------------------------------------------

        if session.get("attendanceLocked") is True:

            return {
                "success": False,
                "message": "Attendance is already locked."
            }, 409

        if session.get("status") != "active":

            return {
                "success": False,
                "message": "Attendance session is not active."
            }, 400

        # -------------------------------------------------
        # Lock session
        # -------------------------------------------------

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        now = datetime.now(timezone.utc).isoformat()

        try:

            attendance_table.update_item(

                Key={
                    "PK": f"SESSION#{session_id}",
                    "SK": "PROFILE"
                },

                UpdateExpression=(
                    "SET attendanceLocked = :locked, "
                    "lockedAt = :lockedAt, "
                    "lockedBy = :lockedBy, "
                    "updatedAt = :updatedAt"
                ),

                ConditionExpression=(
                    "attribute_not_exists(attendanceLocked) "
                    "OR attendanceLocked = :unlocked"
                ),

                ExpressionAttributeValues={
                    ":locked": True,
                    ":unlocked": False,
                    ":lockedAt": now,
                    ":lockedBy": user_id,
                    ":updatedAt": now
                }
            )

        except ClientError as error:

            error_code = (
                error.response
                .get("Error", {})
                .get("Code")
            )

            if error_code == "ConditionalCheckFailedException":

                return {
                    "success": False,
                    "message": "Attendance is already locked."
                }, 409

            raise

        # -------------------------------------------------
        # Activity log
        # -------------------------------------------------

        create_activity_log(
            user_id=user_id,
            role="teacher",
            action="LOCK_ATTENDANCE",
            resource_type="ATTENDANCE_SESSION",
            resource_id=session_id
        )

        # -------------------------------------------------
        # Response
        # -------------------------------------------------

        return {
            "success": True,
            "message": "Attendance locked successfully.",
            "sessionId": session_id
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to lock attendance.",
            "error": str(error)
        }, 500