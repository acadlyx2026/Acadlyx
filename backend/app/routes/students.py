import os
import secrets
import string
import smtplib
import uuid

from datetime import datetime, timezone
from email.message import EmailMessage

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.services.auth_service import get_user_by_email, create_user
from app.utils.auth import hash_password, token_required

student_bp = Blueprint("student", __name__, url_prefix="/superadmin/students")


# ============================================================
# COMMON HELPERS
# ============================================================


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def get_item(table, entity_type, item_id):
    response = table.get_item(Key={"PK": f"{entity_type}#{item_id}", "SK": "PROFILE"})

    return response.get("Item")


def get_current_user_id():
    if not getattr(request, "user", None):
        return None

    return request.user.get("user_id")


def get_string(data, field):
    """
    Safely extract a string value from request data.
    """

    value = data.get(field, "")

    if value is None:
        return ""

    return str(value).strip()


def validate_student_context(
    table, department_id, section_id, academic_year_id, semester_id
):
    """
    Validate a student's academic context.

    Common sections:
    - No department relationship.
    - No semester relationship.
    - Shared across all departments and Semesters 1 to 8.

    Academic year relationship is retained.
    """

    department = get_item(table, "DEPARTMENT", department_id)

    if not department:
        return False, "Department not found", 404

    section = get_item(table, "SECTION", section_id)

    if not section:
        return False, "Section not found", 404

    academic_year = get_item(table, "ACADEMIC_YEAR", academic_year_id)

    if not academic_year:
        return False, "Academic year not found", 404

    semester = get_item(table, "SEMESTER", semester_id)

    if not semester:
        return False, "Semester not found", 404

    # --------------------------------------------------------
    # SECTION VALIDATION
    # --------------------------------------------------------

    if str(section.get("status", "active")).lower() != "active":
        return False, "Selected section is inactive", 400

    # Common section must belong to the selected academic year.
    if str(section.get("academicYearId", "")) != str(academic_year_id):
        return (
            False,
            "Selected section does not belong to the selected academic year",
            400,
        )

    # --------------------------------------------------------
    # SEMESTER VALIDATION
    # --------------------------------------------------------

    if str(semester.get("academicYearId", "")) != str(academic_year_id):
        return (False, "Semester does not belong to the selected academic year", 400)

    return True, "Student academic context is valid", 200


# ============================================================
# AUTOMATIC CREDENTIAL / NUMBER GENERATION
# ============================================================


def generate_temporary_password(length=10):
    """
    Generate a random temporary password for a new student.
    """

    characters = string.ascii_letters + string.digits + "@#$%!"

    return "".join(secrets.choice(characters) for _ in range(length))


def get_roll_number_rule(department_id):
    """
    Get the active roll-number rule configured
    by Super Admin for the selected department.
    """

    table = get_portal_table()

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType "
            "AND departmentId = :departmentId "
            "AND #status = :status"
        ),
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":entityType": "ROLL_NUMBER_RULE",
            ":departmentId": department_id,
            ":status": "active",
        },
    )

    items = response.get("Items", [])

    while "LastEvaluatedKey" in response:
        response = table.scan(
            FilterExpression=(
                "entityType = :entityType "
                "AND departmentId = :departmentId "
                "AND #status = :status"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":entityType": "ROLL_NUMBER_RULE",
                ":departmentId": department_id,
                ":status": "active",
            },
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )

        items.extend(response.get("Items", []))

    if not items:
        return None

    return items[0]


def generate_roll_number(department_id):
    """
    Generate the next roll number according to the
    Super Admin configured department rule.
    """

    table = get_portal_table()

    rule = get_roll_number_rule(department_id)

    if not rule:
        raise ValueError(
            "No active roll number format is configured " "for this department"
        )

    prefix = str(rule.get("prefix", "")).strip()

    sequence_length = int(rule.get("sequenceLength", 3))

    next_sequence = int(rule.get("nextSequence", rule.get("startingNumber", 1)))

    if not prefix:
        raise ValueError("Roll number prefix is not configured for this department")

    if sequence_length <= 0:
        raise ValueError("Roll number sequence length must be greater than zero")

    if next_sequence <= 0:
        raise ValueError("Roll number sequence is invalid")

    roll_number = prefix + str(next_sequence).zfill(sequence_length)

    # --------------------------------------------------------
    # PREVENT DUPLICATE ROLL NUMBER
    # --------------------------------------------------------

    response = table.scan(
        FilterExpression=("entityType = :entityType " "AND rollNumber = :rollNumber"),
        ExpressionAttributeValues={
            ":entityType": "STUDENT",
            ":rollNumber": roll_number,
        },
    )

    items = response.get("Items", [])

    while "LastEvaluatedKey" in response:
        response = table.scan(
            FilterExpression=(
                "entityType = :entityType " "AND rollNumber = :rollNumber"
            ),
            ExpressionAttributeValues={
                ":entityType": "STUDENT",
                ":rollNumber": roll_number,
            },
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )

        items.extend(response.get("Items", []))

    if items:
        raise ValueError(
            f"Roll number {roll_number} already exists. "
            "Please check the roll number sequence."
        )

    # --------------------------------------------------------
    # MOVE SEQUENCE TO NEXT NUMBER
    # --------------------------------------------------------

    table.update_item(
        Key={"PK": rule["PK"], "SK": rule["SK"]},
        UpdateExpression=(
            "SET #nextSequence = :nextSequence, " "#updatedAt = :updatedAt"
        ),
        ExpressionAttributeNames={
            "#nextSequence": "nextSequence",
            "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues={
            ":nextSequence": next_sequence + 1,
            ":updatedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    return roll_number


def generate_admission_number():
    """
    Automatically generate admission number.

    Example:
        ADM20260001
        ADM20260002
        ADM20260003
    """

    table = get_portal_table()

    current_year = datetime.now(timezone.utc).year

    prefix = f"ADM{current_year}"

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType " "AND begins_with(admissionNumber, :prefix)"
        ),
        ExpressionAttributeValues={":entityType": "STUDENT", ":prefix": prefix},
    )

    students = response.get("Items", [])

    while "LastEvaluatedKey" in response:
        response = table.scan(
            FilterExpression=(
                "entityType = :entityType " "AND begins_with(admissionNumber, :prefix)"
            ),
            ExpressionAttributeValues={":entityType": "STUDENT", ":prefix": prefix},
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )

        students.extend(response.get("Items", []))

    numbers = []

    for item in students:
        admission_number = str(item.get("admissionNumber", ""))

        if not admission_number.startswith(prefix):
            continue

        suffix = admission_number[len(prefix) :]

        if suffix.isdigit():
            numbers.append(int(suffix))

    next_number = max(numbers, default=0) + 1

    return f"{prefix}{next_number:04d}"


# ============================================================
# EMAIL
# ============================================================


def send_student_credentials_email(
    recipient_email, student_name, admission_number, roll_number, temporary_password
):
    """
    Send student login credentials through SMTP.
    """

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")

    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    smtp_username = os.getenv("SMTP_USERNAME")

    smtp_password = os.getenv("SMTP_PASSWORD")

    smtp_from_email = os.getenv("SMTP_FROM_EMAIL", smtp_username)

    if not smtp_username:
        raise RuntimeError("SMTP_USERNAME is not configured")

    if not smtp_password:
        raise RuntimeError("SMTP_PASSWORD is not configured")

    message = EmailMessage()

    message["Subject"] = "Acadlyx - Student Account Credentials"

    message["From"] = smtp_from_email

    message["To"] = recipient_email

    message.set_content(f"""Hello {student_name},

Your student account has been created in Acadlyx.

Login Details
----------------------------

Admission Number: {admission_number}
Roll Number: {roll_number}
Temporary Password: {temporary_password}

Please log in using these credentials.

For security, change your password after your
first successful login.

Regards,
Acadlyx
""")

    with smtplib.SMTP(smtp_host, smtp_port) as server:
        server.starttls()

        server.login(smtp_username, smtp_password)

        server.send_message(message)


# ============================================================
# CREATE STUDENT
# ============================================================


@student_bp.post("")
@token_required(["super_admin"])
def create_student():

    data = request.get_json(silent=True) or {}

    # --------------------------------------------------------
    # BASIC INFORMATION
    # --------------------------------------------------------

    name = get_string(data, "name")

    email = get_string(data, "email").lower()

    phone = get_string(data, "phone")

    # --------------------------------------------------------
    # PERSONAL INFORMATION
    # --------------------------------------------------------

    date_of_birth = get_string(data, "dateOfBirth")

    gender = get_string(data, "gender")

    blood_group = get_string(data, "bloodGroup")

    # --------------------------------------------------------
    # ADDRESS INFORMATION
    # --------------------------------------------------------

    address_line1 = get_string(data, "addressLine1")

    address_line2 = get_string(data, "addressLine2")

    city = get_string(data, "city")

    state = get_string(data, "state")

    pin_code = get_string(data, "pinCode")

    country = get_string(data, "country")

    # --------------------------------------------------------
    # GUARDIAN INFORMATION
    # --------------------------------------------------------

    guardian_name = get_string(data, "guardianName")

    guardian_relationship = get_string(data, "guardianRelationship")

    guardian_phone = get_string(data, "guardianPhone")

    guardian_email = get_string(data, "guardianEmail").lower()

    # --------------------------------------------------------
    # EMERGENCY INFORMATION
    # --------------------------------------------------------

    emergency_contact = get_string(data, "emergencyContact")

    # --------------------------------------------------------
    # ADDITIONAL INFORMATION
    # --------------------------------------------------------

    admission_date = get_string(data, "admissionDate")

    student_category = get_string(data, "studentCategory")

    nationality = get_string(data, "nationality")

    allergies = get_string(data, "allergies")

    medical_information = get_string(data, "medicalInformation")

    # --------------------------------------------------------
    # ACADEMIC INFORMATION
    # --------------------------------------------------------

    department_id = get_string(data, "departmentId")

    section_id = get_string(data, "sectionId")

    academic_year_id = get_string(data, "academicYearId")

    semester_id = get_string(data, "semesterId")

    # --------------------------------------------------------
    # REQUIRED FIELDS
    # --------------------------------------------------------

    if not all([name, email, department_id, section_id, academic_year_id, semester_id]):
        return {
            "success": False,
            "message": (
                "Name, email, departmentId, sectionId, "
                "academicYearId and semesterId are required"
            ),
        }, 400

    table = get_portal_table()

    # --------------------------------------------------------
    # EMAIL UNIQUENESS
    # --------------------------------------------------------

    existing_user = get_user_by_email(email)

    if existing_user:
        return {
            "success": False,
            "message": "A user with this email already exists",
        }, 409

    # --------------------------------------------------------
    # VALIDATE STUDENT ACADEMIC CONTEXT
    # --------------------------------------------------------

    is_valid, message, status_code = validate_student_context(
        table=table,
        department_id=department_id,
        section_id=section_id,
        academic_year_id=academic_year_id,
        semester_id=semester_id,
    )

    if not is_valid:
        return {"success": False, "message": message}, status_code

    # --------------------------------------------------------
    # GENERATE ROLL NUMBER
    # --------------------------------------------------------

    try:
        roll_number = generate_roll_number(department_id)

    except ValueError as exc:
        return {"success": False, "message": str(exc)}, 400

    # --------------------------------------------------------
    # GENERATE ADMISSION NUMBER
    # --------------------------------------------------------

    admission_number = generate_admission_number()

    # --------------------------------------------------------
    # GENERATE TEMPORARY PASSWORD
    # --------------------------------------------------------

    temporary_password = generate_temporary_password()

    # --------------------------------------------------------
    # IDS
    # --------------------------------------------------------

    user_id = str(uuid.uuid4())

    student_id = str(uuid.uuid4())

    now = datetime.now(timezone.utc).isoformat()

    current_user_id = get_current_user_id()

    # --------------------------------------------------------
    # USER RECORD
    # --------------------------------------------------------

    user = {
        "PK": f"USER#{user_id}",
        "SK": "PROFILE",
        "entityType": "USER",
        "userId": user_id,
        "name": name,
        "email": email,
        "passwordHash": hash_password(temporary_password),
        "role": "student",
        "status": "active",
        "mustChangePassword": True,
        "createdAt": now,
        "updatedAt": now,
    }

    # --------------------------------------------------------
    # STUDENT RECORD
    # --------------------------------------------------------

    student = {
        "PK": f"STUDENT#{student_id}",
        "SK": "PROFILE",
        "entityType": "STUDENT",
        "studentId": student_id,
        "userId": user_id,
        # ----------------------------------------------------
        # BASIC INFORMATION
        # ----------------------------------------------------
        "admissionNumber": admission_number,
        "rollNumber": roll_number,
        "name": name,
        "email": email,
        "phone": phone,
        # ----------------------------------------------------
        # PERSONAL INFORMATION
        # ----------------------------------------------------
        "dateOfBirth": date_of_birth,
        "gender": gender,
        "bloodGroup": blood_group,
        # ----------------------------------------------------
        # ADDRESS INFORMATION
        # ----------------------------------------------------
        "addressLine1": address_line1,
        "addressLine2": address_line2,
        "city": city,
        "state": state,
        "pinCode": pin_code,
        "country": country,
        # ----------------------------------------------------
        # GUARDIAN INFORMATION
        # ----------------------------------------------------
        "guardianName": guardian_name,
        "guardianRelationship": guardian_relationship,
        "guardianPhone": guardian_phone,
        "guardianEmail": guardian_email,
        # ----------------------------------------------------
        # EMERGENCY INFORMATION
        # ----------------------------------------------------
        "emergencyContact": emergency_contact,
        # ----------------------------------------------------
        # ADDITIONAL INFORMATION
        # ----------------------------------------------------
        "admissionDate": admission_date,
        "studentCategory": student_category,
        "nationality": nationality,
        "allergies": allergies,
        "medicalInformation": medical_information,
        # ----------------------------------------------------
        # ACADEMIC INFORMATION
        # ----------------------------------------------------
        "departmentId": department_id,
        "sectionId": section_id,
        "academicYearId": academic_year_id,
        "semesterId": semester_id,
        # ----------------------------------------------------
        # STATUS AND METADATA
        # ----------------------------------------------------
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
        "createdBy": current_user_id,
        "updatedBy": current_user_id,
    }

    # --------------------------------------------------------
    # SAVE USER
    # --------------------------------------------------------

    create_user(user)

    # --------------------------------------------------------
    # SAVE STUDENT
    # --------------------------------------------------------

    try:
        table.put_item(Item=student)

    except Exception:
        # Avoid leaving a user account without its student record.
        try:
            table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})
        except Exception:
            pass

        raise

    # --------------------------------------------------------
    # SEND CREDENTIALS EMAIL
    # --------------------------------------------------------

    try:
        send_student_credentials_email(
            recipient_email=email,
            student_name=name,
            admission_number=admission_number,
            roll_number=roll_number,
            temporary_password=temporary_password,
        )

    except Exception as exc:
        print("Student account created, " "but credentials email failed:", str(exc))

        return {
            "success": True,
            "message": (
                "Student created successfully, "
                "but the credentials email "
                "could not be sent."
            ),
            "emailSent": False,
            "data": {
                "studentId": student_id,
                "admissionNumber": admission_number,
                "rollNumber": roll_number,
            },
        }, 201

    return {
        "success": True,
        "message": (
            "Student created successfully and "
            "credentials were sent to the "
            "registered email."
        ),
        "emailSent": True,
        "data": {
            "studentId": student_id,
            "admissionNumber": admission_number,
            "rollNumber": roll_number,
        },
    }, 201


# ============================================================
# GET ALL STUDENTS
# ============================================================


@student_bp.get("")
@token_required(["super_admin"])
def get_students():

    table = get_portal_table()

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": "STUDENT"},
    )

    students = response.get("Items", [])

    # Handle DynamoDB pagination.
    while "LastEvaluatedKey" in response:
        response = table.scan(
            FilterExpression="entityType = :entityType",
            ExpressionAttributeValues={":entityType": "STUDENT"},
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )

        students.extend(response.get("Items", []))

    return {"success": True, "data": students}, 200


# ============================================================
# GET SINGLE STUDENT
# ============================================================


@student_bp.get("/<student_id>")
@token_required(["super_admin"])
def get_student(student_id):

    table = get_portal_table()

    student = get_item(table, "STUDENT", student_id)

    if not student:
        return {"success": False, "message": "Student not found"}, 404

    return {"success": True, "data": student}, 200


# ============================================================
# UPDATE STUDENT
# ============================================================


@student_bp.put("/<student_id>")
@token_required(["super_admin"])
def update_student(student_id):

    data = request.get_json(silent=True) or {}

    table = get_portal_table()

    existing = get_item(table, "STUDENT", student_id)

    if not existing:
        return {"success": False, "message": "Student not found"}, 404

    # --------------------------------------------------------
    # ALLOWED EDITABLE FIELDS
    # --------------------------------------------------------

    # Roll number, admission number and email are not editable.
    allowed_fields = [
        # Basic information
        "name",
        "phone",
        # Personal information
        "dateOfBirth",
        "gender",
        "bloodGroup",
        # Address information
        "addressLine1",
        "addressLine2",
        "city",
        "state",
        "pinCode",
        "country",
        # Guardian information
        "guardianName",
        "guardianRelationship",
        "guardianPhone",
        "guardianEmail",
        # Emergency information
        "emergencyContact",
        # Additional information
        "admissionDate",
        "studentCategory",
        "nationality",
        "allergies",
        "medicalInformation",
        # Academic information
        "departmentId",
        "sectionId",
        "academicYearId",
        "semesterId",
    ]

    # --------------------------------------------------------
    # CHECK PROVIDED FIELDS
    # --------------------------------------------------------

    update_parts = []

    expression_names = {}

    expression_values = {}

    for field in allowed_fields:

        if field not in data:
            continue

        value = data[field]

        if value is None:
            value = ""

        value = str(value).strip()

        # Academic fields and name cannot be empty.
        # Other profile fields can be cleared.
        required_fields = [
            "name",
            "departmentId",
            "sectionId",
            "academicYearId",
            "semesterId",
        ]

        if not value and field in required_fields:
            return {"success": False, "message": f"{field} cannot be empty"}, 400

        placeholder_name = f"#{field}"

        placeholder_value = f":{field}"

        update_parts.append(f"{placeholder_name} = {placeholder_value}")

        expression_names[placeholder_name] = field

        expression_values[placeholder_value] = value

    # --------------------------------------------------------
    # NO FIELDS
    # --------------------------------------------------------

    if not update_parts:
        return {"success": False, "message": "No valid fields provided for update"}, 400

    # --------------------------------------------------------
    # VALIDATE FINAL ACADEMIC CONTEXT
    # --------------------------------------------------------

    final_department_id = str(
        data.get("departmentId", existing.get("departmentId", ""))
    ).strip()

    final_section_id = str(data.get("sectionId", existing.get("sectionId", ""))).strip()

    final_academic_year_id = str(
        data.get("academicYearId", existing.get("academicYearId", ""))
    ).strip()

    final_semester_id = str(
        data.get("semesterId", existing.get("semesterId", ""))
    ).strip()

    if not all(
        [
            final_department_id,
            final_section_id,
            final_academic_year_id,
            final_semester_id,
        ]
    ):
        return {
            "success": False,
            "message": "Student academic details are incomplete",
        }, 400

    is_valid, message, status_code = validate_student_context(
        table=table,
        department_id=final_department_id,
        section_id=final_section_id,
        academic_year_id=final_academic_year_id,
        semester_id=final_semester_id,
    )

    if not is_valid:
        return {"success": False, "message": message}, status_code

    # --------------------------------------------------------
    # UPDATE METADATA
    # --------------------------------------------------------

    now = datetime.now(timezone.utc).isoformat()

    update_parts.append("#updatedAt = :updatedAt")

    expression_names["#updatedAt"] = "updatedAt"

    expression_values[":updatedAt"] = now

    update_parts.append("#updatedBy = :updatedBy")

    expression_names["#updatedBy"] = "updatedBy"

    expression_values[":updatedBy"] = get_current_user_id()

    # --------------------------------------------------------
    # UPDATE STUDENT RECORD
    # --------------------------------------------------------

    response = table.update_item(
        Key={"PK": f"STUDENT#{student_id}", "SK": "PROFILE"},
        UpdateExpression="SET " + ", ".join(update_parts),
        ExpressionAttributeNames=expression_names,
        ExpressionAttributeValues=expression_values,
        ReturnValues="ALL_NEW",
    )

    updated_student = response.get("Attributes", {})

    # --------------------------------------------------------
    # UPDATE LINKED USER RECORD
    # --------------------------------------------------------

    # Keep the USER profile name and phone synchronized.
    user_id = existing.get("userId")

    if user_id:

        user_update_parts = []

        user_expression_names = {}

        user_expression_values = {}

        if "name" in data:
            user_update_parts.append("#name = :name")
            user_expression_names["#name"] = "name"
            user_expression_values[":name"] = str(data.get("name", "")).strip()

        if "phone" in data:
            user_update_parts.append("#phone = :phone")
            user_expression_names["#phone"] = "phone"
            user_expression_values[":phone"] = str(data.get("phone", "")).strip()

        if user_update_parts:
            user_update_parts.append("#updatedAt = :updatedAt")

            user_expression_names["#updatedAt"] = "updatedAt"

            user_expression_values[":updatedAt"] = now

            table.update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression="SET " + ", ".join(user_update_parts),
                ExpressionAttributeNames=user_expression_names,
                ExpressionAttributeValues=user_expression_values,
            )

    return {
        "success": True,
        "message": "Student updated successfully",
        "data": updated_student,
    }, 200


# ============================================================
# UPDATE STUDENT STATUS
# ============================================================


@student_bp.put("/<student_id>/status")
@token_required(["super_admin"])
def update_student_status(student_id):

    data = request.get_json(silent=True) or {}

    status = str(data.get("status", "")).strip().lower()

    if status not in ["active", "inactive"]:
        return {"success": False, "message": "Status must be active or inactive"}, 400

    table = get_portal_table()

    student = get_item(table, "STUDENT", student_id)

    if not student:
        return {"success": False, "message": "Student not found"}, 404

    now = datetime.now(timezone.utc).isoformat()

    # --------------------------------------------------------
    # UPDATE STUDENT STATUS
    # --------------------------------------------------------

    response = table.update_item(
        Key={"PK": f"STUDENT#{student_id}", "SK": "PROFILE"},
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
            ":updatedBy": get_current_user_id(),
        },
        ReturnValues="ALL_NEW",
    )

    # --------------------------------------------------------
    # UPDATE LINKED USER ACCOUNT
    # --------------------------------------------------------

    user_id = student.get("userId")

    if user_id:
        table.update_item(
            Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "#updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status", "#updatedAt": "updatedAt"},
            ExpressionAttributeValues={":status": status, ":updatedAt": now},
        )

    return {
        "success": True,
        "message": "Student status updated successfully",
        "data": response.get("Attributes"),
    }, 200
