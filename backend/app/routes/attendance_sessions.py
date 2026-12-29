import uuid
from datetime import datetime, timezone, timedelta

from flask import Blueprint, request
from boto3.dynamodb.conditions import Attr
from botocore.exceptions import ClientError

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


attendance_session_bp = Blueprint(
    "attendance_sessions",
    __name__,
    url_prefix="/teacher"
)


# ============================================================
# COMMON HELPERS
# ============================================================

def get_portal_item(pk, sk="PROFILE"):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": pk,
            "SK": sk
        }
    )

    return response.get("Item")


def scan_all_items(table, filter_expression):
    """
    Scan all DynamoDB pages matching the supplied filter.
    """

    items = []

    scan_kwargs = {
        "FilterExpression": filter_expression
    }

    while True:

        response = table.scan(**scan_kwargs)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def get_teacher_by_user_id(user_id):
    """
    Find teacher profile using the logged-in user's ID.
    """

    table = get_table(Config.PORTAL_TABLE)

    items = scan_all_items(
        table,
        Attr("entityType").eq("TEACHER") &
        Attr("userId").eq(user_id)
    )

    if not items:
        return None

    return items[0]


def get_current_teacher():
    """
    Resolve the teacher from the JWT user ID.
    """

    user_id = request.user.get("user_id")

    if not user_id:
        return None, (
            {
                "success": False,
                "message": "User ID missing from authentication token"
            },
            401
        )

    teacher = get_teacher_by_user_id(user_id)

    if not teacher:
        return None, (
            {
                "success": False,
                "message": "Teacher profile not found"
            },
            404
        )

    if teacher.get("status") != "active":
        return None, (
            {
                "success": False,
                "message": "Teacher account is inactive"
            },
            403
        )

    teacher_id = teacher.get("teacherId")

    if not teacher_id:
        return None, (
            {
                "success": False,
                "message": "Teacher profile is missing teacherId"
            },
            500
        )

    return teacher, None


# ============================================================
# ATTENDANCE SESSION HELPERS
# ============================================================

def get_session(session_id):

    table = get_table(Config.ATTENDANCE_TABLE)

    response = table.get_item(
        Key={
            "PK": f"SESSION#{session_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")



def get_students_by_section(section_id):
    """Return active students assigned to the supplied section."""

    portal_table = get_table(Config.PORTAL_TABLE)

    students = scan_all_items(
        portal_table,
        Attr("entityType").eq("STUDENT") &
        Attr("sectionId").eq(section_id)
    )

    return [
        student for student in students
        if student.get("studentId")
        and student.get("status") == "active"
    ]


def create_missing_absent_records(session):
    """Create absent records for roster students without attendance.

    Existing manual and QR records are preserved. Conditional writes make
    this operation safe to retry if a previous close was interrupted.
    """

    attendance_table = get_table(Config.ATTENDANCE_TABLE)
    students = get_students_by_section(session.get("sectionId"))
    now = datetime.now(timezone.utc).isoformat()
    date = session.get("date")
    session_id = session.get("sessionId")

    saved_absent = 0
    existing_records = 0

    for student in students:
        student_id = student.get("studentId")
        pk = f"STUDENT#{student_id}"
        sk = f"ATTENDANCE#{date}#{session_id}"

        attendance = {
            "PK": pk,
            "SK": sk,
            "entityType": "ATTENDANCE",
            "attendanceId": str(uuid.uuid4()),
            "studentId": student_id,
            "subjectId": session.get("subjectId"),
            "sectionId": session.get("sectionId"),
            "sessionId": session_id,
            "date": date,
            "status": "absent",
            "source": "auto",
            "createdAt": now,
            "updatedAt": now,
            "markedBy": session.get("teacherId"),
            "markedByRole": "system"
        }

        try:
            attendance_table.put_item(
                Item=attendance,
                ConditionExpression=(
                    "attribute_not_exists(PK) AND "
                    "attribute_not_exists(SK)"
                )
            )
            saved_absent += 1

        except ClientError as error:
            error_code = error.response.get("Error", {}).get("Code")
            if error_code == "ConditionalCheckFailedException":
                existing_records += 1
                continue
            raise

    return saved_absent, existing_records


def is_session_expired(session):

    expires_at = session.get("expiresAt")

    if not expires_at:
        return False

    try:

        expiry_time = datetime.fromisoformat(
            expires_at.replace("Z", "+00:00")
        )

        if expiry_time.tzinfo is None:
            expiry_time = expiry_time.replace(
                tzinfo=timezone.utc
            )

        return datetime.now(timezone.utc) >= expiry_time

    except (ValueError, TypeError):
        return False


def expire_session(session):

    if session.get("status") != "active":
        return session

    if not is_session_expired(session):
        return session

    now = datetime.now(timezone.utc).isoformat()

    table = get_table(Config.ATTENDANCE_TABLE)

    response = table.update_item(
        Key={
            "PK": f"SESSION#{session['sessionId']}",
            "SK": "PROFILE"
        },
        UpdateExpression=(
            "SET #status = :status, "
            "closedAt = :closedAt, "
            "updatedAt = :updatedAt"
        ),
        ExpressionAttributeNames={
            "#status": "status"
        },
        ExpressionAttributeValues={
            ":status": "expired",
            ":closedAt": now,
            ":updatedAt": now
        },
        ReturnValues="ALL_NEW"
    )

    return response.get("Attributes", session)


def get_active_teacher_sessions(teacher_id):

    table = get_table(Config.ATTENDANCE_TABLE)

    sessions = scan_all_items(
        table,
        Attr("entityType").eq("ATTENDANCE_SESSION") &
        Attr("teacherId").eq(teacher_id) &
        Attr("status").eq("active")
    )

    active_sessions = []

    for session in sessions:

        session = expire_session(session)

        if session.get("status") == "active":
            active_sessions.append(session)

    return active_sessions


# ============================================================
# GET TEACHER'S ASSIGNED TIMETABLE CLASSES
#
# GET /teacher/attendance-classes
#
# Called when teacher opens Attendance page.
# ============================================================

@attendance_session_bp.get("/attendance-classes")
@token_required(["teacher"])
def get_teacher_attendance_classes():

    try:

        teacher, error_response = get_current_teacher()

        if error_response:
            return error_response

        teacher_id = teacher.get("teacherId")

        portal_table = get_table(Config.PORTAL_TABLE)

        # ----------------------------------------------------
        # Fetch teacher's published timetable records
        # ----------------------------------------------------

        timetable_items = scan_all_items(
            portal_table,
            Attr("entityType").eq("TIMETABLE") &
            Attr("teacherId").eq(teacher_id) &
            Attr("status").eq("active") &
            Attr("publicationStatus").eq("published")
        )

        classes = []

        # ----------------------------------------------------
        # Enrich timetable records
        # ----------------------------------------------------

        for timetable in timetable_items:

            timetable_id = timetable.get("timetableId")
            subject_id = timetable.get("subjectId")
            section_id = timetable.get("sectionId")

            if not timetable_id or not subject_id or not section_id:
                continue

            subject = get_portal_item(
                f"SUBJECT#{subject_id}"
            )

            section = get_portal_item(
                f"SECTION#{section_id}"
            )

            if not subject or not section:
                continue

            if subject.get("status") != "active":
                continue

            if section.get("status") != "active":
                continue

            subject_name = (
                subject.get("name")
                or subject.get("subjectName")
                or "Unknown Subject"
            )

            subject_code = subject.get("subjectCode", "")

            section_name = (
                section.get("name")
                or section.get("sectionName")
                or ""
            )

            # ------------------------------------------------
            # Optional course information
            # ------------------------------------------------

            course_id = timetable.get("courseId")

            course = None

            if course_id:
                course = get_portal_item(
                    f"COURSE#{course_id}"
                )

            course_name = ""

            if course:
                course_name = (
                    course.get("name")
                    or course.get("courseName")
                    or ""
                )

            # ------------------------------------------------
            # Optional classroom information
            # ------------------------------------------------

            classroom_id = timetable.get("classroomId")

            classroom = None

            if classroom_id:
                classroom = get_portal_item(
                    f"CLASSROOM#{classroom_id}"
                )

            classroom_name = ""

            if classroom:
                classroom_name = (
                    classroom.get("name")
                    or classroom.get("classroomName")
                    or classroom.get("roomName")
                    or ""
                )

            # ------------------------------------------------
            # Build response
            # ------------------------------------------------

            classes.append({

                "id": timetable_id,
                "timetableId": timetable_id,

                "teacherId": teacher_id,

                "subjectId": subject_id,
                "subjectName": subject_name,
                "subjectCode": subject_code,

                "sectionId": section_id,
                "sectionName": section_name,

                "courseId": course_id,
                "courseName": course_name,

                "classroomId": classroom_id,
                "classroomName": classroom_name,

                "academicYearId": timetable.get(
                    "academicYearId"
                ),

                "semesterId": timetable.get(
                    "semesterId"
                ),

                "day": timetable.get("day"),
                "period": timetable.get("period"),

                "startTime": timetable.get("startTime"),
                "endTime": timetable.get("endTime"),

                "durationMinutes": timetable.get(
                    "durationMinutes"
                ),

                "publicationStatus": timetable.get(
                    "publicationStatus"
                ),

                "status": timetable.get("status")

            })

        # ----------------------------------------------------
        # Sort timetable
        # ----------------------------------------------------

        day_order = {
            "monday": 1,
            "tuesday": 2,
            "wednesday": 3,
            "thursday": 4,
            "friday": 5,
            "saturday": 6,
            "sunday": 7
        }

        classes.sort(
            key=lambda item: (
                day_order.get(
                    str(item.get("day", "")).lower(),
                    99
                ),
                int(item.get("period") or 0),
                str(item.get("startTime") or "")
            )
        )

        return {
            "success": True,
            "message": "Assigned timetable classes fetched successfully",
            "count": len(classes),
            "classes": classes,
            "data": classes
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to fetch assigned timetable classes",
            "error": str(error),
            "classes": []
        }, 500


# ============================================================
# CREATE ATTENDANCE SESSION
#
# POST /teacher/attendance-sessions
#
# Called when teacher selects a timetable class.
# ============================================================

@attendance_session_bp.post("/attendance-sessions")
@token_required(["teacher"])
def create_attendance_session():

    data = request.get_json(silent=True) or {}

    subject_id = str(
        data.get("subjectId", "")
    ).strip()

    section_id = str(
        data.get("sectionId", "")
    ).strip()

    timetable_id = str(
        data.get("timetableId", "")
    ).strip()

    try:

        duration_minutes = int(
            data.get("durationMinutes", 120)
        )

    except (TypeError, ValueError):

        return {
            "success": False,
            "message": "durationMinutes must be an integer"
        }, 400

    # --------------------------------------------------------
    # Validate required fields
    # --------------------------------------------------------

    if not subject_id or not section_id or not timetable_id:

        return {
            "success": False,
            "message": (
                "subjectId, sectionId and timetableId are required"
            )
        }, 400

    # --------------------------------------------------------
    # Validate duration
    # --------------------------------------------------------

    if duration_minutes < 1 or duration_minutes > 120:

        return {
            "success": False,
            "message": "durationMinutes must be between 1 and 120"
        }, 400

    try:

        teacher, error_response = get_current_teacher()

        if error_response:
            return error_response

        teacher_id = teacher.get("teacherId")

        # ----------------------------------------------------
        # Get subject
        # ----------------------------------------------------

        subject = get_portal_item(
            f"SUBJECT#{subject_id}"
        )

        if not subject:
            return {
                "success": False,
                "message": "Subject not found"
            }, 404

        # ----------------------------------------------------
        # Get section
        # ----------------------------------------------------

        section = get_portal_item(
            f"SECTION#{section_id}"
        )

        if not section:
            return {
                "success": False,
                "message": "Section not found"
            }, 404

        # ----------------------------------------------------
        # Get timetable
        # ----------------------------------------------------

        timetable = get_portal_item(
            f"TIMETABLE#{timetable_id}"
        )

        if not timetable:
            return {
                "success": False,
                "message": "Timetable not found"
            }, 404

        # ----------------------------------------------------
        # Validate active records
        # ----------------------------------------------------

        if subject.get("status") != "active":

            return {
                "success": False,
                "message": "Subject is inactive"
            }, 400

        if section.get("status") != "active":

            return {
                "success": False,
                "message": "Section is inactive"
            }, 400

        if timetable.get("status") != "active":

            return {
                "success": False,
                "message": "Timetable is inactive"
            }, 400

        # ----------------------------------------------------
        # Validate published timetable
        # ----------------------------------------------------

        if timetable.get("publicationStatus") != "published":

            return {
                "success": False,
                "message": "This timetable has not been published"
            }, 403

        # ----------------------------------------------------
        # Verify teacher ownership
        # ----------------------------------------------------

        if timetable.get("teacherId") != teacher_id:

            return {
                "success": False,
                "message": "You are not assigned to this timetable"
            }, 403

        # ----------------------------------------------------
        # Verify subject
        # ----------------------------------------------------

        if timetable.get("subjectId") != subject_id:

            return {
                "success": False,
                "message": "Subject does not match timetable"
            }, 400

        # ----------------------------------------------------
        # Verify section
        # ----------------------------------------------------

        if timetable.get("sectionId") != section_id:

            return {
                "success": False,
                "message": "Section does not match timetable"
            }, 400

        # ----------------------------------------------------
        # Prevent multiple active sessions
        # ----------------------------------------------------

        active_sessions = get_active_teacher_sessions(
            teacher_id
        )

        if active_sessions:

            return {
                "success": False,
                "message": (
                    "You already have an active attendance session. "
                    "Close it before starting another session."
                ),
                "activeSession": active_sessions[0]
            }, 409

        # ----------------------------------------------------
        # Create attendance session
        # ----------------------------------------------------

        session_id = str(uuid.uuid4())

        now = datetime.now(timezone.utc)

        expires_at = now + timedelta(
            minutes=duration_minutes
        )

        session = {

            "PK": f"SESSION#{session_id}",
            "SK": "PROFILE",

            "entityType": "ATTENDANCE_SESSION",

            "sessionId": session_id,

            "teacherId": teacher_id,

            "subjectId": subject_id,
            "sectionId": section_id,
            "timetableId": timetable_id,

            "courseId": timetable.get("courseId"),
            "academicYearId": timetable.get("academicYearId"),
            "semesterId": timetable.get("semesterId"),

            "date": now.date().isoformat(),

            "startTime": now.isoformat(),

            "expiresAt": expires_at.isoformat(),

            "durationMinutes": duration_minutes,

            "status": "active",

            "isLocked": False,

            "createdAt": now.isoformat(),
            "updatedAt": now.isoformat()
        }

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        attendance_table.put_item(
            Item=session,
            ConditionExpression=(
                "attribute_not_exists(PK) AND "
                "attribute_not_exists(SK)"
            )
        )

        return {
            "success": True,
            "message": "Attendance session started successfully",
            "session": session,
            "data": session
        }, 201

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to start attendance session",
            "error": str(error)
        }, 500


# ============================================================
# LIST TEACHER ATTENDANCE SESSIONS
#
# GET /teacher/attendance-sessions
# ============================================================

@attendance_session_bp.get("/attendance-sessions")
@token_required(["teacher"])
def get_attendance_sessions():

    try:

        teacher, error_response = get_current_teacher()

        if error_response:
            return error_response

        teacher_id = teacher.get("teacherId")

        table = get_table(
            Config.ATTENDANCE_TABLE
        )

        sessions = scan_all_items(
            table,
            Attr("entityType").eq("ATTENDANCE_SESSION") &
            Attr("teacherId").eq(teacher_id)
        )

        # ----------------------------------------------------
        # Automatically expire sessions
        # ----------------------------------------------------

        updated_sessions = []

        for session in sessions:

            if (
                session.get("status") == "active"
                and is_session_expired(session)
            ):
                session = expire_session(session)

            updated_sessions.append(session)

        updated_sessions.sort(
            key=lambda item: item.get("createdAt", ""),
            reverse=True
        )

        return {
            "success": True,
            "count": len(updated_sessions),
            "sessions": updated_sessions,
            "data": updated_sessions
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to fetch attendance sessions",
            "error": str(error)
        }, 500


# ============================================================
# GET SINGLE ATTENDANCE SESSION
#
# GET /teacher/attendance-sessions/<session_id>
# ============================================================

@attendance_session_bp.get(
    "/attendance-sessions/<session_id>"
)
@token_required(["teacher"])
def get_attendance_session(session_id):

    try:

        session = get_session(session_id)

        if not session:

            return {
                "success": False,
                "message": "Attendance session not found"
            }, 404

        teacher, error_response = get_current_teacher()

        if error_response:
            return error_response

        teacher_id = teacher.get("teacherId")

        # ----------------------------------------------------
        # Verify ownership
        # ----------------------------------------------------

        if session.get("teacherId") != teacher_id:

            return {
                "success": False,
                "message": "Access denied"
            }, 403

        # ----------------------------------------------------
        # Automatically expire session
        # ----------------------------------------------------

        if (
            session.get("status") == "active"
            and is_session_expired(session)
        ):

            session = expire_session(session)

        return {
            "success": True,
            "session": session,
            "data": session
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to fetch attendance session",
            "error": str(error)
        }, 500


# ============================================================
# CLOSE ATTENDANCE SESSION
#
# PUT /teacher/attendance-sessions/<session_id>/close
# ============================================================

@attendance_session_bp.put(
    "/attendance-sessions/<session_id>/close"
)
@token_required(["teacher"])
def close_attendance_session(session_id):
    try:
        session = get_session(session_id)

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found"
            }, 404

        teacher, error_response = get_current_teacher()
        if error_response:
            return error_response

        teacher_id = teacher.get("teacherId")

        if session.get("teacherId") != teacher_id:
            return {
                "success": False,
                "message": "Access denied"
            }, 403

        if session.get("status") == "expired":
            return {
                "success": False,
                "message": "Attendance session has already expired"
            }, 409

        table = get_table(Config.ATTENDANCE_TABLE)
        now = datetime.now(timezone.utc).isoformat()

        # Close first so QR scans and manual submissions are rejected
        # while missing Absent records are being created.
        if session.get("status") != "closed":
            try:
                response = table.update_item(
                    Key={
                        "PK": f"SESSION#{session_id}",
                        "SK": "PROFILE"
                    },
                    UpdateExpression=(
                        "SET #status = :closed, "
                        "closedAt = :closedAt, "
                        "updatedAt = :updatedAt"
                    ),
                    ExpressionAttributeNames={
                        "#status": "status"
                    },
                    ExpressionAttributeValues={
                        ":closed": "closed",
                        ":active": "active",
                        ":closedAt": now,
                        ":updatedAt": now
                    },
                    ConditionExpression=(
                        "attribute_exists(PK) AND #status = :active"
                    ),
                    ReturnValues="ALL_NEW"
                )
                session = response.get("Attributes", session)

            except ClientError as error:
                error_code = error.response.get("Error", {}).get("Code")
                if error_code != "ConditionalCheckFailedException":
                    raise

                # Another close request may have completed concurrently.
                session = get_session(session_id)
                if not session or session.get("status") != "closed":
                    return {
                        "success": False,
                        "message": "Attendance session could not be closed"
                    }, 409

        # Safe to run again if a previous request closed the session but
        # failed part-way through creating the remaining Absent records.
        saved_absent, existing_records = create_missing_absent_records(
            session
        )

        final_session = get_session(session_id)

        return {
            "success": True,
            "message": "Attendance session closed successfully",
            "savedAbsentCount": saved_absent,
            "existingAttendanceCount": existing_records,
            "session": final_session,
            "data": final_session
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to close attendance session",
            "error": str(error)
        }, 500
