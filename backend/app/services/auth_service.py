from app.config import Config
from app.services.dynamodb_service import get_table


# ============================================================
# INTERNAL: SCAN ALL MATCHING EMAIL RECORDS
# ============================================================

def _get_records_by_email(email):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression="email = :email",
        ExpressionAttributeValues={
            ":email": email.strip().lower()
        }
    )

    items = response.get("Items", [])

    while response.get("LastEvaluatedKey"):
        response = table.scan(
            FilterExpression="email = :email",
            ExpressionAttributeValues={
                ":email": email.strip().lower()
            },
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        items.extend(response.get("Items", []))

    return items


# ============================================================
# GET USER BY ID
# ============================================================

def get_user_by_id(user_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": f"USER#{user_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


# ============================================================
# GET USER BY EMAIL
# ============================================================

def get_user_by_email(email):
    if not email:
        return None

    items = _get_records_by_email(email)

    if not items:
        return None

    # Prefer a proper USER profile.
    user_profiles = [
        item for item in items
        if item.get("entityType") == "USER"
        and item.get("PK", "").startswith("USER#")
        and item.get("SK") == "PROFILE"
        and item.get("role")
    ]

    if len(user_profiles) == 1:
        return user_profiles[0]

    if len(user_profiles) > 1:
        raise ValueError(
            f"Multiple USER profiles found for email: {email}"
        )

    # No USER profile exists.
    # Resolve a student profile only when its role is unambiguous.
    student_profiles = [
        item for item in items
        if item.get("entityType") == "STUDENT"
        and item.get("PK", "").startswith("STUDENT#")
        and item.get("SK") == "PROFILE"
        and item.get("userId")
        and item.get("status") == "active"
    ]

    if len(student_profiles) == 1:
        student = student_profiles[0]

        # Return a copy; do not modify the original DynamoDB record.
        user = dict(student)
        user["role"] = "student"

        return user

    if len(student_profiles) > 1:
        raise ValueError(
            f"Multiple active student profiles found for email: {email}"
        )

    return None


# ============================================================
# GET ADMIN USERS
# ============================================================

def get_admin_users(institution_id=None):
    table = get_table(Config.PORTAL_TABLE)

    filter_expression = "#role = :role AND #sk = :profile"

    expression_values = {
        ":role": "admin",
        ":profile": "PROFILE"
    }

    expression_names = {
        "#role": "role",
        "#sk": "SK"
    }

    if institution_id:
        filter_expression += " AND institutionId = :institutionId"
        expression_values[":institutionId"] = institution_id

    response = table.scan(
        FilterExpression=filter_expression,
        ExpressionAttributeNames=expression_names,
        ExpressionAttributeValues=expression_values
    )

    admins = response.get("Items", [])

    while response.get("LastEvaluatedKey"):
        response = table.scan(
            FilterExpression=filter_expression,
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        admins.extend(response.get("Items", []))

    return admins


# ============================================================
# CREATE USER
# ============================================================

def create_user(user):
    table = get_table(Config.PORTAL_TABLE)

    table.put_item(Item=user)

    return user


# ============================================================
# UPDATE USER
# ============================================================

def update_user(user):
    table = get_table(Config.PORTAL_TABLE)

    table.put_item(Item=user)

    return user


# ============================================================
# GET USER BY PASSWORD RESET TOKEN
# ============================================================

def get_user_by_reset_token(hashed_token):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression="passwordResetToken = :token",
        ExpressionAttributeValues={
            ":token": hashed_token
        }
    )

    items = response.get("Items", [])

    while response.get("LastEvaluatedKey"):
        response = table.scan(
            FilterExpression="passwordResetToken = :token",
            ExpressionAttributeValues={
                ":token": hashed_token
            },
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        items.extend(response.get("Items", []))

    return items[0] if items else None