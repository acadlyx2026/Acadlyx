import csv
import io
import json
import uuid
import secrets
import hashlib

from datetime import datetime, timedelta, timezone

from flask import Blueprint, request, Response, send_file

from app.config import Config
from app.services.dynamodb_service import get_table
from app.services.auth_service import get_user_by_email
from app.utils.auth import token_required, hash_password

from app.services.email_service import (
    send_student_credentials,
    send_password_reset_email,
)

from app.services.password_reset_service import (
    create_password_reset_token,
    save_password_reset,
    delete_password_reset,
)

from botocore.exceptions import ClientError

try:
    from openpyxl import Workbook, load_workbook
except ImportError:
    Workbook = load_workbook = None


superadmin_bp = Blueprint("superadmin", __name__, url_prefix="/superadmin")


# ============================================================
# COMMON HELPERS
# ============================================================


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def scan_all(table, **kwargs):
    """Return all matching DynamoDB scan results with pagination."""
    items = []

    while True:
        response = table.scan(**kwargs)
        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        kwargs["ExclusiveStartKey"] = last_key

    return {"Items": items}


def get_item(table, pk, sk="PROFILE"):
    response = table.get_item(Key={"PK": pk, "SK": sk})
    return response.get("Item")


def delete_item(table, pk, sk="PROFILE"):
    table.delete_item(Key={"PK": pk, "SK": sk})


def get_all_entity(entity_type):
    table = get_table(Config.PORTAL_TABLE)

    response = scan_all(
        table,
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": entity_type},
    )

    return response.get("Items", [])


def find_entity(entity_type, field, value):
    table = get_table(Config.PORTAL_TABLE)

    response = scan_all(
        table,
        FilterExpression=("entityType = :entityType AND #field = :value"),
        ExpressionAttributeNames={"#field": field},
        ExpressionAttributeValues={":entityType": entity_type, ":value": value},
    )

    return response.get("Items", [])


def log_activity(action, resource_type, resource_id=None):
    """
    Write an activity log.
    Logging must never make the main operation fail.
    """
    try:
        table = get_table(Config.ACTIVITY_LOGS_TABLE)

        user_id = request.user.get("user_id")
        role = request.user.get("role")

        log_id = str(uuid.uuid4())
        timestamp = now_iso()

        table.put_item(
            Item={
                "PK": f"USER#{user_id}",
                "SK": f"LOG#{timestamp}#{log_id}",
                "entityType": "ACTIVITY_LOG",
                "logId": log_id,
                "userId": user_id,
                "role": role,
                "action": action,
                "resourceType": resource_type,
                "resourceId": resource_id or "",
                "createdAt": timestamp,
            }
        )
    except Exception as error:
        print("ACTIVITY LOG ERROR:", error)


def validate_status(data):
    status = str(data.get("status", "")).strip().lower()

    if status not in ("active", "inactive"):
        return None

    return status


def entity_response(item, id_field):
    if not item:
        return None

    return item


def create_password_reset_token():
    raw_token = secrets.token_urlsafe(32)

    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()

    return raw_token, token_hash, expires_at


# ============================================================
# SUPER ADMIN DASHBOARD
# ============================================================


@superadmin_bp.get("/dashboard")
@token_required(["super_admin"])
def dashboard():
    try:
        items = (
            get_all_entity("USER")
            + get_all_entity("STUDENT")
            + get_all_entity("TEACHER")
            + get_all_entity("DEPARTMENT")
            + get_all_entity("COURSE")
            + get_all_entity("SUBJECT")
        )

        stats = {
            "totalStudents": 0,
            "totalTeachers": 0,
            "totalAdmins": 0,
            "totalDepartments": 0,
            "totalCourses": 0,
            "totalSubjects": 0,
        }

        for item in items:
            if item.get("status") != "active":
                continue

            entity = item.get("entityType")

            if entity == "STUDENT":
                stats["totalStudents"] += 1

            elif entity == "TEACHER":
                stats["totalTeachers"] += 1

            elif entity == "USER" and item.get("role") == "admin":
                stats["totalAdmins"] += 1

            elif entity == "DEPARTMENT":
                stats["totalDepartments"] += 1

            elif entity == "COURSE":
                stats["totalCourses"] += 1

            elif entity == "SUBJECT":
                stats["totalSubjects"] += 1

        return {"success": True, "data": stats}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load dashboard",
            "error": str(error),
        }, 500


@superadmin_bp.post("/credentials/users/<user_id>/reset-password")
@token_required(["super_admin"])
def initiate_password_reset(user_id):
    reset_data = None

    try:
        # 1. Find user account
        table = get_table(Config.PORTAL_TABLE)

        user = get_item(table, f"USER#{user_id}", "PROFILE")

        if not user:
            return {"success": False, "message": "User account not found."}, 404

        email = user.get("email")

        if not email:
            return {
                "success": False,
                "message": "User does not have a registered email address.",
            }, 400

        # 2. Generate secure reset token (15-minute expiry)
        raw_token, token_hash, expires_at = create_password_reset_token()

        # 3. Save token in AcadlyxPasswordResets
        reset_data = save_password_reset(
            user=user, raw_token=raw_token, token_hash=token_hash, expires_at=expires_at
        )

        print("SUPERADMIN RESET: Save function returned.")
        print("SUPERADMIN RESET: Reset ID:", reset_data.get("resetId"))
        print("SUPERADMIN RESET: Email:", email)

        # 4. Generate frontend reset URL
        reset_link = (
            f"{Config.FRONTEND_URL.rstrip('/')}" f"/reset-password?token={raw_token}"
        )

        # 5. Send reset email
        email_sent = send_password_reset_email(email=email, reset_link=reset_link)

        # 6. If email fails, delete the generated reset token
        if not email_sent:
            delete_password_reset(reset_data["resetId"])

            return {
                "success": False,
                "message": (
                    "Unable to send password reset email. " "Please try again."
                ),
            }, 500

        # 7. Log successful request
        log_activity(
            action="Sent password reset email",
            resource_type="USER",
            resource_id=user_id,
        )

        # 8. Return response without exposing the token
        return {
            "success": True,
            "message": (f"Password reset link sent successfully to {email}."),
            "data": {"email": email, "expiresAt": expires_at},
        }, 200

    except Exception as error:
        print("PASSWORD RESET EMAIL ERROR:", str(error))

        # Invalidate the token if an error occurs after saving it
        if reset_data and reset_data.get("resetId"):
            try:
                delete_password_reset(reset_data["resetId"])
            except Exception as cleanup_error:
                print("PASSWORD RESET CLEANUP ERROR:", str(cleanup_error))

        return {
            "success": False,
            "message": "Unable to send password reset email.",
        }, 500


# ============================================================
# ADMINS
# ============================================================


@superadmin_bp.post("/admins")
@token_required(["super_admin"])
def create_admin():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    department_id = str(data.get("departmentId", "")).strip()

    if not name or not email or not password or not department_id:
        return {
            "success": False,
            "message": "Name, email, password and department are required",
        }, 400

    if len(password) < 8:
        return {
            "success": False,
            "message": "Password must contain at least 8 characters",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if get_user_by_email(email):
            return {
                "success": False,
                "message": "A user with this email already exists",
            }, 409

        department = get_item(table, f"DEPARTMENT#{department_id}")

        if not department or department.get("status") != "active":
            return {
                "success": False,
                "message": "Department not found or inactive",
            }, 404

        user_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",
            "userId": user_id,
            "name": name,
            "email": email,
            "passwordHash": hash_password(password),
            "role": "admin",
            "departmentId": department_id,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item, ConditionExpression="attribute_not_exists(PK)")

        log_activity("CREATE_ADMIN", "USER", user_id)

        return {
            "success": True,
            "message": "Admin created successfully",
            "admin": {
                "userId": user_id,
                "name": name,
                "email": email,
                "departmentId": department_id,
                "role": "admin",
                "status": "active",
            },
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create admin",
            "error": str(error),
        }, 500


@superadmin_bp.get("/admins")
@token_required(["super_admin"])
def get_admins():
    try:
        items = find_entity("USER", "role", "admin")

        data = []

        for item in items:
            data.append(
                {
                    "userId": item.get("userId"),
                    "name": item.get("name", ""),
                    "email": item.get("email", ""),
                    "departmentId": item.get("departmentId"),
                    "role": item.get("role"),
                    "status": item.get("status"),
                    "createdAt": item.get("createdAt"),
                    "updatedAt": item.get("updatedAt"),
                }
            )

        return {"success": True, "data": data}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load admins",
            "error": str(error),
        }, 500


@superadmin_bp.put("/admins/<user_id>")
@token_required(["super_admin"])
def update_admin(user_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        admin = get_item(table, f"USER#{user_id}")

        if not admin or admin.get("role") != "admin":
            return {
                "success": False,
                "message": "Admin not found",
            }, 404

        update_parts = []
        values = {}
        names = {}

        if "name" in data:
            name = str(data["name"]).strip()

            if not name:
                return {
                    "success": False,
                    "message": "Name cannot be empty",
                }, 400

            update_parts.append("#name = :name")
            names["#name"] = "name"
            values[":name"] = name

        if "email" in data:
            email = str(data["email"]).strip().lower()

            if not email:
                return {
                    "success": False,
                    "message": "Email cannot be empty",
                }, 400

            existing = get_user_by_email(email)

            if existing and existing.get("userId") != user_id:
                return {
                    "success": False,
                    "message": "Email already exists",
                }, 409

            update_parts.append("email = :email")
            values[":email"] = email

        if "departmentId" in data:
            department_id = str(data["departmentId"]).strip()

            if not department_id:
                return {
                    "success": False,
                    "message": "Department is required",
                }, 400

            department = get_item(table, f"DEPARTMENT#{department_id}")

            if not department or department.get("status") != "active":
                return {
                    "success": False,
                    "message": "Department not found or inactive",
                }, 404

            update_parts.append("departmentId = :departmentId")
            values[":departmentId"] = department_id

        if data.get("password"):
            password = str(data["password"])

            if len(password) < 8:
                return {
                    "success": False,
                    "message": "Password must contain at least 8 characters",
                }, 400

            update_parts.append("passwordHash = :passwordHash")
            values[":passwordHash"] = hash_password(password)

        if not update_parts:
            return {
                "success": False,
                "message": "No changes provided",
            }, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        kwargs = {
            "Key": {"PK": f"USER#{user_id}", "SK": "PROFILE"},
            "UpdateExpression": "SET " + ", ".join(update_parts),
            "ExpressionAttributeValues": values,
            "ReturnValues": "ALL_NEW",
        }

        if names:
            kwargs["ExpressionAttributeNames"] = names

        result = table.update_item(**kwargs)

        log_activity("UPDATE_ADMIN", "USER", user_id)

        updated_admin = result.get("Attributes", {})

        updated_admin.pop("passwordHash", None)

        return {
            "success": True,
            "message": "Admin updated successfully",
            "admin": updated_admin,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update admin",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/admins/<user_id>/status")
@token_required(["super_admin"])
def update_admin_status(user_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)
        admin = get_item(table, f"USER#{user_id}")

        if not admin or admin.get("role") != "admin":
            return {"success": False, "message": "Admin not found"}, 404

        result = table.update_item(
            Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_ADMIN_STATUS", "USER", user_id)

        return {
            "success": True,
            "message": "Admin status updated successfully",
            "admin": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update admin status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/admins/<user_id>")
@token_required(["super_admin"])
def delete_admin(user_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        admin = get_item(table, f"USER#{user_id}")

        if not admin or admin.get("role") != "admin":
            return {"success": False, "message": "Admin not found"}, 404

        delete_item(table, f"USER#{user_id}")

        log_activity("DELETE_ADMIN", "USER", user_id)

        return {
            "success": True,
            "message": "Admin deleted successfully",
            "userId": user_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete admin",
            "error": str(error),
        }, 500


# ============================================================
# DEPARTMENTS
# ============================================================


@superadmin_bp.post("/departments")
@token_required(["super_admin"])
def create_department():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    code = str(data.get("code", "")).strip().upper()
    description = str(data.get("description", "")).strip()

    if not name or not code:
        return {
            "success": False,
            "message": "Department name and code are required",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if find_entity("DEPARTMENT", "code", code):
            return {"success": False, "message": "Department code already exists"}, 409

        department_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"DEPARTMENT#{department_id}",
            "SK": "PROFILE",
            "entityType": "DEPARTMENT",
            "departmentId": department_id,
            "name": name,
            "code": code,
            "description": description,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("CREATE_DEPARTMENT", "DEPARTMENT", department_id)

        return {
            "success": True,
            "message": "Department created successfully",
            "department": item,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create department",
            "error": str(error),
        }, 500


@superadmin_bp.get("/departments")
@token_required(["super_admin", "admin"])
def get_departments():
    try:
        return {"success": True, "data": get_all_entity("DEPARTMENT")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load departments",
            "error": str(error),
        }, 500


@superadmin_bp.put("/departments/<department_id>")
@token_required(["super_admin"])
def update_department(department_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)
        department = get_item(table, f"DEPARTMENT#{department_id}")

        if not department:
            return {"success": False, "message": "Department not found"}, 404

        update_parts = []
        values = {}
        names = {}

        if "name" in data:
            name = str(data["name"]).strip()

            if not name:
                return {
                    "success": False,
                    "message": "Department name cannot be empty",
                }, 400

            update_parts.append("#name = :name")
            names["#name"] = "name"
            values[":name"] = name

        if "code" in data:
            code = str(data["code"]).strip().upper()

            duplicate = [
                x
                for x in find_entity("DEPARTMENT", "code", code)
                if x.get("departmentId") != department_id
            ]

            if duplicate:
                return {
                    "success": False,
                    "message": "Department code already exists",
                }, 409

            update_parts.append("#code = :code")
            names["#code"] = "code"
            values[":code"] = code

        if "description" in data:
            update_parts.append("description = :description")
            values[":description"] = str(data["description"]).strip()

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"DEPARTMENT#{department_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_DEPARTMENT", "DEPARTMENT", department_id)

        return {
            "success": True,
            "message": "Department updated successfully",
            "department": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update department",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/departments/<department_id>/status")
@token_required(["super_admin"])
def update_department_status(department_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"DEPARTMENT#{department_id}"):
            return {"success": False, "message": "Department not found"}, 404

        result = table.update_item(
            Key={"PK": f"DEPARTMENT#{department_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_DEPARTMENT_STATUS", "DEPARTMENT", department_id)

        return {
            "success": True,
            "message": "Department status updated successfully",
            "department": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update department status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/departments/<department_id>")
@token_required(["super_admin"])
def delete_department(department_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        department = get_item(table, f"DEPARTMENT#{department_id}")

        if not department:
            return {"success": False, "message": "Department not found"}, 404

        dependent_types = ["COURSE", "STUDENT", "TEACHER", "SUBJECT", "SECTION"]

        deleted = []

        for entity_type in dependent_types:
            items = find_entity(entity_type, "departmentId", department_id)

            for item in items:
                pk = item.get("PK")
                sk = item.get("SK")

                if pk and sk:
                    table.delete_item(Key={"PK": pk, "SK": sk})

                    deleted.append({"entityType": entity_type, "PK": pk, "SK": sk})

                    # Delete associated USER record
                    if entity_type in ("STUDENT", "TEACHER"):
                        user_id = item.get("userId")

                        if user_id:
                            delete_item(table, f"USER#{user_id}")

        delete_item(table, f"DEPARTMENT#{department_id}")

        log_activity("DELETE_DEPARTMENT", "DEPARTMENT", department_id)

        return {
            "success": True,
            "message": "Department and related records deleted successfully",
            "departmentId": department_id,
            "deletedRecords": deleted,
            "deletedCount": len(deleted),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Failed to delete department",
            "error": str(error),
        }, 500


# ============================================================
# COURSES
# ============================================================


@superadmin_bp.post("/courses")
@token_required(["super_admin"])
def create_course():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    duration_years = data.get("durationYears")

    if not name:
        return {"success": False, "message": "Course name is required"}, 400

    try:
        duration_years = int(duration_years)
    except (TypeError, ValueError):
        return {
            "success": False,
            "message": "Duration must be a whole number of years",
        }, 400

    if duration_years < 1 or duration_years > 10:
        return {
            "success": False,
            "message": "Duration must be between 1 and 10 years",
        }, 400

    try:
        course_id = str(uuid.uuid4())
        timestamp = now_iso()
        item = {
            "PK": f"COURSE#{course_id}",
            "SK": "PROFILE",
            "entityType": "COURSE",
            "courseId": course_id,
            "name": name,
            "durationYears": duration_years,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }
        get_table(Config.PORTAL_TABLE).put_item(Item=item)
        log_activity("CREATE_COURSE", "COURSE", course_id)
        return {
            "success": True,
            "message": "Course created successfully",
            "course": item,
        }, 201
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create course",
            "error": str(error),
        }, 500


@superadmin_bp.get("/courses")
@token_required(["super_admin", "admin"])
def get_courses():
    try:
        return {"success": True, "data": get_all_entity("COURSE")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load courses",
            "error": str(error),
        }, 500


@superadmin_bp.put("/courses/<course_id>")
@token_required(["super_admin"])
def update_course(course_id):
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()

    if not name:
        return {"success": False, "message": "Course name is required"}, 400

    try:
        duration_years = int(data.get("durationYears"))
    except (TypeError, ValueError):
        return {
            "success": False,
            "message": "Duration must be a whole number of years",
        }, 400

    if duration_years < 1 or duration_years > 10:
        return {
            "success": False,
            "message": "Duration must be between 1 and 10 years",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)
        course = get_item(table, f"COURSE#{course_id}")
        if not course:
            return {"success": False, "message": "Course not found"}, 404

        # Update only the two supported course fields. Legacy code/department
        # attributes on older records are intentionally left untouched.
        result = table.update_item(
            Key={"PK": f"COURSE#{course_id}", "SK": "PROFILE"},
            UpdateExpression="SET #name = :name, durationYears = :durationYears, updatedAt = :updatedAt, updatedBy = :updatedBy",
            ExpressionAttributeNames={"#name": "name"},
            ExpressionAttributeValues={
                ":name": name,
                ":durationYears": duration_years,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )
        log_activity("UPDATE_COURSE", "COURSE", course_id)
        return {
            "success": True,
            "message": "Course updated successfully",
            "course": result.get("Attributes", {}),
        }, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update course",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/courses/<course_id>/status")
@token_required(["super_admin"])
def update_course_status(course_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)
        course = get_item(table, f"COURSE#{course_id}")

        if not course:
            return {"success": False, "message": "Course not found"}, 404

        result = table.update_item(
            Key={"PK": f"COURSE#{course_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_COURSE_STATUS", "COURSE", course_id)

        return {
            "success": True,
            "message": "Course status updated successfully",
            "course": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update course status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/courses/<course_id>")
@token_required(["super_admin"])
def delete_course(course_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        course = get_item(table, f"COURSE#{course_id}")

        if not course:
            return {"success": False, "message": "Course not found"}, 404

        dependencies = []

        for entity_type in [
            "SUBJECT",
            "SECTION",
            "STUDENT",
            "TIMETABLE",
            "TEACHER_ASSIGNMENT",
        ]:
            dependencies.extend(
                [
                    item
                    for item in get_all_entity(entity_type)
                    if item.get("courseId") == course_id
                ]
            )

        if dependencies:
            return {
                "success": False,
                "message": (
                    "Course cannot be deleted because it is "
                    "being used by other records. "
                    "Delete dependent records first."
                ),
                "dependencies": [x.get("entityType") for x in dependencies],
            }, 409

        delete_item(table, f"COURSE#{course_id}")

        log_activity("DELETE_COURSE", "COURSE", course_id)

        return {
            "success": True,
            "message": "Course deleted successfully",
            "courseId": course_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete course",
            "error": str(error),
        }, 500


# ============================================================
# ACADEMIC YEARS
# ============================================================


@superadmin_bp.post("/academic-years")
@token_required(["super_admin"])
def create_academic_year():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    code = str(data.get("code", "")).strip().upper()
    start_date = str(data.get("startDate", "")).strip()
    end_date = str(data.get("endDate", "")).strip()
    status = str(data.get("status", "active")).strip().lower()

    # --------------------------------------------------
    # VALIDATION
    # --------------------------------------------------

    if not name or not start_date or not end_date:
        return {
            "success": False,
            "message": "Name, start date and end date are required",
        }, 400

    if not code:
        return {
            "success": False,
            "message": "Academic year code is required",
        }, 400

    if start_date >= end_date:
        return {
            "success": False,
            "message": "End date must be after start date",
        }, 400

    if status not in ("active", "inactive"):
        return {
            "success": False,
            "message": "Status must be active or inactive",
        }, 400

    table = None
    academic_year_id = str(uuid.uuid4())
    created_semester_ids = []

    try:
        table = get_table(Config.PORTAL_TABLE)

        # --------------------------------------------------
        # CHECK DUPLICATES
        # --------------------------------------------------

        if find_entity("ACADEMIC_YEAR", "name", name):
            return {
                "success": False,
                "message": "Academic year already exists",
            }, 409

        if find_entity("ACADEMIC_YEAR", "code", code):
            return {
                "success": False,
                "message": "Academic year code already exists",
            }, 409

        timestamp = now_iso()

        # --------------------------------------------------
        # CREATE ACADEMIC YEAR
        # --------------------------------------------------

        academic_year = {
            "PK": f"ACADEMIC_YEAR#{academic_year_id}",
            "SK": "PROFILE",
            "entityType": "ACADEMIC_YEAR",
            "academicYearId": academic_year_id,
            "name": name,
            "code": code,
            "startDate": start_date,
            "endDate": end_date,
            "status": status,
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(
            Item=academic_year,
            ConditionExpression="attribute_not_exists(PK)",
        )

        # --------------------------------------------------
        # AUTOMATICALLY CREATE 8 SEMESTERS
        # --------------------------------------------------

        semesters = []

        for semester_number in range(1, 9):

            semester_id = str(uuid.uuid4())

            semester = {
                "PK": f"SEMESTER#{semester_id}",
                "SK": "PROFILE",
                "entityType": "SEMESTER",
                "semesterId": semester_id,
                "name": f"Semester {semester_number}",
                "number": semester_number,
                "academicYearId": academic_year_id,
                "status": "active",
                "createdAt": timestamp,
                "updatedAt": timestamp,
                "createdBy": request.user.get("user_id"),
            }

            table.put_item(
                Item=semester,
                ConditionExpression="attribute_not_exists(PK)",
            )

            created_semester_ids.append(semester_id)
            semesters.append(semester)

        # --------------------------------------------------
        # ACTIVITY LOGS
        # --------------------------------------------------

        log_activity(
            "CREATE_ACADEMIC_YEAR",
            "ACADEMIC_YEAR",
            academic_year_id,
        )

        for semester in semesters:
            log_activity(
                "CREATE_SEMESTER",
                "SEMESTER",
                semester["semesterId"],
            )

        # --------------------------------------------------
        # SUCCESS RESPONSE
        # --------------------------------------------------

        return {
            "success": True,
            "message": ("Academic year created successfully " "with 8 semesters."),
            "academicYear": academic_year,
            "semesters": semesters,
            "semesterCount": len(semesters),
        }, 201

    except Exception as error:

        print("CREATE ACADEMIC YEAR ERROR:", error)

        # --------------------------------------------------
        # ROLLBACK PARTIALLY CREATED RECORDS
        # --------------------------------------------------

        if table:

            for semester_id in created_semester_ids:
                try:
                    table.delete_item(
                        Key={
                            "PK": f"SEMESTER#{semester_id}",
                            "SK": "PROFILE",
                        }
                    )
                except Exception as rollback_error:
                    print(
                        "SEMESTER ROLLBACK ERROR:",
                        rollback_error,
                    )

            try:
                table.delete_item(
                    Key={
                        "PK": f"ACADEMIC_YEAR#{academic_year_id}",
                        "SK": "PROFILE",
                    }
                )
            except Exception as rollback_error:
                print(
                    "ACADEMIC YEAR ROLLBACK ERROR:",
                    rollback_error,
                )

        return {
            "success": False,
            "message": ("Unable to create academic year and " "its semesters."),
            "error": str(error),
        }, 500


@superadmin_bp.get("/academic-years")
@token_required(["super_admin", "admin"])
def get_academic_years():
    try:
        return {"success": True, "data": get_all_entity("ACADEMIC_YEAR")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load academic years",
            "error": str(error),
        }, 500


@superadmin_bp.put("/academic-years/<academic_year_id>")
@token_required(["super_admin"])
def update_academic_year(academic_year_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        item = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")

        if not item:
            return {"success": False, "message": "Academic year not found"}, 404

        update_parts = []
        values = {}
        names = {}

        if "name" in data:
            name = str(data["name"]).strip()

            duplicate = [
                x
                for x in find_entity("ACADEMIC_YEAR", "name", name)
                if x.get("academicYearId") != academic_year_id
            ]

            if duplicate:
                return {
                    "success": False,
                    "message": "Academic year already exists",
                }, 409

            update_parts.append("#name = :name")
            names["#name"] = "name"
            values[":name"] = name

        start_date = data.get("startDate")
        end_date = data.get("endDate")

        if start_date is not None:
            start_date = str(start_date).strip()

            update_parts.append("startDate = :startDate")
            values[":startDate"] = start_date

        if end_date is not None:
            end_date = str(end_date).strip()

            update_parts.append("endDate = :endDate")
            values[":endDate"] = end_date

        final_start = start_date or item.get("startDate")
        final_end = end_date or item.get("endDate")

        if final_start >= final_end:
            return {
                "success": False,
                "message": "End date must be after start date",
            }, 400

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"ACADEMIC_YEAR#{academic_year_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_ACADEMIC_YEAR", "ACADEMIC_YEAR", academic_year_id)

        return {
            "success": True,
            "message": "Academic year updated successfully",
            "academicYear": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update academic year",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/academic-years/<academic_year_id>/status")
@token_required(["super_admin"])
def update_academic_year_status(academic_year_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"ACADEMIC_YEAR#{academic_year_id}"):
            return {"success": False, "message": "Academic year not found"}, 404

        result = table.update_item(
            Key={"PK": f"ACADEMIC_YEAR#{academic_year_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_ACADEMIC_YEAR_STATUS", "ACADEMIC_YEAR", academic_year_id)

        return {
            "success": True,
            "message": "Academic year status updated successfully",
            "academicYear": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update academic year status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/academic-years/<academic_year_id>")
@token_required(["super_admin"])
def delete_academic_year(academic_year_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        item = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")

        if not item:
            return {"success": False, "message": "Academic year not found"}, 404

        dependencies = []

        for entity_type in [
            "SEMESTER",
            "SUBJECT",
            "SECTION",
            "TIMETABLE",
            "STUDENT",
            "TEACHER_ASSIGNMENT",
        ]:
            dependencies.extend(
                [
                    x
                    for x in get_all_entity(entity_type)
                    if x.get("academicYearId") == academic_year_id
                ]
            )

        if dependencies:
            return {
                "success": False,
                "message": (
                    "Academic year cannot be deleted because "
                    "it is being used by other records."
                ),
                "dependencies": [x.get("entityType") for x in dependencies],
            }, 409

        delete_item(table, f"ACADEMIC_YEAR#{academic_year_id}")

        log_activity("DELETE_ACADEMIC_YEAR", "ACADEMIC_YEAR", academic_year_id)

        return {
            "success": True,
            "message": "Academic year deleted successfully",
            "academicYearId": academic_year_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Failed to delete academic year",
            "error": str(error),
        }, 500


# ============================================================
# SEMESTERS
# ============================================================


@superadmin_bp.post("/semesters")
@token_required(["super_admin"])
def create_semester():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    number = data.get("number")
    academic_year_id = str(data.get("academicYearId", "")).strip()

    if not name or number is None or not academic_year_id:
        return {
            "success": False,
            "message": ("Semester name, number and academic year " "are required"),
        }, 400

    try:
        number = int(number)
    except (TypeError, ValueError):
        return {
            "success": False,
            "message": "Semester number must be a valid number",
        }, 400

    if number <= 0:
        return {
            "success": False,
            "message": "Semester number must be greater than zero",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        academic_year = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")

        if not academic_year:
            return {"success": False, "message": "Academic year not found"}, 404

        if academic_year.get("status") != "active":
            return {"success": False, "message": "Academic year is inactive"}, 400

        existing = [
            x
            for x in get_all_entity("SEMESTER")
            if x.get("academicYearId") == academic_year_id and x.get("number") == number
        ]

        if existing:
            return {
                "success": False,
                "message": ("This semester already exists for " "the academic year"),
            }, 409

        semester_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"SEMESTER#{semester_id}",
            "SK": "PROFILE",
            "entityType": "SEMESTER",
            "semesterId": semester_id,
            "name": name,
            "number": number,
            "academicYearId": academic_year_id,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("CREATE_SEMESTER", "SEMESTER", semester_id)

        return {
            "success": True,
            "message": "Semester created successfully",
            "semester": item,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create semester",
            "error": str(error),
        }, 500


@superadmin_bp.get("/semesters")
@token_required(["super_admin", "admin"])
def get_semesters():
    try:
        return {"success": True, "data": get_all_entity("SEMESTER")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load semesters",
            "error": str(error),
        }, 500


@superadmin_bp.put("/semesters/<semester_id>")
@token_required(["super_admin"])
def update_semester(semester_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        semester = get_item(table, f"SEMESTER#{semester_id}")

        if not semester:
            return {"success": False, "message": "Semester not found"}, 404

        update_parts = []
        values = {}
        names = {}

        target_year = str(
            data.get("academicYearId", semester.get("academicYearId"))
        ).strip()

        academic_year = get_item(table, f"ACADEMIC_YEAR#{target_year}")

        if not academic_year:
            return {"success": False, "message": "Academic year not found"}, 404

        if academic_year.get("status") != "active":
            return {"success": False, "message": "Academic year is inactive"}, 400

        if "name" in data:
            name = str(data["name"]).strip()

            if not name:
                return {
                    "success": False,
                    "message": "Semester name cannot be empty",
                }, 400

            update_parts.append("#name = :name")
            names["#name"] = "name"
            values[":name"] = name

        target_number = semester.get("number")

        if "number" in data:
            try:
                target_number = int(data["number"])
            except (TypeError, ValueError):
                return {
                    "success": False,
                    "message": "Semester number must be valid",
                }, 400

            if target_number <= 0:
                return {
                    "success": False,
                    "message": "Semester number must be greater than zero",
                }, 400

            update_parts.append("#number = :number")
            names["#number"] = "number"
            values[":number"] = target_number

        duplicate = [
            x
            for x in get_all_entity("SEMESTER")
            if x.get("semesterId") != semester_id
            and x.get("academicYearId") == target_year
            and x.get("number") == target_number
        ]

        if duplicate:
            return {
                "success": False,
                "message": ("This semester already exists for " "the academic year"),
            }, 409

        if "academicYearId" in data:
            update_parts.append("academicYearId = :academicYearId")
            values[":academicYearId"] = target_year

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"SEMESTER#{semester_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_SEMESTER", "SEMESTER", semester_id)

        return {
            "success": True,
            "message": "Semester updated successfully",
            "semester": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update semester",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/semesters/<semester_id>/status")
@token_required(["super_admin"])
def update_semester_status(semester_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"SEMESTER#{semester_id}"):
            return {"success": False, "message": "Semester not found"}, 404

        result = table.update_item(
            Key={"PK": f"SEMESTER#{semester_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_SEMESTER_STATUS", "SEMESTER", semester_id)

        return {
            "success": True,
            "message": "Semester status updated successfully",
            "semester": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update semester status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/semesters/<semester_id>")
@token_required(["super_admin"])
def delete_semester(semester_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        semester = get_item(table, f"SEMESTER#{semester_id}")

        if not semester:
            return {"success": False, "message": "Semester not found"}, 404

        dependencies = []

        entity_types = ["SUBJECT", "SECTION", "TIMETABLE", "TEACHER_ASSIGNMENT"]

        for entity_type in entity_types:
            records = get_all_entity(entity_type) or []

            print(f"\n========== CHECKING {entity_type} ==========")
            print(f"Total records found: {len(records)}")

            for record in records:
                if record.get("semesterId") == semester_id:

                    print("\nMATCHING RECORD FOUND:")
                    print(
                        {
                            "entityType": record.get("entityType"),
                            "semesterId": record.get("semesterId"),
                            "PK": record.get("PK"),
                            "SK": record.get("SK"),
                            "sectionId": record.get("sectionId"),
                            "sectionName": record.get("sectionName"),
                            "subjectId": record.get("subjectId"),
                            "name": record.get("name"),
                        }
                    )

                    dependencies.append(
                        {
                            "entityType": entity_type,
                            "recordId": (
                                record.get("subjectId")
                                or record.get("sectionId")
                                or record.get("timetableId")
                                or record.get("teacherAssignmentId")
                                or record.get("PK")
                            ),
                            "name": (
                                record.get("name")
                                or record.get("subjectName")
                                or record.get("sectionName")
                            ),
                        }
                    )

        if dependencies:
            print("\n========== SEMESTER DELETE BLOCKED ==========")
            print("Semester ID:", semester_id)
            print("Dependencies:", dependencies)

            return {
                "success": False,
                "message": (
                    "Semester cannot be deleted because " "dependent records exist."
                ),
                "semesterId": semester_id,
                "dependencyCount": len(dependencies),
                "dependencies": dependencies,
            }, 409

        delete_item(table, f"SEMESTER#{semester_id}")

        log_activity("DELETE_SEMESTER", "SEMESTER", semester_id)

        return {
            "success": True,
            "message": "Semester deleted successfully",
            "semesterId": semester_id,
        }, 200

    except Exception as error:
        print("DELETE SEMESTER ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to delete semester",
            "error": str(error),
        }, 500


# ============================================================
# SECTIONS - COMMON ACROSS DEPARTMENTS AND SEMESTERS
# ============================================================


def validate_section_academic_year(table, academic_year_id):
    academic_year = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")
    if not academic_year:
        return "Academic year not found"
    if academic_year.get("status") != "active":
        return "Academic year is inactive"
    return None


@superadmin_bp.post("/sections")
@token_required(["super_admin"])
def create_section():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    academic_year_id = str(data.get("academicYearId", "")).strip()
    capacity = data.get("capacity", 60)

    if not name or not academic_year_id:
        return {
            "success": False,
            "message": "Section name and academic year are required",
        }, 400

    try:
        capacity = int(capacity)
        if capacity <= 0:
            return {
                "success": False,
                "message": "Capacity must be greater than zero",
            }, 400
    except (TypeError, ValueError):
        return {"success": False, "message": "Capacity must be a valid number"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)
        relation_error = validate_section_academic_year(table, academic_year_id)
        if relation_error:
            return {"success": False, "message": relation_error}, 400

        duplicate = [
            x
            for x in get_all_entity("SECTION")
            if str(x.get("name", "")).strip().casefold() == name.casefold()
            and x.get("academicYearId") == academic_year_id
        ]
        if duplicate:
            return {
                "success": False,
                "message": "This section already exists for the selected academic year",
            }, 409

        section_id = str(uuid.uuid4())
        timestamp = now_iso()
        item = {
            "PK": f"SECTION#{section_id}",
            "SK": "PROFILE",
            "entityType": "SECTION",
            "sectionId": section_id,
            "name": name,
            "academicYearId": academic_year_id,
            "capacity": capacity,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }
        table.put_item(Item=item)
        log_activity("CREATE_SECTION", "SECTION", section_id)
        return {
            "success": True,
            "message": "Section created successfully",
            "section": item,
        }, 201
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create section",
            "error": str(error),
        }, 500


@superadmin_bp.get("/sections")
@token_required(["super_admin", "admin"])
def get_sections():
    try:
        # Legacy department/course/semester properties are deliberately not exposed.
        sections = []
        for item in get_all_entity("SECTION"):
            section = {
                "sectionId": item.get("sectionId"),
                "name": item.get("name", ""),
                "academicYearId": item.get("academicYearId"),
                "capacity": item.get("capacity", 60),
                "status": item.get("status", "active"),
                "createdAt": item.get("createdAt"),
                "updatedAt": item.get("updatedAt"),
            }
            sections.append(section)
        sections.sort(
            key=lambda x: (
                str(x.get("name", "")).casefold(),
                str(x.get("academicYearId", "")),
            )
        )
        return {"success": True, "data": sections}, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load sections",
            "error": str(error),
        }, 500


@superadmin_bp.put("/sections/<section_id>")
@token_required(["super_admin"])
def update_section(section_id):
    data = request.get_json(silent=True) or {}
    try:
        table = get_table(Config.PORTAL_TABLE)
        section = get_item(table, f"SECTION#{section_id}")
        if not section:
            return {"success": False, "message": "Section not found"}, 404

        update_parts = []
        values = {}
        names = {}

        if "name" in data:
            name = str(data.get("name", "")).strip()
            if not name:
                return {
                    "success": False,
                    "message": "Section name cannot be empty",
                }, 400
            update_parts.append("#name = :name")
            names["#name"] = "name"
            values[":name"] = name
        else:
            name = str(section.get("name", "")).strip()

        academic_year_id = str(
            data.get("academicYearId", section.get("academicYearId", ""))
        ).strip()
        if "academicYearId" in data:
            if not academic_year_id:
                return {"success": False, "message": "Academic year is required"}, 400
            update_parts.append("academicYearId = :academicYearId")
            values[":academicYearId"] = academic_year_id

        if "capacity" in data:
            try:
                capacity = int(data.get("capacity"))
                if capacity <= 0:
                    return {
                        "success": False,
                        "message": "Capacity must be greater than zero",
                    }, 400
            except (TypeError, ValueError):
                return {
                    "success": False,
                    "message": "Capacity must be a valid number",
                }, 400
            update_parts.append("capacity = :capacity")
            values[":capacity"] = capacity

        relation_error = validate_section_academic_year(table, academic_year_id)
        if relation_error:
            return {"success": False, "message": relation_error}, 400

        duplicate = [
            x
            for x in get_all_entity("SECTION")
            if x.get("sectionId") != section_id
            and str(x.get("name", "")).strip().casefold() == name.casefold()
            and x.get("academicYearId") == academic_year_id
        ]
        if duplicate:
            return {
                "success": False,
                "message": "This section already exists for the selected academic year",
            }, 409

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])
        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")
        kwargs = {
            "Key": {"PK": f"SECTION#{section_id}", "SK": "PROFILE"},
            "UpdateExpression": "SET " + ", ".join(update_parts),
            "ExpressionAttributeValues": values,
            "ReturnValues": "ALL_NEW",
        }
        if names:
            kwargs["ExpressionAttributeNames"] = names
        result = table.update_item(**kwargs)
        log_activity("UPDATE_SECTION", "SECTION", section_id)
        updated = result.get("Attributes", {})
        public_section = {
            "sectionId": updated.get("sectionId"),
            "name": updated.get("name", ""),
            "academicYearId": updated.get("academicYearId"),
            "capacity": updated.get("capacity", 60),
            "status": updated.get("status", "active"),
            "createdAt": updated.get("createdAt"),
            "updatedAt": updated.get("updatedAt"),
        }
        return {
            "success": True,
            "message": "Section updated successfully",
            "section": public_section,
        }, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update section",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/sections/<section_id>/status")
@token_required(["super_admin"])
def update_section_status(section_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)
    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400
    try:
        table = get_table(Config.PORTAL_TABLE)
        if not get_item(table, f"SECTION#{section_id}"):
            return {"success": False, "message": "Section not found"}, 404
        result = table.update_item(
            Key={"PK": f"SECTION#{section_id}", "SK": "PROFILE"},
            UpdateExpression="SET #status = :status, updatedAt = :updatedAt, updatedBy = :updatedBy",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now_iso(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )
        log_activity("UPDATE_SECTION_STATUS", "SECTION", section_id)
        return {
            "success": True,
            "message": "Section status updated successfully",
            "section": result.get("Attributes", {}),
        }, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update section status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/sections/<section_id>")
@token_required(["super_admin"])
def delete_section(section_id):
    try:
        table = get_table(Config.PORTAL_TABLE)
        if not get_item(table, f"SECTION#{section_id}"):
            return {"success": False, "message": "Section not found"}, 404

        # Do not delete a shared section while any student or academic record uses it.
        dependency_types = ["STUDENT", "TIMETABLE", "TEACHER_ASSIGNMENT", "ATTENDANCE"]
        dependencies = []
        for entity_type in dependency_types:
            dependencies.extend(
                [
                    x
                    for x in get_all_entity(entity_type)
                    if str(x.get("sectionId", "")) == str(section_id)
                ]
            )
        if dependencies:
            return {
                "success": False,
                "message": "Section cannot be deleted because it is being used by students or academic records. Deactivate it instead.",
                "dependencies": sorted(
                    set(x.get("entityType", "RECORD") for x in dependencies)
                ),
                "dependencyCount": len(dependencies),
            }, 409

        delete_item(table, f"SECTION#{section_id}")
        log_activity("DELETE_SECTION", "SECTION", section_id)
        return {
            "success": True,
            "message": "Section deleted successfully",
            "sectionId": section_id,
        }, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete section",
            "error": str(error),
        }, 500


def generate_employee_id():
    """
    Generates sequential employee IDs.

    Format:
    EMP + CURRENT YEAR + 3 DIGIT SEQUENCE

    Example:
    EMP2026001
    EMP2026002
    EMP2026003
    """

    year = datetime.now().year
    prefix = f"EMP{year}"

    teachers = get_all_entity("TEACHER")

    employee_numbers = []

    for teacher in teachers:
        employee_id = str(teacher.get("employeeId", "")).strip()

        if employee_id.startswith(prefix):

            sequence_part = employee_id[len(prefix) :]

            try:
                sequence_number = int(sequence_part)
                employee_numbers.append(sequence_number)

            except ValueError:
                continue

    next_number = max(employee_numbers, default=0) + 1

    return f"{prefix}{next_number:03d}"


# ============================================================
# TEACHERS
# ============================================================


def get_teacher_by_employee_id(employee_id):
    """
    Find an existing teacher using employeeId in DynamoDB.
    """

    if not employee_id:
        return None

    teachers = get_all_entity("TEACHER")

    for teacher in teachers:
        if (
            str(teacher.get("employeeId", "")).strip().lower()
            == str(employee_id).strip().lower()
        ):
            return teacher

    return None


# ============================================================
# SEND TEACHER CREDENTIALS EMAIL
# ============================================================


def send_teacher_credentials(email, teacher_name, employee_id, temporary_password):
    message = Message(
        subject="Your Acadlyx Teacher Account Credentials",
        recipients=[email],
        sender=Config.MAIL_DEFAULT_SENDER,
    )

    message.body = f"""
Hello {teacher_name},

Welcome to Acadlyx!

Your teacher account has been successfully created.

Here are your login credentials:

Employee ID: {employee_id}
Email: {email}
Temporary Password: {temporary_password}

Please use these credentials to log in to the Acadlyx portal.

For security, please change your temporary password after logging in.

Acadlyx
Smart Attendance Management System
"""

    mail.send(message)

    return True


# ============================================================
# CREATE TEACHER
# ============================================================


@superadmin_bp.post("/teachers")
@token_required(["super_admin"])
def create_teacher():

    import secrets
    import string

    data = request.get_json(silent=True) or {}

    # --------------------------------------------------------
    # BASIC DETAILS
    # --------------------------------------------------------

    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()

    department = str(data.get("department") or "").strip()
    designation = str(data.get("designation") or "").strip()
    phone = str(data.get("phone") or "").strip()

    if not name:
        return {"success": False, "message": "Teacher name is required"}, 400

    if not email:
        return {"success": False, "message": "Email is required"}, 400

    try:

        table = get_table(Config.PORTAL_TABLE)

        # ----------------------------------------------------
        # CHECK DUPLICATE EMAIL
        # ----------------------------------------------------

        existing_user = get_user_by_email(email)

        if existing_user:
            return {"success": False, "message": "Email already exists"}, 409

        # ----------------------------------------------------
        # GENERATE EMPLOYEE ID
        # ----------------------------------------------------

        employee_id = generate_employee_id()

        existing_teacher = get_teacher_by_employee_id(employee_id)

        if existing_teacher:
            return {
                "success": False,
                "message": "Employee ID already exists. Please try again.",
            }, 409

        # ----------------------------------------------------
        # GENERATE TEMPORARY PASSWORD
        # ----------------------------------------------------

        characters = string.ascii_letters + string.digits + "@#$!"

        password = "".join(secrets.choice(characters) for _ in range(12))

        # ----------------------------------------------------
        # GENERATE IDS
        # ----------------------------------------------------

        teacher_id = str(uuid.uuid4())
        user_id = str(uuid.uuid4())

        timestamp = now_iso()

        # ----------------------------------------------------
        # CREATE USER ACCOUNT
        # ----------------------------------------------------

        user = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",
            "userId": user_id,
            "teacherId": teacher_id,
            "name": name,
            "email": email,
            "employeeId": employee_id,
            "passwordHash": hash_password(password),
            "role": "teacher",
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        # ----------------------------------------------------
        # CREATE TEACHER PROFILE
        # ----------------------------------------------------

        teacher = {
            "PK": f"TEACHER#{teacher_id}",
            "SK": "PROFILE",
            "entityType": "TEACHER",
            "teacherId": teacher_id,
            "userId": user_id,
            "name": name,
            "email": email,
            "employeeId": employee_id,
            "department": department,
            "designation": designation,
            "phone": phone,
            "status": "active",
            "emailStatus": "pending",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        # ----------------------------------------------------
        # SAVE USER
        # ----------------------------------------------------

        table.put_item(Item=user)

        # ----------------------------------------------------
        # SAVE TEACHER
        # ----------------------------------------------------

        try:

            table.put_item(Item=teacher)

        except Exception:

            table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

            raise

        # ----------------------------------------------------
        # SEND CREDENTIALS EMAIL
        # ----------------------------------------------------

        email_sent = False

        try:

            send_teacher_credentials(
                email=email,
                teacher_name=name,
                employee_id=employee_id,
                temporary_password=password,
            )

            email_sent = True

        except Exception as email_error:

            print("TEACHER EMAIL ERROR:", str(email_error))

        # ----------------------------------------------------
        # UPDATE EMAIL STATUS
        # ----------------------------------------------------

        table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET emailStatus = :emailStatus, " "updatedAt = :updatedAt"
            ),
            ExpressionAttributeValues={
                ":emailStatus": ("sent" if email_sent else "failed"),
                ":updatedAt": now_iso(),
            },
        )

        # ----------------------------------------------------
        # ACTIVITY LOG
        # ----------------------------------------------------

        log_activity("CREATE_TEACHER", "TEACHER", teacher_id)

        # ----------------------------------------------------
        # RESPONSE
        # ----------------------------------------------------

        return {
            "success": True,
            "message": (
                "Teacher created successfully and credentials emailed."
                if email_sent
                else "Teacher created, but credentials email failed. Please resend."
            ),
            "emailSent": email_sent,
            # Retained for compatibility with your existing frontend.
            "temporaryPassword": password,
            "teacher": {
                "teacherId": teacher_id,
                "userId": user_id,
                "name": name,
                "email": email,
                "employeeId": employee_id,
                "department": department,
                "designation": designation,
                "phone": phone,
                "status": "active",
                "emailStatus": ("sent" if email_sent else "failed"),
            },
        }, 201

    except Exception as error:

        print("CREATE TEACHER ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to create teacher",
            "error": str(error),
        }, 500

        # ============================================================


# RESEND TEACHER CREDENTIALS
# ============================================================


@superadmin_bp.post("/teachers/<teacher_id>/resend-credentials")
@token_required(["super_admin"])
def resend_teacher_credentials(teacher_id):

    import secrets
    import string

    try:

        table = get_table(Config.PORTAL_TABLE)

        # ----------------------------------------------------
        # GET TEACHER
        # ----------------------------------------------------

        teacher = get_item(table, f"TEACHER#{teacher_id}")

        if not teacher:

            return {"success": False, "message": "Teacher not found"}, 404

        user_id = teacher.get("userId")

        if not user_id:

            return {
                "success": False,
                "message": "Teacher account is not linked to a user",
            }, 404

        # ----------------------------------------------------
        # GET USER
        # ----------------------------------------------------

        user = get_item(table, f"USER#{user_id}")

        if not user:

            return {"success": False, "message": "Teacher login account not found"}, 404

        if user.get("role") != "teacher":

            return {"success": False, "message": "Invalid teacher account"}, 400

        # ----------------------------------------------------
        # GENERATE NEW PASSWORD
        # ----------------------------------------------------

        characters = string.ascii_letters + string.digits + "@#$!"

        password = "".join(secrets.choice(characters) for _ in range(12))

        old_password_hash = user.get("passwordHash")

        # ----------------------------------------------------
        # UPDATE PASSWORD
        # ----------------------------------------------------

        table.update_item(
            Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET passwordHash = :passwordHash, " "updatedAt = :updatedAt"
            ),
            ExpressionAttributeValues={
                ":passwordHash": hash_password(password),
                ":updatedAt": now_iso(),
            },
        )

        # ----------------------------------------------------
        # SEND EMAIL
        # ----------------------------------------------------

        try:

            send_teacher_credentials(
                email=teacher.get("email"),
                teacher_name=teacher.get("name"),
                employee_id=teacher.get("employeeId"),
                temporary_password=password,
            )

        except Exception as email_error:

            print("RESEND TEACHER EMAIL ERROR:", str(email_error))

            # Restore the previous password if email fails.
            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression=(
                    "SET passwordHash = :oldHash, " "updatedAt = :updatedAt"
                ),
                ExpressionAttributeValues={
                    ":oldHash": old_password_hash,
                    ":updatedAt": now_iso(),
                },
            )

            return {
                "success": False,
                "message": "Email could not be sent. Previous password remains unchanged.",
            }, 500

        # ----------------------------------------------------
        # UPDATE EMAIL STATUS
        # ----------------------------------------------------

        table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=("SET emailStatus = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeValues={":status": "sent", ":updatedAt": now_iso()},
        )

        log_activity("RESEND_TEACHER_CREDENTIALS", "TEACHER", teacher_id)

        return {
            "success": True,
            "message": "New login credentials sent successfully.",
            "emailSent": True,
        }, 200

    except Exception as error:

        print("RESEND CREDENTIALS ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to resend teacher credentials",
            "error": str(error),
        }, 500

    # =====================================================
    # ERROR HANDLING
    # =====================================================

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to create teacher",
            "error": str(error),
        }, 500


# ============================================================
# REPAIR EXISTING TEACHER USER LINKS
# ============================================================


@superadmin_bp.post("/teachers/repair-links")
@token_required(["super_admin"])
def repair_teacher_links():

    try:

        table = get_table(Config.PORTAL_TABLE)

        teachers = get_all_entity("TEACHER")

        repaired = []
        skipped = []
        failed = []

        for teacher in teachers:

            teacher_id = teacher.get("teacherId")
            user_id = teacher.get("userId")

            if not teacher_id or not user_id:
                skipped.append(
                    {
                        "teacherId": teacher_id,
                        "userId": user_id,
                        "reason": "Missing teacherId or userId in teacher profile",
                    }
                )
                continue

            # Get the corresponding USER record
            user = get_item(table, f"USER#{user_id}")

            if not user:
                skipped.append(
                    {
                        "teacherId": teacher_id,
                        "userId": user_id,
                        "reason": "USER record not found",
                    }
                )
                continue

            # Check user role
            if user.get("role") != "teacher":
                skipped.append(
                    {
                        "teacherId": teacher_id,
                        "userId": user_id,
                        "reason": "User role is not teacher",
                    }
                )
                continue

            # Check if already correctly linked
            if user.get("teacherId") == teacher_id:
                skipped.append(
                    {
                        "teacherId": teacher_id,
                        "userId": user_id,
                        "reason": "Already linked correctly",
                    }
                )
                continue

            # Repair the USER record
            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression="SET teacherId = :teacherId, updatedAt = :updatedAt",
                ExpressionAttributeValues={
                    ":teacherId": teacher_id,
                    ":updatedAt": datetime.utcnow().isoformat(),
                },
            )

            repaired.append(
                {
                    "teacherId": teacher_id,
                    "userId": user_id,
                    "name": teacher.get("name"),
                    "email": teacher.get("email"),
                }
            )

        return {
            "success": True,
            "message": "Teacher link repair completed",
            "totalTeachers": len(teachers),
            "repairedCount": len(repaired),
            "skippedCount": len(skipped),
            "failedCount": len(failed),
            "repaired": repaired,
            "skipped": skipped,
            "failed": failed,
        }, 200

    except Exception as error:

        print("Repair teacher links error:", str(error))

        return {
            "success": False,
            "message": "Unable to repair teacher links",
            "error": str(error),
        }, 500


@superadmin_bp.get("/teachers")
@token_required(["super_admin"])
def get_teachers():
    try:
        return {"success": True, "data": get_all_entity("TEACHER")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load teachers",
            "error": str(error),
        }, 500


@superadmin_bp.put("/teachers/<teacher_id>")
@token_required(["super_admin"])
def update_teacher(teacher_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        teacher = get_item(table, f"TEACHER#{teacher_id}")

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        update_parts = []
        values = {}
        names = {}

        fields = ["name", "email", "phone", "employeeId", "departmentId"]

        for field in fields:
            if field not in data:
                continue

            value = str(data[field]).strip()

            if field == "email":
                value = value.lower()

                existing = get_user_by_email(value)

                if existing and existing.get("userId") != teacher.get("userId"):
                    return {"success": False, "message": "Email already exists"}, 409

            if field == "employeeId" and value:
                duplicate = [
                    x
                    for x in get_all_entity("TEACHER")
                    if x.get("employeeId") == value and x.get("teacherId") != teacher_id
                ]

                if duplicate:
                    return {
                        "success": False,
                        "message": "Employee ID already exists",
                    }, 409

            if field == "departmentId" and value:
                if not get_item(table, f"DEPARTMENT#{value}"):
                    return {"success": False, "message": "Department not found"}, 404

            update_parts.append(f"#{field} = :{field}")
            names[f"#{field}"] = field
            values[f":{field}"] = value

        if data.get("password"):
            password = str(data["password"])

            if len(password) < 8:
                return {
                    "success": False,
                    "message": "Password must contain at least 8 characters",
                }, 400

            if teacher.get("userId"):
                table.update_item(
                    Key={"PK": f"USER#{teacher['userId']}", "SK": "PROFILE"},
                    UpdateExpression=(
                        "SET passwordHash = :passwordHash, " "updatedAt = :updatedAt"
                    ),
                    ExpressionAttributeValues={
                        ":passwordHash": hash_password(password),
                        ":updatedAt": now_iso(),
                    },
                )

        if not update_parts:
            if data.get("password"):
                return {
                    "success": True,
                    "message": "Teacher password updated successfully",
                    "teacher": teacher,
                }, 200

            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        updated = result.get("Attributes", {})

        # Keep USER profile synchronized
        user_id = teacher.get("userId")

        if user_id:
            user_updates = []
            user_values = {}

            if "name" in data:
                user_updates.append(" #name = :name".strip())
                user_values[":name"] = str(data["name"]).strip()

            if "email" in data:
                user_updates.append("email = :email")
                user_values[":email"] = str(data["email"]).strip().lower()

            if user_updates:
                table.update_item(
                    Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                    UpdateExpression=(
                        "SET " + ", ".join(user_updates) + ", updatedAt = :updatedAt"
                    ),
                    ExpressionAttributeNames=(
                        {"#name": "name"} if "name" in data else None
                    ),
                    ExpressionAttributeValues={**user_values, ":updatedAt": now_iso()},
                )

        log_activity("UPDATE_TEACHER", "TEACHER", teacher_id)

        return {
            "success": True,
            "message": "Teacher updated successfully",
            "teacher": updated,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update teacher",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/teachers/<teacher_id>/status")
@token_required(["super_admin"])
def update_teacher_status(teacher_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        teacher = get_item(table, f"TEACHER#{teacher_id}")

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        result = table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            ReturnValues="ALL_NEW",
        )

        user_id = teacher.get("userId")

        if user_id:
            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            )

        log_activity("UPDATE_TEACHER_STATUS", "TEACHER", teacher_id)

        return {
            "success": True,
            "message": "Teacher status updated successfully",
            "teacher": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update teacher status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/teachers/<teacher_id>")
@token_required(["super_admin"])
def delete_teacher(teacher_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        # 1. Find teacher
        teacher = get_item(table, f"TEACHER#{teacher_id}")

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        # 2. Check subject assignments
        teacher_dependencies = [
            x
            for x in get_all_entity("TEACHER_ASSIGNMENT")
            if x.get("teacherId") == teacher_id
        ]

        # 3. Check timetable dependencies
        timetable_dependencies = [
            x for x in get_all_entity("TIMETABLE") if x.get("teacherId") == teacher_id
        ]

        # 4. Prevent deletion if academic dependencies exist
        if teacher_dependencies or timetable_dependencies:

            assignment_count = len(teacher_dependencies)
            timetable_count = len(timetable_dependencies)

            return {
                "success": False,
                "message": (
                    f"Cannot permanently delete {teacher.get('name', 'this teacher')}. "
                    f"The teacher is associated with "
                    f"{assignment_count} subject assignment(s) and "
                    f"{timetable_count} timetable record(s). "
                    "Deactivate the teacher instead to preserve academic records."
                ),
                "dependencies": {
                    "teacherAssignments": teacher_dependencies,
                    "timetableRecords": timetable_dependencies,
                    "teacherAssignmentCount": assignment_count,
                    "timetableRecordCount": timetable_count,
                },
            }, 409

        # 5. Delete teacher record
        delete_item(table, f"TEACHER#{teacher_id}")

        # 6. Delete linked user account if available
        if teacher.get("userId"):
            delete_item(table, f"USER#{teacher['userId']}")

        # 7. Record activity
        log_activity("DELETE_TEACHER", "TEACHER", teacher_id)

        # 8. Return success
        return {
            "success": True,
            "message": "Teacher permanently deleted successfully",
            "teacherId": teacher_id,
        }, 200

    except Exception as error:
        print("Delete teacher error:", error)

        return {
            "success": False,
            "message": "Unable to delete teacher",
            "error": str(error),
        }, 500


def generate_admission_number(table):
    year = datetime.now().year

    prefix = f"ADM{year}"

    students = get_all_entity("STUDENT")

    numbers = []

    for student in students:
        admission_number = student.get("admissionNumber", "")

        if admission_number.startswith(prefix):
            try:
                numbers.append(int(admission_number[len(prefix) :]))
            except ValueError:
                continue

    next_number = max(numbers, default=0) + 1

    return f"{prefix}{next_number:04d}"


def generate_roll_number(table, course_id):
    scan_kwargs = {
        "FilterExpression": ("entityType = :entityType AND courseId = :courseId"),
        "ExpressionAttributeValues": {
            ":entityType": "ROLL_NUMBER_RULE",
            ":courseId": course_id,
        },
    }

    rules = []

    while True:
        response = table.scan(**scan_kwargs)

        rules.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    rule = next(
        (item for item in rules if item.get("status") == "active"),
        None,
    )

    if not rule:
        raise ValueError("No active roll-number rule exists for this course.")

    sequence = int(rule.get("nextSequence", rule.get("startingNumber", 1)))
    prefix = str(rule.get("prefix", ""))
    sequence_length = int(rule.get("sequenceLength", 3))

    roll_number = f"{prefix}{sequence:0{sequence_length}d}"

    # Atomically increment nextSequence
    table.update_item(
        Key={
            "PK": rule["PK"],
            "SK": rule["SK"],
        },
        UpdateExpression="SET nextSequence = nextSequence + :inc, updatedAt = :updatedAt",
        ConditionExpression="nextSequence = :current",
        ExpressionAttributeValues={
            ":inc": 1,
            ":current": sequence,
            ":updatedAt": now_iso(),
        },
    )

    return roll_number


# ============================================================
# STUDENTS
# ============================================================


@superadmin_bp.post("/students")
@token_required(["super_admin"])
def create_student():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", "")).strip()

    if not password:
        password = str(uuid.uuid4())[:12]

    phone = str(data.get("phone", "")).strip()
    department_id = str(data.get("departmentId", "")).strip()
    course_id = str(data.get("courseId", "")).strip()
    section_id = str(data.get("sectionId", "")).strip()
    academic_year_id = str(data.get("academicYearId", "")).strip()
    semester_id = str(data.get("semesterId", "")).strip()

    if not name or not email:
        return {"success": False, "message": "Name and email are required"}, 400

    if len(password) < 8:
        return {
            "success": False,
            "message": "Password must contain at least 8 characters",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        # Check duplicate email
        if get_user_by_email(email):
            return {"success": False, "message": "Email already exists"}, 409

        # Validate department
        if department_id:
            department = get_item(table, f"DEPARTMENT#{department_id}")

            if not department:
                return {"success": False, "message": "Department not found"}, 404

        # Validate course
        if course_id:
            course = get_item(table, f"COURSE#{course_id}")

            if not course:
                return {"success": False, "message": "Course not found"}, 404

        # Validate section
        if section_id:
            section = get_item(table, f"SECTION#{section_id}")

            if not section:
                return {"success": False, "message": "Section not found"}, 404

            # Block inactive sections
            if section.get("status", "active") != "active":
                return {
                    "success": False,
                    "message": "Cannot assign student to an inactive section.",
                }, 400

            # Validate section academic year
            if (
                academic_year_id
                and str(section.get("academicYearId", "")) != academic_year_id
            ):
                return {
                    "success": False,
                    "message": (
                        "Selected section does not belong "
                        "to the selected academic year."
                    ),
                }, 400

        # Generate automatic numbers
        admission_number = generate_admission_number(table)

        roll_number = None

        if course_id:
            roll_number = generate_roll_number(table, course_id)

        # Generate IDs
        user_id = str(uuid.uuid4())
        student_id = str(uuid.uuid4())
        timestamp = now_iso()

        # User record
        user = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",
            "userId": user_id,
            "name": name,
            "email": email,
            "passwordHash": hash_password(password),
            "role": "student",
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        # Student record
        student = {
            "PK": f"STUDENT#{student_id}",
            "SK": "PROFILE",
            "entityType": "STUDENT",
            "studentId": student_id,
            "userId": user_id,
            "admissionNumber": admission_number,
            "rollNumber": roll_number,
            "name": name,
            "email": email,
            "phone": phone,
            "departmentId": department_id,
            "courseId": course_id,
            "sectionId": section_id,
            "academicYearId": academic_year_id,
            "semesterId": semester_id,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        # Save to DynamoDB
        table.put_item(Item=user)
        table.put_item(Item=student)

        # Log activity
        log_activity("CREATE_STUDENT", "STUDENT", student_id)

        # Send credentials email
        email_sent = send_student_credentials(
            email=email,
            student_name=name,
            temporary_password=password,
            admission_number=admission_number,
            roll_number=roll_number,
        )

        return {
            "success": True,
            "message": (
                "Student created successfully and credentials sent to email"
                if email_sent
                else "Student created successfully, but email could not be sent"
            ),
            "emailSent": email_sent,
            "student": student,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create student",
            "error": str(error),
        }, 500


@superadmin_bp.get("/students")
@token_required(["super_admin"])
def get_students():
    try:
        return {"success": True, "data": get_all_entity("STUDENT")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load students",
            "error": str(error),
        }, 500


@superadmin_bp.put("/students/<student_id>")
@token_required(["super_admin"])
def update_student(student_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        student = get_item(table, f"STUDENT#{student_id}")

        if not student:
            return {"success": False, "message": "Student not found"}, 404

        # All fields that SuperAdmin is allowed to update.
        allowed_fields = [
            # Basic details
            "name",
            "email",
            "phone",
            "admissionNumber",
            # Academic details
            "departmentId",
            "courseId",
            "sectionId",
            "academicYearId",
            "semesterId",
            # Personal details
            "dateOfBirth",
            "gender",
            "bloodGroup",
            # Address details
            "addressLine1",
            "addressLine2",
            "city",
            "state",
            "pinCode",
            "country",
            # Guardian details
            "guardianName",
            "guardianRelationship",
            "guardianPhone",
            "guardianEmail",
            "emergencyContact",
            # Additional details
            "admissionDate",
            "studentCategory",
            "nationality",
            "allergies",
            "medicalInformation",
        ]

        update_parts = []
        expression_names = {}
        expression_values = {}

        for field in allowed_fields:
            if field not in data:
                continue

            value = str(data[field] or "").strip()

            if field in ["email", "guardianEmail"]:
                value = value.lower()

            # Validate duplicate student email.
            if field == "email" and value:
                existing_user = get_user_by_email(value)

                if existing_user and existing_user.get("userId") != student.get(
                    "userId"
                ):
                    return {"success": False, "message": "Email already exists"}, 409

            # Validate duplicate admission number.
            if field == "admissionNumber" and value:
                duplicate = [
                    item
                    for item in get_all_entity("STUDENT")
                    if item.get("admissionNumber") == value
                    and item.get("studentId") != student_id
                ]

                if duplicate:
                    return {
                        "success": False,
                        "message": "Admission number already exists",
                    }, 409

            placeholder = f"#{field}"
            value_placeholder = f":{field}"

            update_parts.append(f"{placeholder} = {value_placeholder}")

            expression_names[placeholder] = field
            expression_values[value_placeholder] = value

        # Update password separately.
        if data.get("password"):
            password = str(data["password"])

            if len(password) < 8:
                return {
                    "success": False,
                    "message": "Password must contain at least 8 characters",
                }, 400

            if student.get("userId"):
                table.update_item(
                    Key={"PK": f"USER#{student['userId']}", "SK": "PROFILE"},
                    UpdateExpression=(
                        "SET passwordHash = :passwordHash, " "updatedAt = :updatedAt"
                    ),
                    ExpressionAttributeValues={
                        ":passwordHash": hash_password(password),
                        ":updatedAt": now_iso(),
                    },
                )

        # Check whether there are any student fields to update.
        if not update_parts:
            if data.get("password"):
                return {
                    "success": True,
                    "message": "Student password updated successfully",
                    "student": student,
                }, 200

            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        expression_values[":updatedAt"] = now_iso()
        expression_values[":updatedBy"] = request.user.get("user_id")

        # Save all student details in the existing STUDENT record.
        result = table.update_item(
            Key={"PK": f"STUDENT#{student_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW",
        )

        updated_student = result.get("Attributes", {})

        # Keep the linked USER record synchronized.
        if student.get("userId"):
            user_updates = []
            user_values = {":updatedAt": now_iso()}
            user_names = {}

            if "name" in data:
                user_updates.append("#name = :name")
                user_names["#name"] = "name"
                user_values[":name"] = str(data["name"] or "").strip()

            if "email" in data:
                user_updates.append("email = :email")
                user_values[":email"] = str(data["email"] or "").strip().lower()

            if user_updates:
                user_updates.append("updatedAt = :updatedAt")

                table.update_item(
                    Key={"PK": f"USER#{student['userId']}", "SK": "PROFILE"},
                    UpdateExpression="SET " + ", ".join(user_updates),
                    ExpressionAttributeNames=user_names,
                    ExpressionAttributeValues=user_values,
                )

        log_activity("UPDATE_STUDENT", "STUDENT", student_id)

        return {
            "success": True,
            "message": "Student updated successfully",
            "student": updated_student,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update student",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/students/<student_id>/status")
@token_required(["super_admin"])
def update_student_status(student_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        student = get_item(table, f"STUDENT#{student_id}")

        if not student:
            return {"success": False, "message": "Student not found"}, 404

        result = table.update_item(
            Key={"PK": f"STUDENT#{student_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            ReturnValues="ALL_NEW",
        )

        if student.get("userId"):
            table.update_item(
                Key={"PK": f"USER#{student['userId']}", "SK": "PROFILE"},
                UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            )

        log_activity("UPDATE_STUDENT_STATUS", "STUDENT", student_id)

        return {
            "success": True,
            "message": "Student status updated successfully",
            "student": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update student status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/students/<student_id>")
@token_required(["super_admin"])
def delete_student(student_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        student = get_item(table, f"STUDENT#{student_id}")

        if not student:
            return {"success": False, "message": "Student not found"}, 404

        delete_item(table, f"STUDENT#{student_id}")

        if student.get("userId"):
            delete_item(table, f"USER#{student['userId']}")

        log_activity("DELETE_STUDENT", "STUDENT", student_id)

        return {
            "success": True,
            "message": "Student deleted successfully",
            "studentId": student_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete student",
            "error": str(error),
        }, 500


# ============================================================
# SUBJECTS
# ============================================================


# ============================================================
# SUBJECT BULK IMPORT (XLSX / CSV)
# ============================================================

BULK_SUBJECT_HEADERS = [
    "Subject Code",
    "Subject Name",
    "Semester",
    "Credits",
    "Type",
]
BULK_SUBJECT_TYPES = {"theory", "practical"}


def _bulk_read_subject_rows(file_storage):
    """Read uploaded XLSX or CSV. Returns (rows, error)."""
    filename = (file_storage.filename or "").lower()
    try:
        if filename.endswith(".csv"):
            text = file_storage.read().decode("utf-8-sig")
            reader = csv.DictReader(io.StringIO(text))
            if not reader.fieldnames:
                return [], "CSV file is empty or has no header row"
            normalized_headers = {
                str(header or "").strip().lower(): header
                for header in reader.fieldnames
            }
            missing = [
                header
                for header in BULK_SUBJECT_HEADERS
                if header.lower() not in normalized_headers
            ]
            if missing:
                return [], "Missing columns: " + ", ".join(missing)
            rows = []
            for row_num, row in enumerate(reader, start=2):
                rows.append(
                    {
                        "sourceRow": row_num,
                        **{
                            key: row.get(normalized_headers[key.lower()])
                            for key in BULK_SUBJECT_HEADERS
                        },
                    }
                )
            return rows, None

        if filename.endswith(".xlsx"):
            if load_workbook is None:
                return [], "Excel support is not installed. Run pip install openpyxl."
            workbook = load_workbook(
                io.BytesIO(file_storage.read()), read_only=True, data_only=True
            )
            worksheet = workbook.active
            first_row = next(worksheet.iter_rows(min_row=1, max_row=1), ())
            header_values = [str(cell.value or "").strip() for cell in first_row]
            header_map = {
                header.lower(): index for index, header in enumerate(header_values)
            }
            missing = [
                header
                for header in BULK_SUBJECT_HEADERS
                if header.lower() not in header_map
            ]
            if missing:
                workbook.close()
                return [], "Missing columns: " + ", ".join(missing)

            rows = []
            for row_num, cells in enumerate(
                worksheet.iter_rows(min_row=2, values_only=True), start=2
            ):
                if not any(value is not None and str(value).strip() for value in cells):
                    continue
                rows.append(
                    {
                        "sourceRow": row_num,
                        **{
                            header: (
                                cells[header_map[header.lower()]]
                                if header_map[header.lower()] < len(cells)
                                else None
                            )
                            for header in BULK_SUBJECT_HEADERS
                        },
                    }
                )
            workbook.close()
            return rows, None

        return [], "Only .xlsx and .csv files are supported"
    except Exception as exc:
        return [], f"Unable to read file: {str(exc)}"


def _validate_bulk_subject_rows(raw_rows, department_id, academic_year_id):
    table = get_table(Config.PORTAL_TABLE)
    department = get_item(table, f"DEPARTMENT#{department_id}")
    academic_year = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")
    if not department:
        return None, "Department not found", 404
    if not academic_year:
        return None, "Academic year not found", 404
    if department.get("status") != "active":
        return None, "Selected department is inactive", 400
    if academic_year.get("status") != "active":
        return None, "Selected academic year is inactive", 400

    semesters = [
        item
        for item in get_all_entity("SEMESTER")
        if str(item.get("academicYearId")) == academic_year_id
    ]
    semester_by_number = {}
    for semester in semesters:
        try:
            semester_by_number[int(semester.get("number"))] = semester
        except (TypeError, ValueError):
            continue

    existing_codes = {
        str(item.get("code", "")).strip().upper() for item in get_all_entity("SUBJECT")
    }
    seen_file_codes = set()
    result_rows = []
    valid = duplicate = invalid = 0

    for raw in raw_rows:
        row_num = raw.get("sourceRow")
        code = str(raw.get("Subject Code") or "").strip().upper()
        name = str(raw.get("Subject Name") or "").strip()
        semester_raw = raw.get("Semester")
        credits_raw = raw.get("Credits")
        subject_type = str(raw.get("Type") or "").strip().lower()
        errors = []

        try:
            semester_number = int(float(str(semester_raw).strip()))
        except (TypeError, ValueError):
            semester_number = None
            errors.append("Semester must be a number")

        semester = (
            semester_by_number.get(semester_number)
            if semester_number is not None
            else None
        )
        if semester_number is not None and not semester:
            errors.append(
                f"Semester {semester_number} is not configured for the selected academic year"
            )

        try:
            credits = int(float(str(credits_raw).strip()))
            if credits <= 0:
                raise ValueError()
        except (TypeError, ValueError):
            credits = None
            errors.append("Credits must be a positive number")

        if not code:
            errors.append("Subject Code is required")
        if not name:
            errors.append("Subject Name is required")
        if subject_type not in BULK_SUBJECT_TYPES:
            errors.append("Type must be theory or practical")

        status = "invalid"
        if not errors:
            if code in existing_codes or code in seen_file_codes:
                status = "duplicate"
                duplicate += 1
                errors.append("Subject code already exists")
            else:
                status = "valid"
                valid += 1
                seen_file_codes.add(code)
        else:
            invalid += 1

        result_rows.append(
            {
                "row": row_num,
                "code": code,
                "name": name,
                "semester": semester_number,
                "credits": credits,
                "type": subject_type,
                "status": status,
                "errors": errors,
                "semesterId": semester.get("semesterId") if semester else None,
            }
        )

    return (
        {
            "total": len(result_rows),
            "valid": valid,
            "duplicates": duplicate,
            "invalid": invalid,
            "rows": result_rows,
        },
        None,
        200,
    )


@superadmin_bp.get("/subjects/import/template")
@token_required(["super_admin"])
def download_subject_import_template():
    if Workbook is None:
        return {
            "success": False,
            "message": "Excel support is not installed. Run pip install openpyxl.",
        }, 500

    workbook = Workbook()
    worksheet = workbook.active
    worksheet.title = "Subjects"
    worksheet.append(BULK_SUBJECT_HEADERS)
    worksheet.append(["CS101", "Programming Fundamentals", 1, 3, "theory"])
    worksheet.append(["CS102", "Programming Laboratory", 1, 2, "practical"])
    worksheet.append(["CS201", "Data Structures", 2, 3, "theory"])

    instructions = workbook.create_sheet("Instructions")
    instructions.append(["Fill the Subjects sheet. Keep the exact header names."])
    instructions.append(
        [
            "Semester must be a semester number configured under the selected academic year."
        ]
    )
    instructions.append(["Allowed Type values: theory, practical."])

    output = io.BytesIO()
    workbook.save(output)
    output.seek(0)
    return send_file(
        output,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        as_attachment=True,
        download_name="Acadlyx_Subject_Import_Template.xlsx",
    )


@superadmin_bp.post("/subjects/import/preview")
@token_required(["super_admin"])
def preview_subject_import():
    file_storage = request.files.get("file")
    department_id = str(request.form.get("departmentId", "")).strip()
    academic_year_id = str(request.form.get("academicYearId", "")).strip()

    if not file_storage or not file_storage.filename:
        return {"success": False, "message": "Choose an Excel or CSV file"}, 400
    if not department_id or not academic_year_id:
        return {
            "success": False,
            "message": "Department and academic year are required",
        }, 400

    raw_rows, read_error = _bulk_read_subject_rows(file_storage)
    if read_error:
        return {"success": False, "message": read_error}, 400

    preview, error, status_code = _validate_bulk_subject_rows(
        raw_rows, department_id, academic_year_id
    )
    if error:
        return {"success": False, "message": error}, status_code
    return {"success": True, "data": preview}, 200


@superadmin_bp.post("/subjects/import")
@token_required(["super_admin"])
def import_subjects_bulk():
    file_storage = request.files.get("file")
    department_id = str(request.form.get("departmentId", "")).strip()
    academic_year_id = str(request.form.get("academicYearId", "")).strip()

    if not file_storage or not file_storage.filename:
        return {"success": False, "message": "Choose an Excel or CSV file"}, 400
    if not department_id or not academic_year_id:
        return {
            "success": False,
            "message": "Department and academic year are required",
        }, 400

    raw_rows, read_error = _bulk_read_subject_rows(file_storage)
    if read_error:
        return {"success": False, "message": read_error}, 400

    preview, error, status_code = _validate_bulk_subject_rows(
        raw_rows, department_id, academic_year_id
    )
    if error:
        return {"success": False, "message": error}, status_code

    table = get_table(Config.PORTAL_TABLE)
    imported = skipped = failed = 0
    timestamp = now_iso()
    user_id = request.user.get("user_id")

    for row in preview["rows"]:
        if row["status"] != "valid":
            skipped += 1
            continue
        try:
            subject_id = str(uuid.uuid4())
            item = {
                "PK": f"SUBJECT#{subject_id}",
                "SK": "PROFILE",
                "entityType": "SUBJECT",
                "subjectId": subject_id,
                "code": row["code"],
                "name": row["name"],
                "departmentId": department_id,
                "semesterId": row["semesterId"],
                "academicYearId": academic_year_id,
                "credits": row["credits"],
                "type": row["type"],
                "status": "active",
                "createdAt": timestamp,
                "updatedAt": timestamp,
                "createdBy": user_id,
            }
            table.put_item(Item=item)
            imported += 1
            log_activity("BULK_IMPORT_SUBJECT", "SUBJECT", subject_id)
        except Exception as error:
            print("BULK SUBJECT IMPORT ERROR:", error)
            failed += 1

    return {
        "success": True,
        "message": "Subject bulk import completed",
        "data": {"imported": imported, "skipped": skipped, "failed": failed},
    }, 200


@superadmin_bp.post("/subjects")
@token_required(["super_admin"])
def create_subject():
    data = request.get_json(silent=True) or {}
    code = str(data.get("code", "")).strip().upper()
    name = str(data.get("name", "")).strip()
    department_id = str(data.get("departmentId", "")).strip()
    semester_id = str(data.get("semesterId", "")).strip()
    academic_year_id = str(data.get("academicYearId", "")).strip()
    credits = data.get("credits")
    subject_type = str(data.get("type", "theory")).strip().lower()

    if not all([code, name, department_id, semester_id, academic_year_id]):
        return {
            "success": False,
            "message": "Subject code, name, department, semester and academic year are required",
        }, 400
    if subject_type not in BULK_SUBJECT_TYPES:
        return {
            "success": False,
            "message": "Type must be theory or practical",
        }, 400

    try:
        credits = int(float(str(credits)))
        if credits <= 0:
            raise ValueError()
    except (TypeError, ValueError):
        return {"success": False, "message": "Credits must be a positive number"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)
        if any(
            str(item.get("code", "")).strip().upper() == code
            for item in get_all_entity("SUBJECT")
        ):
            return {"success": False, "message": "Subject code already exists"}, 409

        department = get_item(table, f"DEPARTMENT#{department_id}")
        academic_year = get_item(table, f"ACADEMIC_YEAR#{academic_year_id}")
        semester = get_item(table, f"SEMESTER#{semester_id}")

        if not department:
            return {"success": False, "message": "Department not found"}, 404
        if not academic_year:
            return {"success": False, "message": "Academic year not found"}, 404
        if not semester or str(semester.get("academicYearId")) != academic_year_id:
            return {
                "success": False,
                "message": "Semester does not belong to the selected academic year",
            }, 400

        subject_id = str(uuid.uuid4())
        timestamp = now_iso()
        item = {
            "PK": f"SUBJECT#{subject_id}",
            "SK": "PROFILE",
            "entityType": "SUBJECT",
            "subjectId": subject_id,
            "code": code,
            "name": name,
            "departmentId": department_id,
            "semesterId": semester_id,
            "academicYearId": academic_year_id,
            "credits": credits,
            "type": subject_type,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }
        table.put_item(Item=item)
        log_activity("CREATE_SUBJECT", "SUBJECT", subject_id)
        return {
            "success": True,
            "message": "Subject created successfully",
            "subject": item,
        }, 201
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create subject",
            "error": str(error),
        }, 500


@superadmin_bp.get("/subjects")
@token_required(["admin", "super_admin"])
def get_subjects():
    try:
        subjects = []
        for original in get_all_entity("SUBJECT"):
            subject = dict(original)
            subject_type = str(subject.get("type", "theory")).strip().lower()
            subject["type"] = (
                subject_type if subject_type in BULK_SUBJECT_TYPES else "theory"
            )
            # Do not expose legacy subject-classification attributes.
            subject.pop("category", None)
            subject.pop("subjectCategory", None)
            subject.pop("subject_category", None)
            subject.pop("isElective", None)
            subjects.append(subject)

        return {"success": True, "data": subjects}, 200
    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load subjects",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/subjects/<subject_id>/status")
@token_required(["super_admin"])
def update_subject_status(subject_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"SUBJECT#{subject_id}"):
            return {"success": False, "message": "Subject not found"}, 404

        result = table.update_item(
            Key={"PK": f"SUBJECT#{subject_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_SUBJECT_STATUS", "SUBJECT", subject_id)

        return {
            "success": True,
            "message": "Subject status updated successfully",
            "subject": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update subject status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/subjects/<subject_id>")
@token_required(["super_admin"])
def delete_subject(subject_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"SUBJECT#{subject_id}"):
            return {"success": False, "message": "Subject not found"}, 404

        dependencies = []

        dependencies.extend(
            [
                x
                for x in get_all_entity("TEACHER_ASSIGNMENT")
                if x.get("subjectId") == subject_id
            ]
        )

        dependencies.extend(
            [x for x in get_all_entity("TIMETABLE") if x.get("subjectId") == subject_id]
        )

        if dependencies:
            return {
                "success": False,
                "message": (
                    "Subject cannot be deleted because "
                    "it is being used by other records."
                ),
                "dependencies": dependencies,
            }, 409

        delete_item(table, f"SUBJECT#{subject_id}")

        log_activity("DELETE_SUBJECT", "SUBJECT", subject_id)

        return {
            "success": True,
            "message": "Subject deleted successfully",
            "subjectId": subject_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete subject",
            "error": str(error),
        }, 500


# ============================================================
# CLASSROOMS
# ============================================================


@superadmin_bp.post("/classrooms")
@token_required(["super_admin"])
def create_classroom():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    code = str(data.get("code", "")).strip().upper()
    building = str(data.get("building", "")).strip()
    room_number = str(data.get("roomNumber", "")).strip()

    capacity = data.get("capacity")

    if not name:
        return {"success": False, "message": "Classroom name is required"}, 400

    if not code:
        return {"success": False, "message": "Classroom code is required"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        duplicate = [
            x for x in get_all_entity("CLASSROOM") if x.get("code") == code and code
        ]

        if duplicate:
            return {"success": False, "message": "Classroom code already exists"}, 409

        if capacity is not None:
            capacity = int(capacity)

            if capacity <= 0:
                return {
                    "success": False,
                    "message": "Capacity must be greater than zero",
                }, 400

        classroom_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"CLASSROOM#{classroom_id}",
            "SK": "PROFILE",
            "entityType": "CLASSROOM",
            "classroomId": classroom_id,
            "name": name,
            "code": code,
            "building": building,
            "roomNumber": room_number,
            "floor": data.get("floor"),
            "type": str(data.get("type", "classroom")).strip() or "classroom",
            "facilities": str(data.get("facilities", "")).strip(),
            "capacity": capacity,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("CREATE_CLASSROOM", "CLASSROOM", classroom_id)

        return {
            "success": True,
            "message": "Classroom created successfully",
            "classroom": item,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create classroom",
            "error": str(error),
        }, 500


@superadmin_bp.get("/classrooms")
@token_required(["super_admin"])
def get_classrooms():
    try:
        return {"success": True, "data": get_all_entity("CLASSROOM")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load classrooms",
            "error": str(error),
        }, 500


@superadmin_bp.put("/classrooms/<classroom_id>")
@token_required(["super_admin"])
def update_classroom(classroom_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        classroom = get_item(table, f"CLASSROOM#{classroom_id}")

        if not classroom:
            return {"success": False, "message": "Classroom not found"}, 404

        fields = [
            "name",
            "code",
            "building",
            "roomNumber",
            "floor",
            "type",
            "facilities",
            "capacity",
        ]

        update_parts = []
        values = {}
        names = {}

        for field in fields:
            if field not in data:
                continue

            value = data[field]

            if field == "capacity":
                value = int(value)

                if value <= 0:
                    return {
                        "success": False,
                        "message": "Capacity must be greater than zero",
                    }, 400
            elif field == "floor":
                value = None if value in ("", None) else int(value)
                if value is not None and value < 0:
                    return {
                        "success": False,
                        "message": "Floor cannot be negative",
                    }, 400
            else:
                value = str(value).strip()
                if field == "code":
                    value = value.upper()

            if field == "code" and value:
                value = value.upper()

                duplicate = [
                    x
                    for x in get_all_entity("CLASSROOM")
                    if x.get("code") == value and x.get("classroomId") != classroom_id
                ]

                if duplicate:
                    return {
                        "success": False,
                        "message": "Classroom code already exists",
                    }, 409

            update_parts.append(f"#{field} = :{field}")
            names[f"#{field}"] = field
            values[f":{field}"] = value

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"CLASSROOM#{classroom_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_CLASSROOM", "CLASSROOM", classroom_id)

        return {
            "success": True,
            "message": "Classroom updated successfully",
            "classroom": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update classroom",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/classrooms/<classroom_id>/status")
@token_required(["super_admin"])
def update_classroom_status(classroom_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"CLASSROOM#{classroom_id}"):
            return {"success": False, "message": "Classroom not found"}, 404

        result = table.update_item(
            Key={"PK": f"CLASSROOM#{classroom_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_CLASSROOM_STATUS", "CLASSROOM", classroom_id)

        return {
            "success": True,
            "message": "Classroom status updated successfully",
            "classroom": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update classroom status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/classrooms/<classroom_id>")
@token_required(["super_admin"])
def delete_classroom(classroom_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"CLASSROOM#{classroom_id}"):
            return {"success": False, "message": "Classroom not found"}, 404

        dependencies = [
            x
            for x in get_all_entity("TIMETABLE")
            if x.get("classroomId") == classroom_id
        ]

        if dependencies:
            return {
                "success": False,
                "message": (
                    "Classroom cannot be deleted because "
                    "it is used in the timetable."
                ),
            }, 409

        delete_item(table, f"CLASSROOM#{classroom_id}")

        log_activity("DELETE_CLASSROOM", "CLASSROOM", classroom_id)

        return {
            "success": True,
            "message": "Classroom deleted successfully",
            "classroomId": classroom_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete classroom",
            "error": str(error),
        }, 500


# ============================================================
# TEACHER ASSIGNMENTS
# ============================================================


@superadmin_bp.post("/teacher-assignments")
@token_required(["super_admin"])
def create_teacher_assignment():
    data = request.get_json(silent=True) or {}

    teacher_id = str(data.get("teacherId", "")).strip()
    subject_id = str(data.get("subjectId", "")).strip()
    course_id = str(data.get("courseId", "")).strip()
    section_id = str(data.get("sectionId", "")).strip()
    academic_year_id = str(data.get("academicYearId", "")).strip()
    semester_id = str(data.get("semesterId", "")).strip()

    if not all([teacher_id, subject_id, course_id, section_id]):
        return {
            "success": False,
            "message": "Teacher, subject, course and section are required",
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"TEACHER#{teacher_id}"):
            return {"success": False, "message": "Teacher not found"}, 404

        if not get_item(table, f"SUBJECT#{subject_id}"):
            return {"success": False, "message": "Subject not found"}, 404

        if not get_item(table, f"COURSE#{course_id}"):
            return {"success": False, "message": "Course not found"}, 404

        if not get_item(table, f"SECTION#{section_id}"):
            return {"success": False, "message": "Section not found"}, 404

        duplicate = [
            x
            for x in get_all_entity("TEACHER_ASSIGNMENT")
            if x.get("teacherId") == teacher_id
            and x.get("subjectId") == subject_id
            and x.get("sectionId") == section_id
            and x.get("academicYearId") == academic_year_id
            and x.get("semesterId") == semester_id
        ]

        if duplicate:
            return {
                "success": False,
                "message": "Teacher assignment already exists",
            }, 409

        assignment_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"ASSIGNMENT#{assignment_id}",
            "SK": "PROFILE",
            "entityType": "TEACHER_ASSIGNMENT",
            "assignmentId": assignment_id,
            "teacherId": teacher_id,
            "subjectId": subject_id,
            "courseId": course_id,
            "sectionId": section_id,
            "academicYearId": academic_year_id,
            "semesterId": semester_id,
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("CREATE_TEACHER_ASSIGNMENT", "TEACHER_ASSIGNMENT", assignment_id)

        return {
            "success": True,
            "message": "Teacher assignment created successfully",
            "assignment": item,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create teacher assignment",
            "error": str(error),
        }, 500


@superadmin_bp.get("/teacher-assignments")
@token_required(["super_admin"])
def get_teacher_assignments():
    try:
        return {"success": True, "data": get_all_entity("TEACHER_ASSIGNMENT")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load teacher assignments",
            "error": str(error),
        }, 500


@superadmin_bp.put("/teacher-assignments/<assignment_id>")
@token_required(["super_admin"])
def update_teacher_assignment(assignment_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        assignment = get_item(table, f"ASSIGNMENT#{assignment_id}")

        if not assignment:
            return {"success": False, "message": "Teacher assignment not found"}, 404

        fields = [
            "teacherId",
            "subjectId",
            "courseId",
            "sectionId",
            "academicYearId",
            "semesterId",
        ]

        update_parts = []
        values = {}

        for field in fields:
            if field in data:
                update_parts.append(f"{field} = :{field}")
                values[f":{field}"] = str(data[field]).strip()

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"ASSIGNMENT#{assignment_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_TEACHER_ASSIGNMENT", "TEACHER_ASSIGNMENT", assignment_id)

        return {
            "success": True,
            "message": "Teacher assignment updated successfully",
            "assignment": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update teacher assignment",
            "error": str(error),
        }, 500


@superadmin_bp.patch("/teacher-assignments/<assignment_id>/status")
@token_required(["super_admin"])
def update_teacher_assignment_status(assignment_id):
    data = request.get_json(silent=True) or {}
    status = validate_status(data)

    if not status:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        result = table.update_item(
            Key={"PK": f"ASSIGNMENT#{assignment_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now_iso()},
            ReturnValues="ALL_NEW",
        )

        log_activity(
            "UPDATE_TEACHER_ASSIGNMENT_STATUS", "TEACHER_ASSIGNMENT", assignment_id
        )

        return {
            "success": True,
            "message": "Teacher assignment status updated successfully",
            "assignment": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update assignment status",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/teacher-assignments/<assignment_id>")
@token_required(["super_admin"])
def delete_teacher_assignment(assignment_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"ASSIGNMENT#{assignment_id}"):
            return {"success": False, "message": "Teacher assignment not found"}, 404

        delete_item(table, f"ASSIGNMENT#{assignment_id}")

        log_activity("DELETE_TEACHER_ASSIGNMENT", "TEACHER_ASSIGNMENT", assignment_id)

        return {
            "success": True,
            "message": "Teacher assignment deleted successfully",
            "assignmentId": assignment_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete teacher assignment",
            "error": str(error),
        }, 500


# ============================================================
# TIMETABLE
# ============================================================


@superadmin_bp.post("/timetable")
@token_required(["super_admin"])
def create_timetable():
    data = request.get_json(silent=True) or {}

    required = [
        "day",
        "period",
        "startTime",
        "endTime",
        "teacherId",
        "subjectId",
        "courseId",
        "sectionId",
        "classroomId",
    ]

    missing = [field for field in required if data.get(field) in (None, "")]

    if missing:
        return {
            "success": False,
            "message": ("Missing required fields: " + ", ".join(missing)),
        }, 400

    try:
        table = get_table(Config.PORTAL_TABLE)

        timetable_id = str(uuid.uuid4())
        timestamp = now_iso()

        item = {
            "PK": f"TIMETABLE#{timetable_id}",
            "SK": "PROFILE",
            "entityType": "TIMETABLE",
            "timetableId": timetable_id,
            "day": str(data["day"]).strip(),
            "period": int(data["period"]),
            "startTime": str(data["startTime"]).strip(),
            "endTime": str(data["endTime"]).strip(),
            "teacherId": str(data["teacherId"]).strip(),
            "subjectId": str(data["subjectId"]).strip(),
            "courseId": str(data["courseId"]).strip(),
            "sectionId": str(data["sectionId"]).strip(),
            "classroomId": str(data["classroomId"]).strip(),
            "academicYearId": str(data.get("academicYearId", "")).strip(),
            "semesterId": str(data.get("semesterId", "")).strip(),
            "status": "active",
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("CREATE_TIMETABLE", "TIMETABLE", timetable_id)

        return {
            "success": True,
            "message": "Timetable created successfully",
            "timetable": item,
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create timetable",
            "error": str(error),
        }, 500


@superadmin_bp.get("/timetable")
@token_required(["super_admin"])
def get_timetable():
    try:
        return {"success": True, "data": get_all_entity("TIMETABLE")}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load timetable",
            "error": str(error),
        }, 500


@superadmin_bp.put("/timetable/<timetable_id>")
@token_required(["super_admin"])
def update_timetable(timetable_id):
    data = request.get_json(silent=True) or {}

    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"TIMETABLE#{timetable_id}"):
            return {"success": False, "message": "Timetable entry not found"}, 404

        allowed = [
            "day",
            "period",
            "startTime",
            "endTime",
            "teacherId",
            "subjectId",
            "courseId",
            "sectionId",
            "classroomId",
            "academicYearId",
            "semesterId",
        ]

        update_parts = []
        values = {}

        for field in allowed:
            if field not in data:
                continue

            value = data[field]

            if field == "period":
                value = int(value)
            else:
                value = str(value).strip()

            update_parts.append(f"{field} = :{field}")
            values[f":{field}"] = value

        if not update_parts:
            return {"success": False, "message": "No changes provided"}, 400

        update_parts.extend(["updatedAt = :updatedAt", "updatedBy = :updatedBy"])

        values[":updatedAt"] = now_iso()
        values[":updatedBy"] = request.user.get("user_id")

        result = table.update_item(
            Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )

        log_activity("UPDATE_TIMETABLE", "TIMETABLE", timetable_id)

        return {
            "success": True,
            "message": "Timetable updated successfully",
            "timetable": result.get("Attributes", {}),
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update timetable",
            "error": str(error),
        }, 500


@superadmin_bp.delete("/timetable/<timetable_id>")
@token_required(["super_admin"])
def delete_timetable(timetable_id):
    try:
        table = get_table(Config.PORTAL_TABLE)

        if not get_item(table, f"TIMETABLE#{timetable_id}"):
            return {"success": False, "message": "Timetable entry not found"}, 404

        delete_item(table, f"TIMETABLE#{timetable_id}")

        log_activity("DELETE_TIMETABLE", "TIMETABLE", timetable_id)

        return {
            "success": True,
            "message": "Timetable deleted successfully",
            "timetableId": timetable_id,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to delete timetable",
            "error": str(error),
        }, 500


# ============================================================
# ATTENDANCE RULES
# ============================================================


@superadmin_bp.get("/attendance-rules")
@token_required(["super_admin"])
def get_attendance_rules():
    try:
        table = get_table(Config.PORTAL_TABLE)

        item = get_item(table, "SYSTEM#SETTINGS", "ATTENDANCE_RULES")

        if not item:
            item = {
                "PK": "SYSTEM#SETTINGS",
                "SK": "ATTENDANCE_RULES",
                "entityType": "SYSTEM_SETTING",
                "minimumAttendancePercentage": 75,
                "allowCorrectionRequests": True,
                "qrAttendanceEnabled": True,
            }

        return {"success": True, "data": item}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load attendance rules",
            "error": str(error),
        }, 500


@superadmin_bp.put("/attendance-rules")
@token_required(["super_admin"])
def update_attendance_rules():
    data = request.get_json(silent=True) or {}

    try:
        minimum = float(data.get("minimumAttendancePercentage", 75))

        if minimum < 0 or minimum > 100:
            return {
                "success": False,
                "message": ("Attendance percentage must be " "between 0 and 100"),
            }, 400

        table = get_table(Config.PORTAL_TABLE)

        item = {
            "PK": "SYSTEM#SETTINGS",
            "SK": "ATTENDANCE_RULES",
            "entityType": "SYSTEM_SETTING",
            "minimumAttendancePercentage": minimum,
            "allowCorrectionRequests": bool(data.get("allowCorrectionRequests", True)),
            "qrAttendanceEnabled": bool(data.get("qrAttendanceEnabled", True)),
            "updatedAt": now_iso(),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("UPDATE_ATTENDANCE_RULES", "SYSTEM_SETTING", "ATTENDANCE_RULES")

        return {
            "success": True,
            "message": "Attendance rules updated successfully",
            "data": item,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update attendance rules",
            "error": str(error),
        }, 500


# ============================================================
# PERMISSIONS
# ============================================================

DEFAULT_PERMISSIONS = {
    "admin": {
        "manageStudents": True,
        "manageTeachers": True,
        "manageDepartments": True,
        "manageCourses": True,
        "manageSubjects": True,
        "manageSections": True,
        "manageClassrooms": True,
        "manageAssignments": True,
        "manageTimetable": True,
        "manageAttendance": True,
        "manageReports": True,
        "manageNotifications": True,
    },
    "teacher": {
        "manageAttendance": True,
        "viewStudents": True,
        "viewSubjects": True,
        "viewTimetable": True,
        "manageCorrectionRequests": True,
        "viewReports": True,
    },
    "student": {
        "scanQR": True,
        "viewAttendance": True,
        "viewTimetable": True,
        "submitCorrection": True,
        "viewNotifications": True,
    },
}


@superadmin_bp.get("/permissions")
@token_required(["super_admin"])
def get_permissions():
    try:
        table = get_table(Config.PORTAL_TABLE)

        item = get_item(table, "SYSTEM#SETTINGS", "PERMISSIONS")

        if not item:
            item = {
                "PK": "SYSTEM#SETTINGS",
                "SK": "PERMISSIONS",
                "entityType": "SYSTEM_SETTING",
                "permissions": DEFAULT_PERMISSIONS,
            }

        return {"success": True, "data": item}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load permissions",
            "error": str(error),
        }, 500


@superadmin_bp.put("/permissions")
@token_required(["super_admin"])
def update_permissions():
    data = request.get_json(silent=True) or {}

    try:
        permissions = data.get("permissions", data)

        table = get_table(Config.PORTAL_TABLE)

        item = {
            "PK": "SYSTEM#SETTINGS",
            "SK": "PERMISSIONS",
            "entityType": "SYSTEM_SETTING",
            "permissions": permissions,
            "updatedAt": now_iso(),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=item)

        log_activity("UPDATE_PERMISSIONS", "SYSTEM_SETTING", "PERMISSIONS")

        return {
            "success": True,
            "message": "Permissions updated successfully",
            "data": item,
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update permissions",
            "error": str(error),
        }, 500


# ============================================================
# ACTIVITY LOGS
# ============================================================


@superadmin_bp.get("/activity-logs")
@token_required(["super_admin"])
def get_activity_logs():
    try:
        table = get_table(Config.ACTIVITY_LOGS_TABLE)

        response = scan_all(table)

        logs = response.get("Items", [])

        logs.sort(key=lambda x: x.get("createdAt", ""), reverse=True)

        search = request.args.get("search", "").strip().lower()

        action = request.args.get("action", "").strip()

        role = request.args.get("role", "").strip()

        if search:
            logs = [
                log for log in logs if search in json.dumps(log, default=str).lower()
            ]

        if action:
            logs = [log for log in logs if log.get("action") == action]

        if role:
            logs = [log for log in logs if log.get("role") == role]

        return {"success": True, "data": logs}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load activity logs",
            "error": str(error),
        }, 500


# ============================================================
# REPORTS
# ============================================================


@superadmin_bp.get("/reports")
@token_required(["super_admin"])
def reports_summary():
    try:
        data = {
            "students": len(get_all_entity("STUDENT")),
            "teachers": len(get_all_entity("TEACHER")),
            "admins": len(find_entity("USER", "role", "admin")),
            "departments": len(get_all_entity("DEPARTMENT")),
            "courses": len(get_all_entity("COURSE")),
            "subjects": len(get_all_entity("SUBJECT")),
            "sections": len(get_all_entity("SECTION")),
            "classrooms": len(get_all_entity("CLASSROOM")),
            "assignments": len(get_all_entity("TEACHER_ASSIGNMENT")),
            "timetableEntries": len(get_all_entity("TIMETABLE")),
        }

        return {"success": True, "data": data}, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load reports",
            "error": str(error),
        }, 500


@superadmin_bp.get("/reports/generate")
@token_required(["super_admin"])
def generate_report():
    """
    Generates a CSV report.
    The frontend can download the returned blob.
    """

    try:
        report_type = request.args.get("type", "overview")

        output = io.StringIO()
        writer = csv.writer(output)

        if report_type == "students":
            rows = get_all_entity("STUDENT")

            writer.writerow(
                [
                    "Student ID",
                    "Admission Number",
                    "Name",
                    "Email",
                    "Phone",
                    "Department",
                    "Course",
                    "Section",
                    "Status",
                ]
            )

            for item in rows:
                writer.writerow(
                    [
                        item.get("studentId"),
                        item.get("admissionNumber"),
                        item.get("name"),
                        item.get("email"),
                        item.get("phone"),
                        item.get("departmentId"),
                        item.get("courseId"),
                        item.get("sectionId"),
                        item.get("status"),
                    ]
                )

        elif report_type == "teachers":
            rows = get_all_entity("TEACHER")

            writer.writerow(
                [
                    "Teacher ID",
                    "Employee ID",
                    "Name",
                    "Email",
                    "Phone",
                    "Department",
                    "Status",
                ]
            )

            for item in rows:
                writer.writerow(
                    [
                        item.get("teacherId"),
                        item.get("employeeId"),
                        item.get("name"),
                        item.get("email"),
                        item.get("phone"),
                        item.get("departmentId"),
                        item.get("status"),
                    ]
                )

        elif report_type == "subjects":
            rows = get_all_entity("SUBJECT")

            writer.writerow(
                [
                    "Subject ID",
                    "Code",
                    "Name",
                    "Course",
                    "Department",
                    "Semester",
                    "Status",
                ]
            )

            for item in rows:
                writer.writerow(
                    [
                        item.get("subjectId"),
                        item.get("code"),
                        item.get("name"),
                        item.get("courseId"),
                        item.get("departmentId"),
                        item.get("semesterId"),
                        item.get("status"),
                    ]
                )

        else:
            writer.writerow(["Metric", "Count"])

            writer.writerow(["Students", len(get_all_entity("STUDENT"))])

            writer.writerow(["Teachers", len(get_all_entity("TEACHER"))])

            writer.writerow(["Admins", len(find_entity("USER", "role", "admin"))])

            writer.writerow(["Departments", len(get_all_entity("DEPARTMENT"))])

            writer.writerow(["Courses", len(get_all_entity("COURSE"))])

            writer.writerow(["Subjects", len(get_all_entity("SUBJECT"))])

        log_activity("GENERATE_REPORT", "REPORT", report_type)

        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={
                "Content-Disposition": (
                    f"attachment; filename=" f"smart-attendance-{report_type}.csv"
                )
            },
        )

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to generate report",
            "error": str(error),
        }, 500


# ============================================================
# BACKUP & RESTORE
# ============================================================


@superadmin_bp.get("/backup")
@token_required(["super_admin"])
def backup_database():
    try:
        backup = {"createdAt": now_iso(), "tables": {}}

        table_names = [
            Config.PORTAL_TABLE,
            Config.ATTENDANCE_TABLE,
            Config.NOTIFICATIONS_TABLE,
            Config.ACTIVITY_LOGS_TABLE,
        ]

        for table_name in table_names:
            table = get_table(table_name)

            backup["tables"][table_name] = scan_all(table).get("Items", [])

        body = json.dumps(backup, indent=2, default=str)

        log_activity("CREATE_BACKUP", "DATABASE", "FULL")

        return Response(
            body,
            mimetype="application/json",
            headers={
                "Content-Disposition": (
                    "attachment; " "filename=smart-attendance-backup.json"
                )
            },
        )

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create backup",
            "error": str(error),
        }, 500


@superadmin_bp.post("/restore")
@token_required(["super_admin"])
def restore_database():
    try:
        if "file" not in request.files:
            return {"success": False, "message": "Backup file is required"}, 400

        uploaded_file = request.files["file"]

        if not uploaded_file.filename:
            return {"success": False, "message": "Invalid backup file"}, 400

        content = uploaded_file.read()

        backup = json.loads(content.decode("utf-8"))

        tables = backup.get("tables", {})

        restored_count = 0

        allowed_tables = {
            Config.PORTAL_TABLE,
            Config.ATTENDANCE_TABLE,
            Config.NOTIFICATIONS_TABLE,
            Config.ACTIVITY_LOGS_TABLE,
        }

        for table_name, items in tables.items():

            if table_name not in allowed_tables:
                continue

            table = get_table(table_name)

            for item in items:
                if not item.get("PK") or not item.get("SK"):
                    continue

                table.put_item(Item=item)
                restored_count += 1

        log_activity("RESTORE_DATABASE", "DATABASE", "FULL")

        return {
            "success": True,
            "message": "Database restored successfully",
            "restoredCount": restored_count,
        }, 200

    except json.JSONDecodeError:
        return {"success": False, "message": "Invalid backup JSON file"}, 400

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to restore database",
            "error": str(error),
        }, 500


# ============================================================
# CREDENTIAL MANAGEMENT
# ============================================================


@superadmin_bp.get("/credentials/users")
@token_required(["super_admin"])
def get_credential_users():

    try:

        table = get_table(Config.PORTAL_TABLE)

        # ----------------------------------------------------
        # FETCH ALL USER ACCOUNT RECORDS
        # ----------------------------------------------------

        response = scan_all(
            table,
            FilterExpression=("entityType = :entityType"),
            ExpressionAttributeValues={":entityType": "USER"},
        )

        users = response.get("Items", [])

        # ----------------------------------------------------
        # REMOVE SENSITIVE INFORMATION
        # ----------------------------------------------------

        safe_users = []

        for user in users:

            safe_users.append(
                {
                    "userId": user.get("userId"),
                    "name": user.get("name", ""),
                    "email": user.get("email", ""),
                    "role": user.get("role", ""),
                    "status": user.get("status", "inactive"),
                    "createdAt": user.get("createdAt"),
                    "updatedAt": user.get("updatedAt"),
                    "mustChangePassword": user.get("mustChangePassword", False),
                }
            )

        # ----------------------------------------------------
        # ACCOUNT STATISTICS
        # ----------------------------------------------------

        total_accounts = len(safe_users)

        active_accounts = sum(
            1 for user in safe_users if user.get("status") == "active"
        )

        inactive_accounts = sum(
            1 for user in safe_users if user.get("status") == "inactive"
        )

        # ----------------------------------------------------
        # RESPONSE
        # ----------------------------------------------------

        return {
            "success": True,
            "data": {
                "users": safe_users,
                "statistics": {
                    "totalAccounts": total_accounts,
                    "activeAccounts": active_accounts,
                    "inactiveAccounts": inactive_accounts,
                },
            },
        }, 200

    except Exception as error:

        print("CREDENTIAL MANAGEMENT ERROR:", error)

        return {
            "success": False,
            "message": ("Unable to load credential management data."),
        }, 500

        # ============================================================


# CREDENTIAL MANAGEMENT - ACCOUNT STATUS
# ============================================================


@superadmin_bp.patch("/credentials/users/<user_id>/status")
@token_required(["super_admin"])
def update_credential_user_status(user_id):

    try:

        data = request.get_json(silent=True) or {}

        new_status = data.get("status", "").strip().lower()

        # ----------------------------------------------------
        # VALIDATE STATUS
        # ----------------------------------------------------

        if new_status not in ["active", "inactive"]:

            return {
                "success": False,
                "message": ("Status must be active or inactive."),
            }, 400

        # ----------------------------------------------------
        # FIND USER
        # ----------------------------------------------------

        user = get_item(f"USER#{user_id}", "PROFILE")

        if not user:

            return {"success": False, "message": "User account not found."}, 404

        # ----------------------------------------------------
        # PREVENT SUPER ADMIN SELF-DEACTIVATION
        # ----------------------------------------------------

        current_user_id = request.user.get("user_id")

        if (
            user.get("role") == "super_admin"
            and user.get("userId") == current_user_id
            and new_status == "inactive"
        ):

            return {
                "success": False,
                "message": ("You cannot deactivate your own Super Admin account."),
            }, 400

        # ----------------------------------------------------
        # UPDATE DATABASE
        # ----------------------------------------------------

        table = get_table(Config.PORTAL_TABLE)

        now = now_iso()

        table.update_item(
            Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": new_status, ":updatedAt": now},
        )

        # ----------------------------------------------------
        # ACTIVITY LOG
        # ----------------------------------------------------

        log_activity(
            action=(f"Changed user account status to {new_status}"),
            resource_type="USER",
            resource_id=user_id,
        )

        # ----------------------------------------------------
        # RESPONSE
        # ----------------------------------------------------

        return {
            "success": True,
            "message": (f"Account successfully {new_status}."),
            "data": {"userId": user_id, "status": new_status, "updatedAt": now},
        }, 200

    except Exception as error:

        print("ACCOUNT STATUS UPDATE ERROR:", error)

        return {"success": False, "message": ("Unable to update account status.")}, 500
