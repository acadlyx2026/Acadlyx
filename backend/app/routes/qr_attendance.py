import uuid
from datetime import datetime, timezone

from flask import Blueprint, request
from botocore.exceptions import ClientError

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required
from app.utils.qr import create_qr_token, decode_qr_token


qr_attendance_bp = Blueprint(
    "qr_attendance",
    __name__
)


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


def get_student_by_user_id(user_id):
    """
    JWT contains USER ID.
    Student profile contains separate studentId.
    """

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

    if not items:
        return None

    return items[0]


def get_teacher_by_user_id(user_id):
    """
    Find teacher profile using authenticated user ID.
    """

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


# =========================================================
# DATE AND SESSION HELPERS
# =========================================================

def parse_datetime(value):
    """
    Convert an ISO datetime string or datetime object
    into a timezone-aware UTC datetime.
    """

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
    """
    Check whether an attendance session has expired.

    Invalid or missing expiry values are treated as expired.
    """

    expiry = parse_datetime(expires_at)

    if not expiry:
        return True

    return datetime.now(timezone.utc) >= expiry


def mark_session_expired(session_id):
    """
    Mark an attendance session as expired.
    """

    attendance_table = get_table(
        Config.ATTENDANCE_TABLE
    )

    now = datetime.now(timezone.utc).isoformat()

    attendance_table.update_item(
        Key={
            "PK": f"SESSION#{session_id}",
            "SK": "PROFILE"
        },
        UpdateExpression=(
            "SET #status = :status, "
            "updatedAt = :updatedAt"
        ),
        ConditionExpression="#status = :active",
        ExpressionAttributeNames={
            "#status": "status"
        },
        ExpressionAttributeValues={
            ":status": "expired",
            ":active": "active",
            ":updatedAt": now
        }
    )


def expired_response(session_id, message):
    """
    Mark the session expired and return an API response.
    """

    try:
        mark_session_expired(session_id)

    except ClientError as error:

        # Another request may already have expired the session.
        if (
            error.response.get("Error", {}).get("Code")
            != "ConditionalCheckFailedException"
        ):
            raise

    return {
        "success": False,
        "message": message
    }, 400


# =========================================================
# TEACHER - GENERATE QR CODE
# =========================================================

@qr_attendance_bp.post(
    "/teacher/attendance-sessions/<session_id>/qr"
)
@token_required(["teacher"])
def generate_qr(session_id):

    try:

        user_id = request.user.get("user_id")

        # -------------------------------------------------
        # Find teacher
        # -------------------------------------------------

        teacher = get_teacher_by_user_id(user_id)

        if not teacher:
            return {
                "success": False,
                "message": "Teacher profile not found"
            }, 404

        if teacher.get("status") != "active":
            return {
                "success": False,
                "message": "Teacher account is inactive"
            }, 403

        teacher_id = teacher.get("teacherId")

        # -------------------------------------------------
        # Get attendance session
        # -------------------------------------------------

        session = get_session(session_id)

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found"
            }, 404

        # -------------------------------------------------
        # Verify teacher ownership
        # -------------------------------------------------

        if session.get("teacherId") != teacher_id:
            return {
                "success": False,
                "message": (
                    "You are not authorized for this session"
                )
            }, 403

        # -------------------------------------------------
        # Check attendance lock
        # -------------------------------------------------

        if session.get("attendanceLocked") is True:
            return {
                "success": False,
                "message": (
                    "Attendance is locked. "
                    "QR generation is not allowed."
                )
            }, 409

        # -------------------------------------------------
        # Check session status
        # -------------------------------------------------

        if session.get("status") != "active":
            return {
                "success": False,
                "message": "Attendance session is not active"
            }, 400

        # -------------------------------------------------
        # Check expiry
        # -------------------------------------------------

        expires_at = session.get("expiresAt")

        if not expires_at or is_expired(expires_at):
            return expired_response(
                session_id,
                "Attendance session has expired"
            )

        expiry_datetime = parse_datetime(expires_at)

        if not expiry_datetime:
            return {
                "success": False,
                "message": "Invalid session expiration time"
            }, 400

        # -------------------------------------------------
        # Generate QR token
        # -------------------------------------------------

        qr_token = create_qr_token(
            session_id=session_id,
            expires_at=expiry_datetime
        )

        return {
            "success": True,
            "message": "QR generated successfully",
            "qrToken": qr_token,
            "session": {
                "sessionId": session.get("sessionId"),
                "subjectId": session.get("subjectId"),
                "sectionId": session.get("sectionId"),
                "expiresAt": expires_at
            }
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to generate QR",
            "error": str(error)
        }, 500


# =========================================================
# STUDENT - SCAN QR CODE
# =========================================================

@qr_attendance_bp.post(
    "/student/attendance/qr-scan"
)
@token_required(["student"])
def scan_qr():

    try:

        # -------------------------------------------------
        # Request validation
        # -------------------------------------------------

        data = request.get_json(silent=True) or {}

        qr_token = data.get("qrToken")

        if not isinstance(qr_token, str):
            qr_token = ""

        qr_token = qr_token.strip()

        if not qr_token:
            return {
                "success": False,
                "message": "QR token is required"
            }, 400

        # -------------------------------------------------
        # Decode QR token
        # -------------------------------------------------

        qr_payload = decode_qr_token(qr_token)

        if not qr_payload:
            return {
                "success": False,
                "message": "QR code is invalid or expired"
            }, 400

        session_id = qr_payload.get("session_id")

        if not session_id:
            return {
                "success": False,
                "message": "Invalid QR session"
            }, 400

        # -------------------------------------------------
        # Get authenticated student
        # -------------------------------------------------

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

        if not student_id:
            return {
                "success": False,
                "message": "Invalid student profile"
            }, 400

        # -------------------------------------------------
        # Get attendance session
        # -------------------------------------------------

        session = get_session(session_id)

        if not session:
            return {
                "success": False,
                "message": "Attendance session not found"
            }, 404

        # -------------------------------------------------
        # Check session status
        # -------------------------------------------------

        if session.get("status") != "active":
            return {
                "success": False,
                "message": "Attendance session is not active"
            }, 400

        # -------------------------------------------------
        # Check attendance lock
        # -------------------------------------------------

        if session.get("attendanceLocked") is True:
            return {
                "success": False,
                "message": (
                    "Attendance for this session is locked."
                )
            }, 409

        # -------------------------------------------------
        # Check session expiration
        # -------------------------------------------------

        expires_at = session.get("expiresAt")

        if not expires_at or is_expired(expires_at):
            return expired_response(
                session_id,
                "QR code has expired"
            )

        # -------------------------------------------------
        # Verify student section
        # -------------------------------------------------

        if (
            student.get("sectionId")
            != session.get("sectionId")
        ):
            return {
                "success": False,
                "message": (
                    "Student is not assigned to this section"
                )
            }, 403

        # -------------------------------------------------
        # Validate session date
        # -------------------------------------------------

        date = session.get("date")

        if not date:
            return {
                "success": False,
                "message": "Attendance session date is missing"
            }, 400

        # -------------------------------------------------
        # Attendance table
        # -------------------------------------------------

        attendance_table = get_table(
            Config.ATTENDANCE_TABLE
        )

        attendance_pk = f"STUDENT#{student_id}"

        attendance_sk = (
            f"ATTENDANCE#{date}#{session_id}"
        )

        # -------------------------------------------------
        # Duplicate attendance check
        # -------------------------------------------------

        existing = attendance_table.get_item(
            Key={
                "PK": attendance_pk,
                "SK": attendance_sk
            }
        )

        if existing.get("Item"):
            return {
                "success": False,
                "message": (
                    "Attendance has already been marked "
                    "for this session"
                )
            }, 409

        # -------------------------------------------------
        # Create QR attendance record
        # -------------------------------------------------

        now = datetime.now(timezone.utc).isoformat()

        attendance_id = str(uuid.uuid4())

        attendance = {
            "PK": attendance_pk,
            "SK": attendance_sk,
            "entityType": "ATTENDANCE",
            "attendanceId": attendance_id,
            "studentId": student_id,
            "subjectId": session.get("subjectId"),
            "sectionId": session.get("sectionId"),
            "sessionId": session_id,
            "date": date,
            "status": "present",
            "source": "qr",
            "createdAt": now,
            "updatedAt": now,
            "markedBy": user_id,
            "markedByRole": "student"
        }

        # -------------------------------------------------
        # Save with duplicate protection
        # -------------------------------------------------

        attendance_table.put_item(
            Item=attendance,
            ConditionExpression=(
                "attribute_not_exists(PK) "
                "AND attribute_not_exists(SK)"
            )
        )

        # -------------------------------------------------
        # Success response
        # -------------------------------------------------

        return {
            "success": True,
            "message": "Attendance marked successfully",
            "attendance": {
                "attendanceId": attendance_id,
                "studentId": student_id,
                "subjectId": session.get("subjectId"),
                "sectionId": session.get("sectionId"),
                "sessionId": session_id,
                "date": date,
                "status": "present",
                "source": "qr"
            }
        }, 201

    except ClientError as error:

        error_code = (
            error.response.get("Error", {}).get("Code")
        )

        if error_code == "ConditionalCheckFailedException":
            return {
                "success": False,
                "message": (
                    "Attendance has already been marked "
                    "for this session"
                )
            }, 409

        return {
            "success": False,
            "message": "Unable to mark attendance",
            "error": str(error)
        }, 500

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to mark attendance",
            "error": str(error)
        }, 500