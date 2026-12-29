from datetime import datetime, timezone
from uuid import uuid4

from app.services.dynamodb_service import get_table
from app.config import Config
from app.socket_service import notify_user


def get_notification_table():
    return get_table(Config.NOTIFICATIONS_TABLE)


# =========================================================
# CREATE NOTIFICATION
# =========================================================

def create_notification(
    user_id,
    title,
    message,
    notification_type="INFO",
    related_id=None
):
    """
    Create and save a notification in DynamoDB.
    Then send a real-time Socket.IO event to the user.
    """

    if not user_id:
        raise ValueError("User ID is required to create a notification.")

    table = get_notification_table()

    notification_id = str(uuid4())
    now = datetime.now(timezone.utc).isoformat()

    item = {
        "PK": f"USER#{user_id}",
        "SK": f"NOTIFICATION#{now}#{notification_id}",
        "notificationId": notification_id,
        "userId": user_id,
        "title": title,
        "message": message,
        "type": notification_type,
        "relatedId": related_id,
        "isRead": False,
        "createdAt": now
    }

    # Step 1: Save notification in DynamoDB
    table.put_item(Item=item)

    # Step 2: Send real-time notification
    notify_user(
        user_id=user_id,
        event_type="notification",
        data={
            "notificationId": notification_id,
            "title": title,
            "message": message,
            "type": notification_type,
            "relatedId": related_id,
            "isRead": False,
            "createdAt": now
        }
    )

    return item


# =========================================================
# GET USER NOTIFICATIONS
# =========================================================

def get_user_notifications(user_id):
    table = get_notification_table()

    response = table.query(
        KeyConditionExpression="PK = :pk",
        ExpressionAttributeValues={
            ":pk": f"USER#{user_id}"
        },
        ScanIndexForward=False
    )

    notifications = response.get("Items", [])

    # Handle pagination
    while "LastEvaluatedKey" in response:
        response = table.query(
            KeyConditionExpression="PK = :pk",
            ExpressionAttributeValues={
                ":pk": f"USER#{user_id}"
            },
            ScanIndexForward=False,
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        notifications.extend(response.get("Items", []))

    return notifications


# =========================================================
# GET UNREAD NOTIFICATIONS
# =========================================================

def get_unread_notifications(user_id):
    notifications = get_user_notifications(user_id)

    return [
        notification
        for notification in notifications
        if not notification.get("isRead", False)
    ]


# =========================================================
# GET UNREAD COUNT
# =========================================================

def get_unread_count(user_id):
    notifications = get_unread_notifications(user_id)

    return len(notifications)


# =========================================================
# MARK SINGLE NOTIFICATION AS READ
# =========================================================

def mark_notification_read(user_id, notification_id):
    table = get_notification_table()

    notifications = get_user_notifications(user_id)

    notification = next(
        (
            item for item in notifications
            if item.get("notificationId") == notification_id
        ),
        None
    )

    if not notification:
        return None

    table.update_item(
        Key={
            "PK": notification["PK"],
            "SK": notification["SK"]
        },
        UpdateExpression="SET isRead = :read",
        ExpressionAttributeValues={
            ":read": True
        }
    )

    notification["isRead"] = True

    return notification


# =========================================================
# MARK ALL NOTIFICATIONS AS READ
# =========================================================

def mark_all_notifications_read(user_id):
    table = get_notification_table()

    notifications = get_user_notifications(user_id)

    unread_notifications = [
        item for item in notifications
        if not item.get("isRead", False)
    ]

    for notification in unread_notifications:
        table.update_item(
            Key={
                "PK": notification["PK"],
                "SK": notification["SK"]
            },
            UpdateExpression="SET isRead = :read",
            ExpressionAttributeValues={
                ":read": True
            }
        )

    return len(unread_notifications)


# =========================================================
# DELETE NOTIFICATION
# =========================================================

def delete_notification(user_id, notification_id):
    table = get_notification_table()

    notifications = get_user_notifications(user_id)

    notification = next(
        (
            item for item in notifications
            if item.get("notificationId") == notification_id
        ),
        None
    )

    if not notification:
        return False

    table.delete_item(
        Key={
            "PK": notification["PK"],
            "SK": notification["SK"]
        }
    )

    return True