import uuid
from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required

from app.services.notification_service import (
    create_notification
)


correction_bp = Blueprint(
    "correction",
    __name__
)


# =========================================================
# HELPERS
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


def get_student_by_user_id(user_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "userId = :userId"
        ),
        ExpressionAttributeValues={
            ":entityType": "STUDENT",
            ":userId": user_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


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


def get_attendance_by_id(attendance_id):
    table = get_table(Config.ATTENDANCE_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "attendanceId = :attendanceId"
        ),
        ExpressionAttributeValues={
            ":entityType": "ATTENDANCE",
            ":attendanceId": attendance_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def get_correction(request_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": f"CORRECTION#{request_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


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
    table = get_table(Config.ACTIVITY_LOGS_TABLE)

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

    table.put_item(Item=item)


# =========================================================
# STUDENT - CREATE CORRECTION REQUEST
# =========================================================

@correction_bp.post(
    "/student/correction-requests"
)
@token_required(["student"])
def create_correction_request():

    try:

        data = request.get_json(
            silent=True
        ) or {}

        attendance_id = str(
            data.get("attendanceId", "")
        ).strip()

        requested_status = str(
            data.get("requestedStatus", "")
        ).strip().lower()

        reason = str(
            data.get("reason", "")
        ).strip()

        if not attendance_id:
            return {
                "success": False,
                "message": "Attendance ID is required"
            }, 400

        if requested_status not in {
            "present",
            "absent",
            "late",
            "excused"
        }:
            return {
                "success": False,
                "message": "Invalid requested status"
            }, 400

        if not reason:
            return {
                "success": False,
                "message": "Correction reason is required"
            }, 400

        if len(reason) < 5:
            return {
                "success": False,
                "message": (
                    "Please provide a meaningful reason"
                )
            }, 400

        user_id = request.user.get("user_id")

        student = get_student_by_user_id(user_id)

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        if student.get("status") != "active":
            return {
                "success": False,
                "message": "Student account is inactive"
            }, 403

        student_id = student.get("studentId")

        # -------------------------------------------------
        # ATTENDANCE
        # -------------------------------------------------

        attendance = get_attendance_by_id(
            attendance_id
        )

        if not attendance:
            return {
                "success": False,
                "message": "Attendance record not found"
            }, 404

        if attendance.get("studentId") != student_id:
            return {
                "success": False,
                "message": (
                    "You can only request correction "
                    "for your own attendance"
                )
            }, 403

        current_status = attendance.get("status")

        if current_status == requested_status:
            return {
                "success": False,
                "message": (
                    "Requested status is the same "
                    "as current attendance"
                )
            }, 400

        # -------------------------------------------------
        # CHECK EXISTING PENDING REQUEST
        # -------------------------------------------------

        correction_table = get_table(
            Config.PORTAL_TABLE
        )

        response = correction_table.scan(
            FilterExpression=(
                "entityType = :entityType AND "
                "attendanceId = :attendanceId AND "
                "studentId = :studentId AND "
                "#status = :status"
            ),
            ExpressionAttributeNames={
                "#status": "status"
            },
            ExpressionAttributeValues={
                ":entityType": "CORRECTION_REQUEST",
                ":attendanceId": attendance_id,
                ":studentId": student_id,
                ":status": "pending"
            }
        )

        if response.get("Items"):
            return {
                "success": False,
                "message": (
                    "A correction request is already "
                    "pending for this attendance"
                )
            }, 409

        # -------------------------------------------------
        # GET TEACHER FROM ATTENDANCE SESSION
        # -------------------------------------------------

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        session_response = attendance_table.get_item(
            Key={
                "PK": (
                    f"SESSION#"
                    f"{attendance.get('sessionId')}"
                ),
                "SK": "PROFILE"
            }
        )

        session = session_response.get("Item")

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found"
            }, 404

        teacher_id = session.get("teacherId")

        teacher = get_portal_item(
            f"TEACHER#{teacher_id}"
        )

        if not teacher:
            return {
                "success": False,
                "message": "Teacher profile not found"
            }, 404

        teacher_user_id = teacher.get("userId")

        if not teacher_user_id:
            return {
                "success": False,
                "message": "Teacher user account not found"
            }, 404

        # -------------------------------------------------
        # CREATE CORRECTION REQUEST
        # -------------------------------------------------

        request_id = str(uuid.uuid4())

        now = datetime.now(
            timezone.utc
        ).isoformat()

        correction = {
            "PK": f"CORRECTION#{request_id}",
            "SK": "PROFILE",
            "entityType": "CORRECTION_REQUEST",
            "requestId": request_id,
            "studentId": student_id,
            "attendanceId": attendance_id,
            "teacherId": teacher_id,
            "currentStatus": current_status,
            "requestedStatus": requested_status,
            "reason": reason,
            "status": "pending",
            "teacherComment": "",
            "createdAt": now,
            "updatedAt": now
        }

        correction_table.put_item(
            Item=correction
        )

        # -------------------------------------------------
        # NOTIFY TEACHER
        # -------------------------------------------------

        create_notification(
            user_id=teacher_user_id,
            title="Attendance Correction Request",
            message=(
                f"Student {student.get('name', '')} "
                "has submitted an attendance "
                "correction request."
            ),
            notification_type="CORRECTION",
            related_id=request_id
        )

        # -------------------------------------------------
        # ACTIVITY LOG
        # -------------------------------------------------

        create_activity_log(
            user_id=user_id,
            role="student",
            action="CREATE_CORRECTION_REQUEST",
            resource_type="CORRECTION_REQUEST",
            resource_id=request_id
        )

        return {
            "success": True,
            "message": (
                "Correction request submitted successfully"
            ),
            "request": correction
        }, 201

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to create correction request"
            ),
            "error": str(error)
        }, 500


# =========================================================
# STUDENT - LIST MY REQUESTS
# =========================================================

@correction_bp.get(
    "/student/correction-requests"
)
@token_required(["student"])
def student_correction_requests():

    try:

        user_id = request.user.get("user_id")

        student = get_student_by_user_id(user_id)

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        table = get_table(Config.PORTAL_TABLE)

        response = table.scan(
            FilterExpression=(
                "entityType = :entityType AND "
                "studentId = :studentId"
            ),
            ExpressionAttributeValues={
                ":entityType": "CORRECTION_REQUEST",
                ":studentId": student.get("studentId")
            }
        )

        requests = response.get("Items", [])

        requests.sort(
            key=lambda item: item.get("createdAt", ""),
            reverse=True
        )

        return {
            "success": True,
            "requests": requests
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get correction requests"
            ),
            "error": str(error)
        }, 500


# =========================================================
# TEACHER - LIST PENDING REQUESTS
# =========================================================

@correction_bp.get(
    "/teacher/correction-requests"
)
@token_required(["teacher"])
def teacher_correction_requests():

    try:

        user_id = request.user.get("user_id")

        teacher = get_teacher_by_user_id(user_id)

        if not teacher:
            return {
                "success": False,
                "message": "Teacher profile not found"
            }, 404

        teacher_id = teacher.get("teacherId")

        table = get_table(Config.PORTAL_TABLE)

        response = table.scan(
            FilterExpression=(
                "entityType = :entityType AND "
                "teacherId = :teacherId"
            ),
            ExpressionAttributeValues={
                ":entityType": "CORRECTION_REQUEST",
                ":teacherId": teacher_id
            }
        )

        requests = response.get("Items", [])

        requests.sort(
            key=lambda item: item.get("createdAt", ""),
            reverse=True
        )

        return {
            "success": True,
            "requests": requests
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get correction requests"
            ),
            "error": str(error)
        }, 500


# =========================================================
# TEACHER - APPROVE / REJECT
# =========================================================

@correction_bp.put(
    "/teacher/correction-requests/<request_id>"
)
@token_required(["teacher"])
def review_correction_request(request_id):

    try:

        data = request.get_json(
            silent=True
        ) or {}

        decision = str(
            data.get("decision", "")
        ).strip().lower()

        teacher_comment = str(
            data.get("teacherComment", "")
        ).strip()

        if decision not in {
            "approved",
            "rejected"
        }:
            return {
                "success": False,
                "message": (
                    "Decision must be approved or rejected"
                )
            }, 400

        user_id = request.user.get("user_id")

        teacher = get_teacher_by_user_id(user_id)

        if not teacher:
            return {
                "success": False,
                "message": "Teacher profile not found"
            }, 404

        teacher_id = teacher.get("teacherId")

        correction = get_correction(request_id)

        if not correction:
            return {
                "success": False,
                "message": "Correction request not found"
            }, 404

        if correction.get("teacherId") != teacher_id:
            return {
                "success": False,
                "message": "Access denied"
            }, 403

        if correction.get("status") != "pending":
            return {
                "success": False,
                "message": (
                    "This correction request "
                    "has already been reviewed"
                )
            }, 409

        now = datetime.now(
            timezone.utc
        ).isoformat()

        table = get_table(Config.PORTAL_TABLE)

        # -------------------------------------------------
        # APPROVE
        # -------------------------------------------------

        if decision == "approved":

            attendance_id = correction.get("attendanceId")

            attendance = get_attendance_by_id(
                attendance_id
            )

            if not attendance:
                return {
                    "success": False,
                    "message": (
                        "Attendance record no longer exists"
                    )
                }, 404

            attendance_table = get_table(
                Config.ATTENDANCE_TABLE
            )

            attendance_table.update_item(
                Key={
                    "PK": attendance["PK"],
                    "SK": attendance["SK"]
                },
                UpdateExpression=(
                    "SET #status = :status, "
                    "updatedAt = :updatedAt, "
                    "updatedBy = :updatedBy, "
                    "updateSource = :source"
                ),
                ExpressionAttributeNames={
                    "#status": "status"
                },
                ExpressionAttributeValues={
                    ":status": correction.get(
                        "requestedStatus"
                    ),
                    ":updatedAt": now,
                    ":updatedBy": user_id,
                    ":source": "correction_approved"
                }
            )

        # -------------------------------------------------
        # UPDATE CORRECTION
        # -------------------------------------------------

        table.update_item(
            Key={
                "PK": f"CORRECTION#{request_id}",
                "SK": "PROFILE"
            },
            UpdateExpression=(
                "SET #status = :status, "
                "teacherComment = :comment, "
                "updatedAt = :updatedAt, "
                "reviewedBy = :reviewedBy, "
                "reviewedAt = :reviewedAt"
            ),
            ExpressionAttributeNames={
                "#status": "status"
            },
            ExpressionAttributeValues={
                ":status": decision,
                ":comment": teacher_comment,
                ":updatedAt": now,
                ":reviewedBy": user_id,
                ":reviewedAt": now
            }
        )

        # -------------------------------------------------
        # STUDENT NOTIFICATION
        # -------------------------------------------------

        student = get_portal_item(
            f"STUDENT#{correction.get('studentId')}"
        )

        if student:

            student_user_id = student.get("userId")

            if student_user_id:

                if decision == "approved":

                    title = "Correction Approved"

                    message = (
                        "Your attendance correction "
                        "request has been approved."
                    )

                else:

                    title = "Correction Rejected"

                    message = (
                        "Your attendance correction "
                        "request has been rejected."
                    )

                create_notification(
                    user_id=student_user_id,
                    title=title,
                    message=message,
                    notification_type="CORRECTION",
                    related_id=request_id
                )

        # -------------------------------------------------
        # ACTIVITY LOG
        # -------------------------------------------------

        create_activity_log(
            user_id=user_id,
            role="teacher",
            action=(
                "APPROVE_CORRECTION_REQUEST"
                if decision == "approved"
                else "REJECT_CORRECTION_REQUEST"
            ),
            resource_type="CORRECTION_REQUEST",
            resource_id=request_id
        )

        return {
            "success": True,
            "message": (
                "Correction request "
                f"{decision} successfully"
            ),
            "requestId": request_id,
            "decision": decision
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to review correction request"
            ),
            "error": str(error)
        }, 500