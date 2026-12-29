import uuid
from datetime import datetime, timezone

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import hash_password


EMAIL = "superadmin@smartattendance.com"
PASSWORD = "SuperAdmin@2026"


def find_user_by_email(email):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression="email = :email",
        ExpressionAttributeValues={
            ":email": email
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def main():
    table = get_table(Config.PORTAL_TABLE)

    now = datetime.now(timezone.utc).isoformat()

    existing_user = find_user_by_email(EMAIL)

    if existing_user:
        user_id = existing_user["userId"]

        table.update_item(
            Key={
                "PK": f"USER#{user_id}",
                "SK": "PROFILE"
            },
            UpdateExpression="""
                SET passwordHash = :passwordHash,
                    #role = :role,
                    #status = :status,
                    #name = :name,
                    updatedAt = :updatedAt
            """,
            ExpressionAttributeNames={
                "#role": "role",
                "#status": "status",
                "#name": "name"
            },
            ExpressionAttributeValues={
                ":passwordHash": hash_password(PASSWORD),
                ":role": "super_admin",
                ":status": "active",
                ":name": "Super Admin",
                ":updatedAt": now
            }
        )

        print("======================================")
        print("SUPER ADMIN PASSWORD RESET")
        print("======================================")
        print(f"User ID : {user_id}")
        print(f"Email   : {EMAIL}")
        print(f"Password: {PASSWORD}")
        print("Status  : active")
        print("Role    : super_admin")
        print("======================================")

    else:
        user_id = str(uuid.uuid4())

        user = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",

            "userId": user_id,
            "name": "Super Admin",
            "email": EMAIL,

            "passwordHash": hash_password(PASSWORD),

            "role": "super_admin",
            "status": "active",

            "createdAt": now,
            "updatedAt": now
        }

        table.put_item(Item=user)

        print("======================================")
        print("SUPER ADMIN CREATED")
        print("======================================")
        print(f"User ID : {user_id}")
        print(f"Email   : {EMAIL}")
        print(f"Password: {PASSWORD}")
        print("Status  : active")
        print("Role    : super_admin")
        print("======================================")


if __name__ == "__main__":
    main()