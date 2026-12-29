import uuid
from datetime import datetime, timezone

from app.config import Config
from app.services.dynamodb_service import get_table


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def get_leave_table():
    return get_table(Config.LEAVE_TABLE)


def create_leave_application(
    user_id,
    applicant_role,
    student_id,
    start_date,
    end_date,
    leave_type,
    reason,
    institution_id=None
):
    table = get_leave_table()

    leave_id = str(uuid.uuid4())
    now = utc_now()

    item = {
        "PK": f"USER#{user_id}",
        "SK": f"LEAVE#{now}#{leave_id}",

        "entityType": "LEAVE_APPLICATION",

        "leaveId": leave_id,
        "userId": user_id,
        "studentId": student_id,
        "applicantRole": applicant_role,

        "institutionId": institution_id,

        "startDate": start_date,
        "endDate": end_date,

        "leaveType": leave_type,
        "reason": reason,

        "status": "PENDING",

        "createdAt": now,
        "updatedAt": now
    }

    table.put_item(Item=item)

    return item


def get_user_leave_applications(user_id):

    table = get_leave_table()

    response = table.query(
        KeyConditionExpression="PK = :pk",
        ExpressionAttributeValues={
            ":pk": f"USER#{user_id}"
        }
    )

    items = response.get("Items", [])

    return [
        item for item in items
        if item.get("entityType") == "LEAVE_APPLICATION"
    ]


def get_leave_application(leave_id):

    table = get_leave_table()

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType "
            "AND leaveId = :leaveId"
        ),
        ExpressionAttributeValues={
            ":entityType": "LEAVE_APPLICATION",
            ":leaveId": leave_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def update_leave_status(
    leave_id,
    status,
    reviewed_by,
    remarks=None
):

    table = get_leave_table()

    leave = get_leave_application(leave_id)

    if not leave:
        return None

    now = utc_now()

    table.update_item(
        Key={
            "PK": leave["PK"],
            "SK": leave["SK"]
        },
        UpdateExpression=(
            "SET #status = :status, "
            "reviewedBy = :reviewedBy, "
            "reviewedAt = :reviewedAt, "
            "remarks = :remarks, "
            "updatedAt = :updatedAt"
            ),
        ExpressionAttributeNames={
            "#status": "status"
            },
        ExpressionAttributeValues={
            ":status": status,
            ":reviewedBy": reviewed_by,
            ":reviewedAt": now,
            ":remarks": remarks or "",
            ":updatedAt": now
        }
    )

    leave["status"] = status
    leave["reviewedBy"] = reviewed_by
    leave["reviewedAt"] = now
    leave["remarks"] = remarks or ""
    leave["updatedAt"] = now

    return leave