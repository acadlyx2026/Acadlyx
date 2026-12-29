from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


teacher_dashboard_bp = Blueprint(
    "teacher_dashboard",
    __name__,
    url_prefix="/teacher/dashboard"
)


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


@teacher_dashboard_bp.get("")
@token_required(["teacher"])
def dashboard():

    user_id = request.user.get("user_id")

    teacher = get_teacher_by_user_id(user_id)

    if not teacher:
        return {
            "success": False,
            "message": "Teacher profile not found"
        }, 404

    teacher_id = teacher["teacherId"]

    attendance_table = get_table(
        Config.ATTENDANCE_TABLE
    )

    response = attendance_table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "teacherId = :teacherId"
        ),
        ExpressionAttributeValues={
            ":entityType": "ATTENDANCE_SESSION",
            ":teacherId": teacher_id
        }
    )

    sessions = response.get("Items", [])

    today = datetime.now(
        timezone.utc
    ).date().isoformat()

    today_sessions = [
        s for s in sessions
        if s.get("date") == today
    ]

    completed = [
        s for s in sessions
        if s.get("status") == "closed"
        or s.get("attendanceLocked") is True
    ]

    pending = [
        s for s in today_sessions
        if s.get("status") == "active"
    ]

    return {
        "success": True,
        "data": {
            "teacherId": teacher_id,
            "todayClasses": len(today_sessions),
            "completedClasses": len(completed),
            "pendingAttendance": len(pending),
            "totalSessions": len(sessions)
        }
    }, 200