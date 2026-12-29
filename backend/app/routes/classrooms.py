import uuid
from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


classroom_bp = Blueprint(
    "classroom",
    __name__,
    url_prefix="/superadmin/classrooms"
)


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


@classroom_bp.post("")
@token_required(["super_admin"])
def create_classroom():
    data = request.get_json(silent=True) or {}

    name = data.get("name", "").strip()
    code = data.get("code", "").strip().upper()
    room_number = data.get("roomNumber", "").strip()
    building = data.get("building", "").strip()
    capacity = data.get("capacity")
    department_id = data.get("departmentId", "").strip()

    if not name or not code or not room_number or not department_id:
        return {
            "success": False,
            "message": "Name, code, roomNumber and departmentId are required"
        }, 400

    if capacity is not None:
        try:
            capacity = int(capacity)
        except (TypeError, ValueError):
            return {
                "success": False,
                "message": "Capacity must be a valid number"
            }, 400

        if capacity <= 0:
            return {
                "success": False,
                "message": "Capacity must be greater than 0"
            }, 400

    table = get_portal_table()

    # Check department
    department = table.get_item(
        Key={
            "PK": f"DEPARTMENT#{department_id}",
            "SK": "PROFILE"
        }
    ).get("Item")

    if not department:
        return {
            "success": False,
            "message": "Department not found"
        }, 404

    # Check duplicate classroom code
    response = table.scan(
        FilterExpression="entityType = :entityType AND #code = :code",
        ExpressionAttributeNames={
            "#code": "code"
        },
        ExpressionAttributeValues={
            ":entityType": "CLASSROOM",
            ":code": code
        }
    )

    if response.get("Items"):
        return {
            "success": False,
            "message": "A classroom with this code already exists"
        }, 409

    classroom_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    item = {
        "PK": f"CLASSROOM#{classroom_id}",
        "SK": "PROFILE",
        "entityType": "CLASSROOM",
        "classroomId": classroom_id,
        "name": name,
        "code": code,
        "roomNumber": room_number,
        "building": building,
        "departmentId": department_id,
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
        "createdBy": request.user.get("user_id"),
        "updatedBy": request.user.get("user_id")
    }

    if capacity is not None:
        item["capacity"] = capacity

    table.put_item(Item=item)

    return {
        "success": True,
        "message": "Classroom created successfully",
        "data": item
    }, 201


@classroom_bp.get("")
@token_required(["super_admin"])
def get_classrooms():
    table = get_portal_table()

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={
            ":entityType": "CLASSROOM"
        }
    )

    return {
        "success": True,
        "data": response.get("Items", [])
    }, 200


@classroom_bp.put("/<classroom_id>")
@token_required(["super_admin"])
def update_classroom(classroom_id):
    data = request.get_json(silent=True) or {}

    table = get_portal_table()

    existing = table.get_item(
        Key={
            "PK": f"CLASSROOM#{classroom_id}",
            "SK": "PROFILE"
        }
    ).get("Item")

    if not existing:
        return {
            "success": False,
            "message": "Classroom not found"
        }, 404

    allowed_fields = [
        "name",
        "code",
        "roomNumber",
        "building",
        "capacity",
        "departmentId"
    ]

    update_parts = []
    expression_names = {}
    expression_values = {}

    for field in allowed_fields:
        if field not in data:
            continue

        value = data[field]

        if field == "code":
            value = str(value).strip().upper()

        elif field in ["name", "roomNumber", "building", "departmentId"]:
            value = str(value).strip()

        elif field == "capacity":
            try:
                value = int(value)
            except (TypeError, ValueError):
                return {
                    "success": False,
                    "message": "Capacity must be a valid number"
                }, 400

            if value <= 0:
                return {
                    "success": False,
                    "message": "Capacity must be greater than 0"
                }, 400

        placeholder_name = f"#{field}"
        placeholder_value = f":{field}"

        update_parts.append(
            f"{placeholder_name} = {placeholder_value}"
        )
        expression_names[placeholder_name] = field
        expression_values[placeholder_value] = value

    if not update_parts:
        return {
            "success": False,
            "message": "No valid fields provided for update"
        }, 400

    # Check duplicate code if code is being changed
    if "code" in data:
        new_code = str(data["code"]).strip().upper()

        response = table.scan(
            FilterExpression=(
                "entityType = :entityType "
                "AND #code = :code"
            ),
            ExpressionAttributeNames={
                "#code": "code"
            },
            ExpressionAttributeValues={
                ":entityType": "CLASSROOM",
                ":code": new_code
            }
        )

        for item in response.get("Items", []):
            if item.get("classroomId") != classroom_id:
                return {
                    "success": False,
                    "message": "A classroom with this code already exists"
                }, 409

    now = datetime.now(timezone.utc).isoformat()

    update_parts.append("#updatedAt = :updatedAt")
    expression_names["#updatedAt"] = "updatedAt"
    expression_values[":updatedAt"] = now

    update_parts.append("#updatedBy = :updatedBy")
    expression_names["#updatedBy"] = "updatedBy"
    expression_values[":updatedBy"] = request.user.get("user_id")

    response = table.update_item(
        Key={
            "PK": f"CLASSROOM#{classroom_id}",
            "SK": "PROFILE"
        },
        UpdateExpression="SET " + ", ".join(update_parts),
        ExpressionAttributeNames=expression_names,
        ExpressionAttributeValues=expression_values,
        ReturnValues="ALL_NEW"
    )

    return {
        "success": True,
        "message": "Classroom updated successfully",
        "data": response.get("Attributes")
    }, 200


@classroom_bp.put("/<classroom_id>/status")
@token_required(["super_admin"])
def update_classroom_status(classroom_id):
    data = request.get_json(silent=True) or {}
    status = data.get("status", "").strip().lower()

    if status not in ["active", "inactive"]:
        return {
            "success": False,
            "message": "Status must be active or inactive"
        }, 400

    table = get_portal_table()

    existing = table.get_item(
        Key={
            "PK": f"CLASSROOM#{classroom_id}",
            "SK": "PROFILE"
        }
    ).get("Item")

    if not existing:
        return {
            "success": False,
            "message": "Classroom not found"
        }, 404

    now = datetime.now(timezone.utc).isoformat()

    response = table.update_item(
        Key={
            "PK": f"CLASSROOM#{classroom_id}",
            "SK": "PROFILE"
        },
        UpdateExpression=(
            "SET #status = :status, "
            "#updatedAt = :updatedAt, "
            "#updatedBy = :updatedBy"
        ),
        ExpressionAttributeNames={
            "#status": "status",
            "#updatedAt": "updatedAt",
            "#updatedBy": "updatedBy"
        },
        ExpressionAttributeValues={
            ":status": status,
            ":updatedAt": now,
            ":updatedBy": request.user.get("user_id")
        },
        ReturnValues="ALL_NEW"
    )

    return {
        "success": True,
        "message": "Classroom status updated successfully",
        "data": response.get("Attributes")
    }, 200