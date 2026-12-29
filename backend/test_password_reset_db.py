from app.config import Config
from app.services.dynamodb_service import get_table, list_tables
from datetime import datetime, timezone
import uuid

print("AWS REGION:", Config.AWS_REGION)
print("TABLE NAME:", Config.PASSWORD_RESET_TABLE)

try:
    print("AVAILABLE TABLES:", list_tables())

    table = get_table(Config.PASSWORD_RESET_TABLE)

    test_id = str(uuid.uuid4())

    test_item = {
        "resetId": test_id,
        "userId": "TEST_USER",
        "email": "test@example.com",
        "resetTokenHash": "test_hash",
        "expiresAt": datetime.now(timezone.utc).isoformat(),
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "used": False
    }

    table.put_item(Item=test_item)

    print("TEST RECORD INSERTED")

    response = table.get_item(
        Key={"resetId": test_id},
        ConsistentRead=True
    )

    print("RECORD FOUND:", bool(response.get("Item")))

    table.delete_item(Key={"resetId": test_id})

    print("TEST RECORD DELETED")

except Exception as e:
    print("DYNAMODB ERROR:", str(e))