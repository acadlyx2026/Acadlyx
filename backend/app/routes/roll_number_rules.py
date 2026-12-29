import uuid
from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


roll_number_bp = Blueprint(
    "roll_number",
    __name__,
    url_prefix="/superadmin/roll-number-rules",
)


# =========================================================
# HELPERS
# =========================================================

def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_course(course_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": f"COURSE#{course_id}",
            "SK": "PROFILE",
        }
    )

    return response.get("Item")


def get_rule(rule_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": f"ROLL_NUMBER_RULE#{rule_id}",
            "SK": "PROFILE",
        }
    )

    return response.get("Item")


def get_rule_by_course(course_id):
    """
    Find an existing roll-number rule for a course.

    Scan is paginated because DynamoDB Scan can return
    partial results with LastEvaluatedKey.
    """
    table = get_table(Config.PORTAL_TABLE)

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType AND courseId = :courseId"
        ),
        "ExpressionAttributeValues": {
            ":entityType": "ROLL_NUMBER_RULE",
            ":courseId": course_id,
        },
    }

    while True:
        response = table.scan(**scan_kwargs)

        items = response.get("Items", [])

        if items:
            return items[0]

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return None


def validate_rule_data(data):
    """
    Validate roll-number rule input.

    Returns:
        (clean_data, None)
        or
        (None, error_response)
    """

    data = data or {}

    course_id = str(
        data.get("courseId", "")
    ).strip()

    prefix = str(
        data.get("prefix", "")
    ).strip()

    try:
        sequence_length = int(
            data.get("sequenceLength", 3)
        )

        starting_number = int(
            data.get("startingNumber", 1)
        )

    except (TypeError, ValueError):
        return None, (
            {
                "success": False,
                "message": (
                    "Sequence length and starting number "
                    "must be numbers."
                ),
            },
            400,
        )

    if not course_id:
        return None, (
            {
                "success": False,
                "message": "Course is required.",
            },
            400,
        )

    if not prefix:
        return None, (
            {
                "success": False,
                "message": "Prefix is required.",
            },
            400,
        )

    if not prefix.isalnum():
        return None, (
            {
                "success": False,
                "message": (
                    "Prefix can contain only letters "
                    "and numbers."
                ),
            },
            400,
        )

    if sequence_length < 1 or sequence_length > 10:
        return None, (
            {
                "success": False,
                "message": (
                    "Sequence length must be between "
                    "1 and 10."
                ),
            },
            400,
        )

    if starting_number < 1:
        return None, (
            {
                "success": False,
                "message": (
                    "Starting number must be greater than 0."
                ),
            },
            400,
        )

    return {
        "courseId": course_id,
        "prefix": prefix,
        "sequenceLength": sequence_length,
        "startingNumber": starting_number,
    }, None


# =========================================================
# LIST
# =========================================================

@roll_number_bp.get("")
@token_required(["super_admin"])
def list_roll_number_rules():

    table = get_table(Config.PORTAL_TABLE)

    items = []

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType"
        ),
        "ExpressionAttributeValues": {
            ":entityType": "ROLL_NUMBER_RULE",
        },
    }

    while True:

        response = table.scan(**scan_kwargs)

        items.extend(
            response.get("Items", [])
        )

        last_key = response.get(
            "LastEvaluatedKey"
        )

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    # Add course name
    for item in items:

        course = get_course(
            item.get("courseId")
        )

        item["courseName"] = (
            course.get("name")
            if course
            else item.get("courseId")
        )

    # Sort by course name
    items.sort(
        key=lambda item: (
            item.get("courseName") or ""
        ).lower()
    )

    return {
        "success": True,
        "rules": items,
    }, 200


# =========================================================
# CREATE
# =========================================================

@roll_number_bp.post("")
@token_required(["super_admin"])
def create_roll_number_rule():

    data = request.get_json(
        silent=True
    ) or {}

    clean_data, error_response = (
        validate_rule_data(data)
    )

    if error_response:
        return error_response

    course_id = clean_data["courseId"]
    prefix = clean_data["prefix"]
    sequence_length = clean_data[
        "sequenceLength"
    ]
    starting_number = clean_data[
        "startingNumber"
    ]

    # -----------------------------------------------------
    # Verify course
    # -----------------------------------------------------

    course = get_course(course_id)

    if not course:
        return {
            "success": False,
            "message": "Selected course was not found.",
        }, 404

    # -----------------------------------------------------
    # Only one rule per course
    # -----------------------------------------------------

    existing = get_rule_by_course(
        course_id
    )

    if existing:
        return {
            "success": False,
            "message": (
                "A roll number format already exists "
                "for this course."
            ),
        }, 409

    # -----------------------------------------------------
    # Create rule
    # -----------------------------------------------------

    rule_id = str(
        uuid.uuid4()
    )

    timestamp = now_iso()

    item = {
        "PK": f"ROLL_NUMBER_RULE#{rule_id}",
        "SK": "PROFILE",

        "entityType": "ROLL_NUMBER_RULE",

        "ruleId": rule_id,

        "courseId": course_id,

        "prefix": prefix,

        "sequenceLength": sequence_length,

        "startingNumber": starting_number,

        # First number that will be assigned
        "nextSequence": starting_number,

        "status": "active",

        "createdAt": timestamp,
        "updatedAt": timestamp,

        "createdBy": request.user.get(
            "user_id"
        ),
    }

    table = get_table(
        Config.PORTAL_TABLE
    )

    table.put_item(
        Item=item
    )

    item["courseName"] = course.get(
        "name",
        course_id
    )

    return {
        "success": True,
        "message": (
            "Roll number format created successfully."
        ),
        "rule": item,
    }, 201


# =========================================================
# GET SINGLE
# =========================================================

@roll_number_bp.get("/<rule_id>")
@token_required(["super_admin"])
def get_roll_number_rule(rule_id):

    rule = get_rule(rule_id)

    if not rule:
        return {
            "success": False,
            "message": (
                "Roll number rule not found."
            ),
        }, 404

    course = get_course(
        rule.get("courseId")
    )

    rule["courseName"] = (
        course.get("name")
        if course
        else rule.get("courseId")
    )

    return {
        "success": True,
        "rule": rule,
    }, 200


# =========================================================
# UPDATE
# =========================================================

@roll_number_bp.put("/<rule_id>")
@token_required(["super_admin"])
def update_roll_number_rule(rule_id):

    rule = get_rule(rule_id)

    if not rule:
        return {
            "success": False,
            "message": (
                "Roll number rule not found."
            ),
        }, 404

    data = request.get_json(
        silent=True
    ) or {}

    # -----------------------------------------------------
    # We intentionally keep the existing course.
    # Course cannot be changed after creation.
    # -----------------------------------------------------

    prefix = str(
        data.get("prefix", "")
    ).strip()

    try:

        sequence_length = int(
            data.get("sequenceLength", 3)
        )

        starting_number = int(
            data.get("startingNumber", 1)
        )

    except (TypeError, ValueError):

        return {
            "success": False,
            "message": (
                "Sequence length and starting number "
                "must be numbers."
            ),
        }, 400

    if not prefix:

        return {
            "success": False,
            "message": "Prefix is required.",
        }, 400

    if not prefix.isalnum():

        return {
            "success": False,
            "message": (
                "Prefix can contain only letters "
                "and numbers."
            ),
        }, 400

    if sequence_length < 1 or sequence_length > 10:

        return {
            "success": False,
            "message": (
                "Sequence length must be between "
                "1 and 10."
            ),
        }, 400

    if starting_number < 1:

        return {
            "success": False,
            "message": (
                "Starting number must be greater than 0."
            ),
        }, 400

    # -----------------------------------------------------
    # IMPORTANT
    #
    # Do NOT modify nextSequence here.
    #
    # Existing students must keep their roll numbers.
    # -----------------------------------------------------

    table = get_table(
        Config.PORTAL_TABLE
    )

    timestamp = now_iso()

    table.update_item(
        Key={
            "PK": (
                f"ROLL_NUMBER_RULE#{rule_id}"
            ),
            "SK": "PROFILE",
        },
        UpdateExpression="""
            SET prefix = :prefix,
                sequenceLength = :sequenceLength,
                startingNumber = :startingNumber,
                updatedAt = :updatedAt
        """,
        ExpressionAttributeValues={
            ":prefix": prefix,
            ":sequenceLength": sequence_length,
            ":startingNumber": starting_number,
            ":updatedAt": timestamp,
        },
    )

    updated_rule = get_rule(
        rule_id
    )

    course = get_course(
        updated_rule.get("courseId")
    )

    updated_rule["courseName"] = (
        course.get("name")
        if course
        else updated_rule.get("courseId")
    )

    return {
        "success": True,
        "message": (
            "Roll number format updated successfully."
        ),
        "rule": updated_rule,
    }, 200


# =========================================================
# STATUS
# =========================================================

@roll_number_bp.put("/<rule_id>/status")
@token_required(["super_admin"])
def update_roll_number_rule_status(
    rule_id
):

    rule = get_rule(rule_id)

    if not rule:
        return {
            "success": False,
            "message": (
                "Roll number rule not found."
            ),
        }, 404

    data = request.get_json(
        silent=True
    ) or {}

    status = data.get(
        "status"
    )

    if status not in [
        "active",
        "inactive",
    ]:

        return {
            "success": False,
            "message": (
                "Status must be active or inactive."
            ),
        }, 400

    table = get_table(
        Config.PORTAL_TABLE
    )

    table.update_item(
        Key={
            "PK": (
                f"ROLL_NUMBER_RULE#{rule_id}"
            ),
            "SK": "PROFILE",
        },
        UpdateExpression="""
            SET #status = :status,
                updatedAt = :updatedAt
        """,
        ExpressionAttributeNames={
            "#status": "status",
        },
        ExpressionAttributeValues={
            ":status": status,
            ":updatedAt": now_iso(),
        },
    )

    return {
        "success": True,
        "message": (
            "Roll number rule status updated successfully."
        ),
    }, 200


# =========================================================
# DELETE
# =========================================================

@roll_number_bp.delete("/<rule_id>")
@token_required(["super_admin"])
def delete_roll_number_rule(
    rule_id
):

    rule = get_rule(
        rule_id
    )

    if not rule:

        return {
            "success": False,
            "message": (
                "Roll number rule not found."
            ),
        }, 404

    table = get_table(
        Config.PORTAL_TABLE
    )

    table.delete_item(
        Key={
            "PK": (
                f"ROLL_NUMBER_RULE#{rule_id}"
            ),
            "SK": "PROFILE",
        }
    )

    return {
        "success": True,
        "message": (
            "Roll number format deleted successfully."
        ),
    }, 200