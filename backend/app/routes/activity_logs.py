from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


activity_logs_bp = Blueprint(
    "activity_logs",
    __name__
)


# =========================================================
# GET LOGS FOR CURRENT USER
# =========================================================

@activity_logs_bp.get(
    "/activity-logs/my"
)
@token_required([
    "super_admin",
    "admin",
    "teacher",
    "student"
])
def get_my_activity_logs():

    try:

        user_id = request.user.get(
            "user_id"
        )

        table = get_table(
            Config.ACTIVITY_LOGS_TABLE
        )

        response = table.query(
            KeyConditionExpression=(
                "PK = :pk AND "
                "begins_with(SK, :prefix)"
            ),
            ExpressionAttributeValues={
                ":pk": f"USER#{user_id}",
                ":prefix": "LOG#"
            },
            ScanIndexForward=False
        )

        logs = response.get(
            "Items",
            []
        )

        return {
            "success": True,
            "logs": logs
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get activity logs"
            ),
            "error": str(error)
        }, 500


# =========================================================
# SUPER ADMIN - ALL LOGS
# =========================================================

@activity_logs_bp.get(
    "/superadmin/activity-logs"
)
@token_required(["super_admin"])
def get_all_activity_logs():

    try:

        table = get_table(
            Config.ACTIVITY_LOGS_TABLE
        )

        limit = request.args.get(
            "limit",
            default=100,
            type=int
        )

        if limit < 1:
            limit = 100

        if limit > 500:
            limit = 500

        response = table.scan(
            Limit=limit
        )

        logs = response.get(
            "Items",
            []
        )

        logs.sort(
            key=lambda item: item.get(
                "createdAt",
                ""
            ),
            reverse=True
        )

        return {
            "success": True,
            "count": len(logs),
            "logs": logs
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get activity logs"
            ),
            "error": str(error)
        }, 500