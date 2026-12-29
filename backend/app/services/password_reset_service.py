import uuid
import hashlib
import secrets

from datetime import datetime, timedelta, timezone

from app.config import Config
from app.services.dynamodb_service import get_table


# ============================================================
# PASSWORD RESET TABLE
# ============================================================

def get_password_reset_table():
    return get_table(Config.PASSWORD_RESET_TABLE)


# ============================================================
# CREATE PASSWORD RESET TOKEN
# ============================================================

def create_password_reset_token():

    raw_token = secrets.token_urlsafe(32)

    token_hash = hashlib.sha256(
        raw_token.encode("utf-8")
    ).hexdigest()

    expires_at = (
        datetime.now(timezone.utc) + timedelta(minutes=15)
    ).isoformat()

    return raw_token, token_hash, expires_at


# ============================================================
# SAVE PASSWORD RESET REQUEST
# ============================================================

def save_password_reset(user, raw_token, token_hash, expires_at):

    table = get_password_reset_table()

    reset_id = str(uuid.uuid4())

    expires_datetime = datetime.fromisoformat(expires_at)

    ttl = int(expires_datetime.timestamp())

    item = {
        "resetId": reset_id,
        "userId": user.get("userId"),
        "email": user.get("email"),
        "resetTokenHash": token_hash,
        "expiresAt": expires_at,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "used": False,
        "ttl": ttl,
    }

    # Save record
    table.put_item(Item=item)

    # Verify saved record
    verification = table.get_item(
        Key={"resetId": reset_id},
        ConsistentRead=True
    )

    saved_item = verification.get("Item")

    print("\n========== RESET SAVE VERIFICATION ==========")
    print("Table:", Config.PASSWORD_RESET_TABLE)
    print("Reset ID:", reset_id)
    print("Email:", user.get("email"))
    print("Hash prefix:", token_hash[:12])
    print("Record saved:", saved_item is not None)
    print("==============================================\n")

    if not saved_item:
        raise Exception("Password reset record was not saved in DynamoDB.")

    return item


# ============================================================
# GET RESET REQUEST BY TOKEN HASH
# ============================================================

def get_reset_by_token(token_hash):

    table = get_password_reset_table()

    scan_kwargs = {
        "FilterExpression": "resetTokenHash = :token",
        "ExpressionAttributeValues": {
            ":token": token_hash
        },
    }

    while True:

        response = table.scan(**scan_kwargs)

        items = response.get("Items", [])

        if items:
            print("RESET DEBUG: Matching token record found.")
            return items[0]

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    print("RESET DEBUG: Token not found in DynamoDB.")

    return None


# ============================================================
# VALIDATE PASSWORD RESET TOKEN
# ============================================================

def validate_reset_token(token_hash):

    reset_data = get_reset_by_token(token_hash)

    if not reset_data:
        print("RESET DEBUG: Token not found.")
        return None

    if reset_data.get("used", False):
        print("RESET DEBUG: Token already used.")
        return None

    expires_at = datetime.fromisoformat(
        reset_data["expiresAt"]
    )

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    now = datetime.now(timezone.utc)

    if now > expires_at:

        print("RESET DEBUG: Token expired.")
        print("Expiry:", expires_at)
        print("Current:", now)

        return None

    print("RESET DEBUG: Token successfully validated.")

    return reset_data


# ============================================================
# MARK RESET TOKEN AS USED
# ============================================================

def mark_reset_token_used(reset_id):

    table = get_password_reset_table()

    table.update_item(
        Key={"resetId": reset_id},
        UpdateExpression="SET #used = :used",
        ExpressionAttributeNames={
            "#used": "used"
        },
        ExpressionAttributeValues={
            ":used": True
        },
    )


# ============================================================
# DELETE RESET TOKEN
# ============================================================

def delete_password_reset(reset_id):

    table = get_password_reset_table()

    table.delete_item(
        Key={"resetId": reset_id}
    )

    print("PASSWORD RESET: Reset token deleted.")