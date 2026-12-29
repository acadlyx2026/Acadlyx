import uuid
from datetime import datetime, timezone

from app.config import Config
from app.services.dynamodb_service import get_table


def create_activity_log(
    user_id,
    role,
    action,
    resource_type,
    resource_id=None,
    details=None
):
    """
    Create an audit/activity log entry.
    """

    table = get_table(
        Config.ACTIVITY_LOGS_TABLE
    )

    now = datetime.now(
        timezone.utc
    ).isoformat()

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
        "resourceId": resource_id or "",
        "createdAt": now
    }

    if details:
        item["details"] = details

    table.put_item(
        Item=item
    )

    return item