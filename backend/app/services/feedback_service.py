from datetime import datetime, timezone
from uuid import uuid4

from app.config import Config
from app.services.dynamodb_service import get_table


def get_feedback_table():
    return get_table(Config.FEEDBACK_TABLE)


def create_feedback(user_id, user_role, data):
    table = get_feedback_table()

    feedback_id = str(uuid4())
    now = datetime.now(timezone.utc).isoformat()

    item = {
        "PK": f"FEEDBACK#{feedback_id}",
        "SK": f"FEEDBACK#{now}",
        "feedbackId": feedback_id,
        "userId": user_id,
        "userRole": user_role,
        "category": data["category"],
        "subject": data["subject"],
        "message": data["message"],
        "status": "OPEN",
        "priority": "MEDIUM",
        "createdAt": now,
        "updatedAt": now,
    }

    table.put_item(Item=item)
    return item


def get_user_feedback(user_id):
    table = get_feedback_table()

    response = table.scan(
        FilterExpression="userId = :user_id",
        ExpressionAttributeValues={
            ":user_id": user_id
        }
    )

    return response.get("Items", [])


def get_all_feedback():
    table = get_feedback_table()

    response = table.scan()
    return response.get("Items", [])


def get_feedback_by_id(feedback_id):
    table = get_feedback_table()

    response = table.scan(
        FilterExpression="feedbackId = :feedback_id",
        ExpressionAttributeValues={
            ":feedback_id": feedback_id
        }
    )

    items = response.get("Items", [])

    if not items:
        return None

    return items[0]


def update_feedback_status(feedback_id, status, priority=None, admin_response=None):
    table = get_feedback_table()

    feedback = get_feedback_by_id(feedback_id)

    if not feedback:
        return None

    update_expression = "SET #status = :status, updatedAt = :updated_at"

    expression_values = {
        ":status": status,
        ":updated_at": datetime.now(timezone.utc).isoformat()
    }

    expression_names = {
        "#status": "status"
    }

    if priority:
        update_expression += ", priority = :priority"
        expression_values[":priority"] = priority

    if admin_response is not None:
        update_expression += ", adminResponse = :admin_response"
        expression_values[":admin_response"] = admin_response

    table.update_item(
        Key={
            "PK": feedback["PK"],
            "SK": feedback["SK"]
        },
        UpdateExpression=update_expression,
        ExpressionAttributeNames=expression_names,
        ExpressionAttributeValues=expression_values
    )

    return get_feedback_by_id(feedback_id)