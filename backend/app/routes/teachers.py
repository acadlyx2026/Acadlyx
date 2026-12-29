import os
import uuid
import secrets
import string
import smtplib
import traceback

from email.message import EmailMessage
from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.services.auth_service import get_user_by_email, create_user
from app.utils.auth import hash_password, token_required

teacher_bp = Blueprint("teacher", __name__, url_prefix="/superadmin/teachers")


# =========================================================
# TABLE
# =========================================================


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


# =========================================================
# COMMON HELPERS
# =========================================================


def get_current_user_id():
    auth_user = getattr(request, "user", {}) or {}
    return auth_user.get("user_id")


def get_teacher_by_id(table, teacher_id):
    response = table.get_item(Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"})

    return response.get("Item")


def get_user_by_id(table, user_id):
    response = table.get_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

    return response.get("Item")


def get_department_name(table, department_id):

    if not department_id:
        return ""

    response = table.get_item(
        Key={"PK": f"DEPARTMENT#{department_id}", "SK": "PROFILE"}
    )

    department = response.get("Item") or {}

    return (
        department.get("departmentName")
        or department.get("name")
        or department.get("department")
        or ""
    )


def serialize_teacher(teacher, user=None, department_name=""):

    teacher = teacher or {}
    user = user or {}

    return {
        "teacherId": teacher.get("teacherId", ""),
        "userId": teacher.get("userId", ""),
        "name": teacher.get("name") or user.get("name", ""),
        "email": teacher.get("email") or user.get("email", ""),
        "phone": teacher.get("phone", ""),
        "employeeId": (teacher.get("employeeId") or user.get("employeeId", "")),
        "departmentId": teacher.get("departmentId", ""),
        "departmentName": department_name,
        "designation": teacher.get("designation", ""),
        "status": teacher.get("status") or user.get("status", ""),
        "createdAt": teacher.get("createdAt", ""),
        "updatedAt": teacher.get("updatedAt", ""),
    }


# =========================================================
# EMPLOYEE ID GENERATOR
# =========================================================


def generate_employee_id():

    table = get_portal_table()

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": "TEACHER"},
        ProjectionExpression="employeeId",
    )

    teachers = response.get("Items", [])

    while response.get("LastEvaluatedKey"):

        response = table.scan(
            FilterExpression="entityType = :entityType",
            ExpressionAttributeValues={":entityType": "TEACHER"},
            ProjectionExpression="employeeId",
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )

        teachers.extend(response.get("Items", []))

    numbers = []

    for teacher in teachers:

        employee_id = str(teacher.get("employeeId", "")).strip()

        if employee_id.startswith("EMP"):

            try:
                numbers.append(int(employee_id[3:]))

            except ValueError:
                continue

    next_number = max(numbers, default=0) + 1

    return f"EMP{next_number:04d}"


# =========================================================
# TEMPORARY PASSWORD GENERATOR
# =========================================================


def generate_temporary_password(length=12):

    if length < 4:
        raise ValueError("Password length must be at least 4")

    uppercase = string.ascii_uppercase
    lowercase = string.ascii_lowercase
    digits = string.digits
    symbols = "!@#$%^&*"

    password_chars = [
        secrets.choice(uppercase),
        secrets.choice(lowercase),
        secrets.choice(digits),
        secrets.choice(symbols),
    ]

    all_characters = uppercase + lowercase + digits + symbols

    for _ in range(length - 4):
        password_chars.append(secrets.choice(all_characters))

    secrets.SystemRandom().shuffle(password_chars)

    return "".join(password_chars)


# =========================================================
# SEND TEACHER CREDENTIAL EMAIL
# =========================================================


def send_teacher_credentials_email(
    teacher_name, teacher_email, employee_id, temporary_password
):

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")

    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    smtp_username = os.getenv("SMTP_USERNAME")
    smtp_password = os.getenv("SMTP_PASSWORD")

    smtp_from_email = os.getenv("SMTP_FROM_EMAIL", smtp_username)

    if not smtp_username or not smtp_password:
        raise RuntimeError(
            "SMTP configuration missing. " "Configure SMTP_USERNAME and SMTP_PASSWORD."
        )

    message = EmailMessage()

    message["Subject"] = "Acadlyx - Teacher Account Created"

    message["From"] = smtp_from_email
    message["To"] = teacher_email

    message.set_content(f"""
Dear {teacher_name},

Your teacher account has been created successfully
in Acadlyx.

LOGIN DETAILS
=============

Employee ID: {employee_id}
Temporary Password: {temporary_password}

Please use these credentials to log in to Acadlyx.

For security, you will be required to change your
password after your first login.

Please do not share your login credentials with anyone.

Regards,
Acadlyx Administration
""")

    with smtplib.SMTP(smtp_host, smtp_port, timeout=30) as server:

        server.ehlo()
        server.starttls()
        server.ehlo()

        server.login(smtp_username, smtp_password)

        server.send_message(message)


# =========================================================
# CREATE TEACHER
# =========================================================


@teacher_bp.post("")
@token_required(["super_admin"])
def create_teacher():

    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = str(data.get("phone", "")).strip()

    department_id = str(data.get("departmentId", "")).strip()

    designation = str(data.get("designation", "Faculty")).strip() or "Faculty"

    # -----------------------------------------------------
    # VALIDATION
    # -----------------------------------------------------

    if not name:
        return {"success": False, "message": "Teacher name is required"}, 400

    if not email:
        return {"success": False, "message": "Email is required"}, 400

    if not department_id:
        return {"success": False, "message": "Department is required"}, 400

    table = get_portal_table()

    # -----------------------------------------------------
    # DUPLICATE EMAIL
    # -----------------------------------------------------

    existing_user = get_user_by_email(email)

    if existing_user:

        existing_role = existing_user.get("role", "unknown")

        return {
            "success": False,
            "message": (
                f"This email is already registered " f"to a {existing_role} account."
            ),
        }, 409

    # -----------------------------------------------------
    # DEPARTMENT VALIDATION
    # -----------------------------------------------------

    department = table.get_item(
        Key={"PK": f"DEPARTMENT#{department_id}", "SK": "PROFILE"}
    ).get("Item")

    if not department:
        return {"success": False, "message": "Department not found"}, 404

    if department.get("status") == "inactive":
        return {"success": False, "message": "Selected department is inactive"}, 400

    # -----------------------------------------------------
    # GENERATE IDS
    # -----------------------------------------------------

    employee_id = generate_employee_id()

    user_id = str(uuid.uuid4())
    teacher_id = str(uuid.uuid4())

    temporary_password = generate_temporary_password()

    now = datetime.now(timezone.utc).isoformat()

    current_user_id = get_current_user_id()

    # -----------------------------------------------------
    # CREATE USER ACCOUNT
    # -----------------------------------------------------

    user = {
        "PK": f"USER#{user_id}",
        "SK": "PROFILE",
        "entityType": "USER",
        "userId": user_id,
        "teacherId": teacher_id,
        "name": name,
        "email": email,
        "employeeId": employee_id,
        "passwordHash": hash_password(temporary_password),
        "role": "teacher",
        "status": "active",
        "mustChangePassword": True,
        "createdAt": now,
        "updatedAt": now,
    }

    # -----------------------------------------------------
    # CREATE TEACHER RECORD
    # -----------------------------------------------------

    teacher = {
        "PK": f"TEACHER#{teacher_id}",
        "SK": "PROFILE",
        "entityType": "TEACHER",
        "teacherId": teacher_id,
        "userId": user_id,
        "employeeId": employee_id,
        "name": name,
        "email": email,
        "phone": phone,
        "departmentId": department_id,
        "designation": designation,
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
        "createdBy": current_user_id,
        "updatedBy": current_user_id,
    }

    # -----------------------------------------------------
    # SAVE USER AND TEACHER
    # -----------------------------------------------------

    try:

        create_user(user)

        table.put_item(Item=teacher)

    except Exception as error:

        print("CREATE TEACHER DATABASE ERROR:", error)

        try:
            table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

        except Exception as cleanup_error:
            print("USER CLEANUP ERROR:", cleanup_error)

        return {"success": False, "message": "Unable to create teacher account"}, 500

    # -----------------------------------------------------
    # SEND LOGIN CREDENTIALS EMAIL
    # -----------------------------------------------------

    email_sent = False

    try:

        send_teacher_credentials_email(
            teacher_name=name,
            teacher_email=email,
            employee_id=employee_id,
            temporary_password=temporary_password,
        )

        email_sent = True

    except Exception as error:

        print("Teacher credentials email failed:", error)

    # -----------------------------------------------------
    # RESPONSE
    # -----------------------------------------------------

    return {
        "success": True,
        "message": (
            "Teacher created successfully and credentials emailed"
            if email_sent
            else (
                "Teacher created successfully, "
                "but credentials email could not be sent"
            )
        ),
        "teacher": serialize_teacher(
            teacher, user, get_department_name(table, department_id)
        ),
        "emailSent": email_sent,
    }, 201


# =========================================================
# GET ALL TEACHERS
# =========================================================


@teacher_bp.get("")
@token_required(["super_admin"])
def get_teachers():

    try:

        table = get_portal_table()

        response = table.scan(
            FilterExpression="entityType = :entityType",
            ExpressionAttributeValues={":entityType": "TEACHER"},
        )

        teachers = response.get("Items", [])

        while response.get("LastEvaluatedKey"):

            response = table.scan(
                FilterExpression="entityType = :entityType",
                ExpressionAttributeValues={":entityType": "TEACHER"},
                ExclusiveStartKey=response["LastEvaluatedKey"],
            )

            teachers.extend(response.get("Items", []))

        return {"success": True, "data": teachers}, 200

    except Exception as error:

        print("GET TEACHERS ERROR:", error)

        return {"success": False, "message": "Unable to fetch teachers"}, 500


# =========================================================
# GET LOGGED-IN TEACHER PROFILE
# =========================================================


@teacher_bp.get("/profile")
@token_required(["teacher"])
def get_my_teacher_profile():

    try:

        table = get_portal_table()

        user_id = get_current_user_id()

        if not user_id:
            return {
                "success": False,
                "message": "Authentication information not found",
            }, 401

        user = get_user_by_id(table, user_id)

        if not user:
            return {"success": False, "message": "User account not found"}, 404

        teacher_id = user.get("teacherId")

        if not teacher_id:
            return {"success": False, "message": "Teacher account is not linked"}, 404

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher profile not found"}, 404

        if teacher.get("userId") != user_id:
            return {
                "success": False,
                "message": "Unauthorized teacher profile access",
            }, 403

        department_name = get_department_name(table, teacher.get("departmentId"))

        profile = serialize_teacher(teacher, user, department_name)

        return {"success": True, "data": profile}, 200

    except Exception as error:

        print("GET MY TEACHER PROFILE ERROR:", error)

        return {"success": False, "message": "Unable to fetch teacher profile"}, 500


# =========================================================
# UPDATE LOGGED-IN TEACHER PROFILE
# =========================================================


@teacher_bp.put("/profile")
@token_required(["teacher"])
def update_my_teacher_profile():

    try:

        table = get_portal_table()

        user_id = get_current_user_id()

        if not user_id:
            return {"success": False, "message": "Authentication required"}, 401

        data = request.get_json(silent=True) or {}

        name = data.get("name")
        phone = data.get("phone")

        if name is None and phone is None:
            return {"success": False, "message": "No profile information provided"}, 400

        if name is not None:

            name = str(name).strip()

            if not name:
                return {"success": False, "message": "Name cannot be empty"}, 400

        if phone is not None:

            phone = str(phone).strip()

            if len(phone) > 20:
                return {"success": False, "message": "Phone number is too long"}, 400

        user = get_user_by_id(table, user_id)

        if not user:
            return {"success": False, "message": "User account not found"}, 404

        teacher_id = user.get("teacherId")

        if not teacher_id:
            return {"success": False, "message": "Teacher account is not linked"}, 404

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher profile not found"}, 404

        if teacher.get("userId") != user_id:
            return {"success": False, "message": "Unauthorized profile update"}, 403

        now = datetime.now(timezone.utc).isoformat()

        # -------------------------------------------------
        # UPDATE TEACHER RECORD
        # -------------------------------------------------

        update_parts = ["#updatedAt = :updatedAt"]

        expression_names = {"#updatedAt": "updatedAt"}

        expression_values = {":updatedAt": now}

        if name is not None:

            update_parts.append("#name = :name")

            expression_names["#name"] = "name"
            expression_values[":name"] = name

        if phone is not None:

            update_parts.append("#phone = :phone")

            expression_names["#phone"] = "phone"
            expression_values[":phone"] = phone

        response = table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=("SET " + ", ".join(update_parts)),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW",
        )

        # -------------------------------------------------
        # UPDATE LINKED USER RECORD
        # -------------------------------------------------

        user_update_parts = ["#updatedAt = :updatedAt"]

        user_names = {"#updatedAt": "updatedAt"}

        user_values = {":updatedAt": now}

        if name is not None:

            user_update_parts.append("#name = :name")

            user_names["#name"] = "name"
            user_values[":name"] = name

        if phone is not None:

            user_update_parts.append("#phone = :phone")

            user_names["#phone"] = "phone"
            user_values[":phone"] = phone

        table.update_item(
            Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
            UpdateExpression=("SET " + ", ".join(user_update_parts)),
            ExpressionAttributeNames=user_names,
            ExpressionAttributeValues=user_values,
        )

        updated_teacher = response.get("Attributes", {})

        department_name = get_department_name(
            table, updated_teacher.get("departmentId")
        )

        return {
            "success": True,
            "message": "Profile updated successfully",
            "data": serialize_teacher(updated_teacher, user, department_name),
        }, 200

    except Exception as error:

        print("UPDATE MY TEACHER PROFILE ERROR:", error)

        return {"success": False, "message": "Unable to update teacher profile"}, 500


# =========================================================
# GET SINGLE TEACHER
# =========================================================


@teacher_bp.get("/<teacher_id>")
@token_required(["super_admin"])
def get_teacher(teacher_id):

    try:

        table = get_portal_table()

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        user = (
            get_user_by_id(table, teacher.get("userId"))
            if teacher.get("userId")
            else {}
        )

        department_name = get_department_name(table, teacher.get("departmentId"))

        return {
            "success": True,
            "data": serialize_teacher(teacher, user, department_name),
        }, 200

    except Exception as error:

        print("GET SINGLE TEACHER ERROR:", error)

        return {"success": False, "message": "Unable to fetch teacher"}, 500


# =========================================================
# UPDATE TEACHER - SUPER ADMIN
# =========================================================


@teacher_bp.put("/<teacher_id>")
@token_required(["super_admin"])
def update_teacher(teacher_id):

    try:

        data = request.get_json(silent=True) or {}

        table = get_portal_table()

        existing = get_teacher_by_id(table, teacher_id)

        if not existing:
            return {"success": False, "message": "Teacher not found"}, 404

        allowed_fields = ["name", "phone", "departmentId", "designation"]

        update_parts = []
        expression_names = {}
        expression_values = {}

        # -------------------------------------------------
        # VALIDATE FIELDS
        # -------------------------------------------------

        for field in allowed_fields:

            if field not in data:
                continue

            value = str(data[field] if data[field] is not None else "").strip()

            if not value and field != "phone":
                return {"success": False, "message": f"{field} cannot be empty"}, 400

            name_placeholder = f"#{field}"
            value_placeholder = f":{field}"

            update_parts.append(f"{name_placeholder} = {value_placeholder}")

            expression_names[name_placeholder] = field
            expression_values[value_placeholder] = value

        if not update_parts:
            return {
                "success": False,
                "message": "No valid fields provided for update",
            }, 400

        # -------------------------------------------------
        # VALIDATE DEPARTMENT
        # -------------------------------------------------

        if "departmentId" in data:

            department_id = str(data["departmentId"]).strip()

            department = table.get_item(
                Key={"PK": f"DEPARTMENT#{department_id}", "SK": "PROFILE"}
            ).get("Item")

            if not department:
                return {"success": False, "message": "Department not found"}, 404

            if department.get("status") == "inactive":
                return {
                    "success": False,
                    "message": "Selected department is inactive",
                }, 400

        # -------------------------------------------------
        # UPDATE METADATA
        # -------------------------------------------------

        now = datetime.now(timezone.utc).isoformat()

        current_user_id = get_current_user_id()

        update_parts.extend(["#updatedAt = :updatedAt", "#updatedBy = :updatedBy"])

        expression_names.update({"#updatedAt": "updatedAt", "#updatedBy": "updatedBy"})

        expression_values.update({":updatedAt": now, ":updatedBy": current_user_id})

        # -------------------------------------------------
        # UPDATE TEACHER
        # -------------------------------------------------

        response = table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=("SET " + ", ".join(update_parts)),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW",
        )

        updated_teacher = response.get("Attributes", {})

        # -------------------------------------------------
        # SYNCHRONIZE USER RECORD
        # -------------------------------------------------

        user_id = existing.get("userId")

        if user_id:

            user_update_parts = ["#updatedAt = :updatedAt"]

            user_names = {"#updatedAt": "updatedAt"}

            user_values = {":updatedAt": now}

            if "name" in data:

                user_update_parts.append("#name = :name")

                user_names["#name"] = "name"

                user_values[":name"] = str(data["name"]).strip()

            if "phone" in data:

                user_update_parts.append("#phone = :phone")

                user_names["#phone"] = "phone"

                user_values[":phone"] = str(data["phone"] or "").strip()

            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression=("SET " + ", ".join(user_update_parts)),
                ExpressionAttributeNames=user_names,
                ExpressionAttributeValues=user_values,
            )

        department_name = get_department_name(
            table, updated_teacher.get("departmentId")
        )

        return {
            "success": True,
            "message": "Teacher updated successfully",
            "data": serialize_teacher(updated_teacher, {}, department_name),
        }, 200

    except Exception as error:

        print("UPDATE TEACHER ERROR:", error)

        return {"success": False, "message": "Unable to update teacher"}, 500


# =========================================================
# UPDATE TEACHER STATUS
# =========================================================


@teacher_bp.put("/<teacher_id>/status")
@token_required(["super_admin"])
def update_teacher_status(teacher_id):

    try:

        data = request.get_json(silent=True) or {}

        status = str(data.get("status", "")).strip().lower()

        if status not in ["active", "inactive"]:
            return {
                "success": False,
                "message": "Status must be active or inactive",
            }, 400

        table = get_portal_table()

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        now = datetime.now(timezone.utc).isoformat()

        current_user_id = get_current_user_id()

        # -------------------------------------------------
        # UPDATE TEACHER
        # -------------------------------------------------

        response = table.update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "#updatedAt = :updatedAt, "
                "#updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={
                "#status": "status",
                "#updatedAt": "updatedAt",
                "#updatedBy": "updatedBy",
            },
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": now,
                ":updatedBy": current_user_id,
            },
            ReturnValues="ALL_NEW",
        )

        # -------------------------------------------------
        # UPDATE LINKED USER
        # -------------------------------------------------

        user_id = teacher.get("userId")

        if user_id:

            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression=("SET #status = :status, " "#updatedAt = :updatedAt"),
                ExpressionAttributeNames={
                    "#status": "status",
                    "#updatedAt": "updatedAt",
                },
                ExpressionAttributeValues={":status": status, ":updatedAt": now},
            )

        return {
            "success": True,
            "message": f"Teacher {status} successfully",
            "data": response.get("Attributes"),
        }, 200

    except Exception as error:

        print("UPDATE TEACHER STATUS ERROR:", error)

        return {"success": False, "message": "Unable to update teacher status"}, 500


# =========================================================
# DELETE TEACHER
# =========================================================


@teacher_bp.delete("/<teacher_id>")
@token_required(["super_admin"])
def delete_teacher(teacher_id):

    try:

        table = get_portal_table()

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher not found"}, 404

        user_id = teacher.get("userId")

        # Delete teacher profile
        table.delete_item(Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"})

        # Delete linked user account
        if user_id:

            table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

        return {"success": True, "message": "Teacher deleted successfully"}, 200

    except Exception as error:

        print("DELETE TEACHER ERROR:", error)

        return {"success": False, "message": "Unable to delete teacher"}, 500


# =========================================================
# GET LOGGED-IN TEACHER TIMETABLE
# =========================================================


@teacher_bp.get("/timetable")
@token_required(["teacher"])
def get_my_teacher_timetable():

    try:

        table = get_portal_table()

        user_id = get_current_user_id()

        if not user_id:
            return {
                "success": False,
                "message": "Authentication information missing",
            }, 401

        # -------------------------------------------------
        # GET AUTHENTICATED USER
        # -------------------------------------------------

        user = get_user_by_id(table, user_id)

        if not user:
            return {"success": False, "message": "User account not found"}, 404

        # -------------------------------------------------
        # GET LINKED TEACHER ID
        # -------------------------------------------------

        teacher_id = user.get("teacherId")

        if not teacher_id:
            return {"success": False, "message": "Teacher account is not linked"}, 404

        # -------------------------------------------------
        # GET TEACHER PROFILE
        # -------------------------------------------------

        teacher = get_teacher_by_id(table, teacher_id)

        if not teacher:
            return {"success": False, "message": "Teacher profile not found"}, 404

        if str(teacher.get("userId")) != str(user_id):
            return {"success": False, "message": "Unauthorized teacher access"}, 403

        # -------------------------------------------------
        # FETCH TIMETABLE RECORDS
        # -------------------------------------------------

        items = []

        params = {
            "FilterExpression": "#entity = :entity",
            "ExpressionAttributeNames": {"#entity": "entityType"},
            "ExpressionAttributeValues": {":entity": "TIMETABLE"},
        }

        while True:

            response = table.scan(**params)

            items.extend(response.get("Items", []))

            last_key = response.get("LastEvaluatedKey")

            if not last_key:
                break

            params["ExclusiveStartKey"] = last_key

        # -------------------------------------------------
        # HELPER: FETCH RELATED ENTITY NAME
        # -------------------------------------------------

        def get_name(entity_type, entity_id, *fields):

            if not entity_id:
                return ""

            entity_response = table.get_item(
                Key={"PK": f"{entity_type}#{entity_id}", "SK": "PROFILE"}
            )

            entity = entity_response.get("Item", {})

            for field in fields:

                if entity.get(field):
                    return entity[field]

            return ""

        # -------------------------------------------------
        # FILTER TEACHER TIMETABLE
        # -------------------------------------------------

        result = []

        for item in items:

            # Match authenticated teacher
            if str(item.get("teacherId")) != str(teacher_id):
                continue

            # Only active timetable records
            if item.get("status") != "active":
                continue

            # Only published timetable records
            if item.get("publicationStatus") != "published":
                continue

            subject_id = item.get("subjectId")
            course_id = item.get("courseId")
            section_id = item.get("sectionId")
            classroom_id = item.get("classroomId")
            semester_id = item.get("semesterId")
            academic_year_id = item.get("academicYearId")

            # -------------------------------------------------
            # COURSE
            # -------------------------------------------------

            course = {}

            if course_id:

                course_response = table.get_item(
                    Key={"PK": f"COURSE#{course_id}", "SK": "PROFILE"}
                )

                course = course_response.get("Item", {})

            # -------------------------------------------------
            # BUILD TIMETABLE RESPONSE
            # -------------------------------------------------

            result.append(
                {
                    "id": item.get("timetableId"),
                    "timetableId": item.get("timetableId"),
                    "day": str(item.get("day", "")).capitalize(),
                    "period": item.get("period"),
                    "startTime": item.get("startTime"),
                    "endTime": item.get("endTime"),
                    "teacherId": teacher_id,
                    "subjectId": subject_id,
                    "subjectName": (
                        get_name("SUBJECT", subject_id, "name", "subjectName")
                        or "Unnamed Subject"
                    ),
                    "subjectCode": get_name(
                        "SUBJECT", subject_id, "code", "subjectCode"
                    ),
                    "courseId": course_id,
                    "courseName": (
                        course.get("name") or course.get("courseName") or ""
                    ),
                    "sectionId": section_id,
                    "sectionName": get_name(
                        "SECTION", section_id, "name", "sectionName"
                    ),
                    "classroomId": classroom_id,
                    "classroomName": get_name(
                        "CLASSROOM", classroom_id, "name", "classroomName", "roomNumber"
                    ),
                    "academicYearId": academic_year_id,
                    "academicYearName": get_name(
                        "ACADEMIC_YEAR",
                        academic_year_id,
                        "name",
                        "academicYear",
                        "yearName",
                    ),
                    "semesterId": semester_id,
                    "semesterName": get_name(
                        "SEMESTER", semester_id, "name", "semesterName"
                    ),
                    "sessionType": item.get("sessionType", "theory"),
                    "status": item.get("status"),
                }
            )

        # -------------------------------------------------
        # SORT TIMETABLE
        # -------------------------------------------------

        day_order = {
            "Monday": 1,
            "Tuesday": 2,
            "Wednesday": 3,
            "Thursday": 4,
            "Friday": 5,
            "Saturday": 6,
            "Sunday": 7,
        }

        result.sort(
            key=lambda x: (
                day_order.get(x.get("day"), 8),
                x.get("startTime") or "",
                int(x.get("period") or 0),
            )
        )

        # -------------------------------------------------
        # RESPONSE
        # -------------------------------------------------

        return {
            "success": True,
            "count": len(result),
            "teacher": {"teacherId": teacher_id, "name": teacher.get("name", "")},
            "data": result,
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to fetch teacher timetable",
            "error": str(error),
        }, 500
