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


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def get_item(table, entity_type, item_id):
    response = table.get_item(Key={"PK": f"{entity_type}#{item_id}", "SK": "PROFILE"})

    return response.get("Item")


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

    if not items:
        return None

    return items[0]


def generate_roll_number(department_id):
    """
    Generate the next roll number according to the
    Super Admin configured department rule.

    Example:
        Prefix: 261015
        Digits: 3

        261015001
        261015002
        261015003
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
        raise ValueError("Roll number prefix is not configured " "for this department")

    if sequence_length <= 0:
        raise ValueError("Roll number sequence length must be greater than zero")

    if next_sequence <= 0:
        raise ValueError("Roll number sequence is invalid")

    roll_number = prefix + str(next_sequence).zfill(sequence_length)

    # --------------------------------------------------------
    # Prevent duplicate roll number
    # --------------------------------------------------------

    response = table.scan(
        FilterExpression=("entityType = :entityType " "AND rollNumber = :rollNumber"),
        ExpressionAttributeValues={
            ":entityType": "STUDENT",
            ":rollNumber": roll_number,
        },
    )

    if response.get("Items"):
        raise ValueError(
            f"Roll number {roll_number} already exists. "
            "Please check the roll number sequence."
        )

    # --------------------------------------------------------
    # Move sequence to next number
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

    numbers = []

    for item in response.get("Items", []):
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

    message["Subject"] = "Acadlyx - " "Student Account Credentials"

    message["From"] = smtp_from_email
    message["To"] = recipient_email

    message.set_content(f"""Hello {student_name},

Your student account has been created in the
Acadlyx.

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

    name = str(data.get("name", "")).strip()

    email = str(data.get("email", "")).strip().lower()

    phone = str(data.get("phone", "")).strip()

    course_id = str(data.get("courseId", "")).strip()

    department_id = str(data.get("departmentId", "")).strip()

    section_id = str(data.get("sectionId", "")).strip()

    academic_year_id = str(data.get("academicYearId", "")).strip()

    semester_id = str(data.get("semesterId", "")).strip()

    # --------------------------------------------------------
    # Required fields
    # --------------------------------------------------------

    if not all(
        [
            name,
            email,
            course_id,
            department_id,
            section_id,
            academic_year_id,
            semester_id,
        ]
    ):

        return {
            "success": False,
            "message": (
                "Name, email, courseId, departmentId, sectionId, "
                "academicYearId and semesterId are required"
            ),
        }, 400

    table = get_portal_table()

    # --------------------------------------------------------
    # Email uniqueness
    # --------------------------------------------------------

    existing_user = get_user_by_email(email)

    if existing_user:

        return {
            "success": False,
            "message": ("A user with this email already exists"),
        }, 409

    # --------------------------------------------------------
    # Validate course and its department
    # --------------------------------------------------------

    course = get_item(table, "COURSE", course_id)

    if not course:
        return {"success": False, "message": "Course not found"}, 404

    if str(course.get("departmentId", "")) != department_id:
        return {
            "success": False,
            "message": "Selected course does not belong to the selected department",
        }, 400

    if str(course.get("status", "active")).lower() != "active":
        return {"success": False, "message": "Selected course is inactive"}, 400

    # --------------------------------------------------------
    # Validate department
    # --------------------------------------------------------

    department = get_item(table, "DEPARTMENT", department_id)

    if not department:

        return {"success": False, "message": "Department not found"}, 404

    # --------------------------------------------------------
    # Validate section
    # --------------------------------------------------------

    section = get_item(table, "SECTION", section_id)

    if not section:

        return {"success": False, "message": "Section not found"}, 404

    # --------------------------------------------------------
    # Validate academic year
    # --------------------------------------------------------

    academic_year = get_item(table, "ACADEMIC_YEAR", academic_year_id)

    if not academic_year:

        return {"success": False, "message": "Academic year not found"}, 404

    # --------------------------------------------------------
    # Validate semester
    # --------------------------------------------------------

    semester = get_item(table, "SEMESTER", semester_id)

    if not semester:

        return {"success": False, "message": "Semester not found"}, 404

    # --------------------------------------------------------
    # Relationship validation
    # --------------------------------------------------------

    if str(section.get("status", "active")).lower() != "active":
        return {"success": False, "message": "Selected section is inactive"}, 400

    if section.get("academicYearId") != academic_year_id:

        return {
            "success": False,
            "message": ("Section does not belong to the " "selected academic year"),
        }, 400

    if semester.get("academicYearId") != academic_year_id:

        return {
            "success": False,
            "message": ("Semester does not belong to the " "selected academic year"),
        }, 400

    # --------------------------------------------------------
    # Generate roll number
    # --------------------------------------------------------

    try:

        roll_number = generate_roll_number(department_id)

    except ValueError as exc:

        return {"success": False, "message": str(exc)}, 400

    # --------------------------------------------------------
    # Generate admission number
    # --------------------------------------------------------

    admission_number = generate_admission_number()

    # --------------------------------------------------------
    # Generate temporary password
    # --------------------------------------------------------

    temporary_password = generate_temporary_password()

    # --------------------------------------------------------
    # IDs
    # --------------------------------------------------------

    user_id = str(uuid.uuid4())

    student_id = str(uuid.uuid4())

    now = datetime.now(timezone.utc).isoformat()

    # --------------------------------------------------------
    # USER record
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
    # STUDENT record
    # --------------------------------------------------------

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
        "courseId": course_id,
        "departmentId": department_id,
        "sectionId": section_id,
        "academicYearId": academic_year_id,
        "semesterId": semester_id,
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
        "createdBy": request.user.get("user_id"),
        "updatedBy": request.user.get("user_id"),
    }

    # --------------------------------------------------------
    # Save USER
    # --------------------------------------------------------

    create_user(user)

    # --------------------------------------------------------
    # Save STUDENT
    # --------------------------------------------------------

    table.put_item(Item=student)

    # --------------------------------------------------------
    # Send credentials email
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
        FilterExpression=("entityType = :entityType"),
        ExpressionAttributeValues={":entityType": "STUDENT"},
    )

    return {"success": True, "data": response.get("Items", [])}, 200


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
    # IMPORTANT:
    #
    # rollNumber and admissionNumber are NOT editable.
    #
    # They are intentionally excluded.
    # --------------------------------------------------------

    allowed_fields = [
        "name",
        "phone",
        "courseId",
        "departmentId",
        "sectionId",
        "academicYearId",
        "semesterId",
    ]

    update_parts = []

    expression_names = {}

    expression_values = {}

    # --------------------------------------------------------
    # Process allowed fields
    # --------------------------------------------------------

    for field in allowed_fields:

        if field not in data:
            continue

        value = data[field]

        if field in [
            "name",
            "phone",
            "courseId",
            "departmentId",
            "sectionId",
            "academicYearId",
            "semesterId",
        ]:

            value = str(value).strip()

        if not value and field != "phone":

            return {"success": False, "message": (f"{field} cannot be empty")}, 400

        placeholder_name = f"#{field}"

        placeholder_value = f":{field}"

        update_parts.append(f"{placeholder_name} = " f"{placeholder_value}")

        expression_names[placeholder_name] = field

        expression_values[placeholder_value] = value

    # --------------------------------------------------------
    # No fields
    # --------------------------------------------------------

    if not update_parts:

        return {
            "success": False,
            "message": ("No valid fields provided " "for update"),
        }, 400

    # --------------------------------------------------------
    # Validate department
    # --------------------------------------------------------

    if "departmentId" in data:

        department_id = str(data["departmentId"]).strip()

        if not get_item(table, "DEPARTMENT", department_id):

            return {"success": False, "message": "Department not found"}, 404

    # --------------------------------------------------------
    # Validate section
    # --------------------------------------------------------

    if "sectionId" in data:

        section_id = str(data["sectionId"]).strip()

        if not get_item(table, "SECTION", section_id):

            return {"success": False, "message": "Section not found"}, 404

    # --------------------------------------------------------
    # Validate academic year
    # --------------------------------------------------------

    if "academicYearId" in data:

        academic_year_id = str(data["academicYearId"]).strip()

        if not get_item(table, "ACADEMIC_YEAR", academic_year_id):

            return {"success": False, "message": "Academic year not found"}, 404

    # --------------------------------------------------------
    # Validate semester
    # --------------------------------------------------------

    if "semesterId" in data:

        semester_id = str(data["semesterId"]).strip()

        if not get_item(table, "SEMESTER", semester_id):

            return {"success": False, "message": "Semester not found"}, 404

    # --------------------------------------------------------
    # Validate the final academic relationships.
    # Sections are common across departments and semesters; only the
    # academic-year relationship is checked for a section.
    # --------------------------------------------------------

    final_course_id = str(data.get("courseId", existing.get("courseId", ""))).strip()
    final_department_id = str(
        data.get("departmentId", existing.get("departmentId", ""))
    ).strip()
    final_section_id = str(data.get("sectionId", existing.get("sectionId", ""))).strip()
    final_year_id = str(
        data.get("academicYearId", existing.get("academicYearId", ""))
    ).strip()
    final_semester_id = str(
        data.get("semesterId", existing.get("semesterId", ""))
    ).strip()

    if not all(
        [
            final_course_id,
            final_department_id,
            final_section_id,
            final_year_id,
            final_semester_id,
        ]
    ):
        return {
            "success": False,
            "message": "Course, department, section, academic year and semester are required",
        }, 400

    final_course = get_item(table, "COURSE", final_course_id)
    if not final_course:
        return {"success": False, "message": "Course not found"}, 404
    if str(final_course.get("departmentId", "")) != final_department_id:
        return {
            "success": False,
            "message": "Selected course does not belong to the selected department",
        }, 400
    if str(final_course.get("status", "active")).lower() != "active":
        return {"success": False, "message": "Selected course is inactive"}, 400

    final_section = get_item(table, "SECTION", final_section_id)
    if not final_section:
        return {"success": False, "message": "Section not found"}, 404
    if str(final_section.get("status", "active")).lower() != "active":
        return {"success": False, "message": "Selected section is inactive"}, 400
    if str(final_section.get("academicYearId", "")) != final_year_id:
        return {
            "success": False,
            "message": "Section does not belong to the selected academic year",
        }, 400

    final_semester = get_item(table, "SEMESTER", final_semester_id)
    if not final_semester:
        return {"success": False, "message": "Semester not found"}, 404
    if str(final_semester.get("academicYearId", "")) != final_year_id:
        return {
            "success": False,
            "message": "Semester does not belong to the selected academic year",
        }, 400

    # --------------------------------------------------------
    # Update metadata
    # --------------------------------------------------------

    now = datetime.now(timezone.utc).isoformat()

    update_parts.append("#updatedAt = :updatedAt")

    expression_names["#updatedAt"] = "updatedAt"

    expression_values[":updatedAt"] = now

    update_parts.append("#updatedBy = :updatedBy")

    expression_names["#updatedBy"] = "updatedBy"

    expression_values[":updatedBy"] = request.user.get("user_id")

    # --------------------------------------------------------
    # Update DynamoDB
    # --------------------------------------------------------

    response = table.update_item(
        Key={"PK": f"STUDENT#{student_id}", "SK": "PROFILE"},
        UpdateExpression=("SET " + ", ".join(update_parts)),
        ExpressionAttributeNames=(expression_names),
        ExpressionAttributeValues=(expression_values),
        ReturnValues="ALL_NEW",
    )

    return {
        "success": True,
        "message": "Student updated successfully",
        "data": response.get("Attributes"),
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

        return {"success": False, "message": ("Status must be active or inactive")}, 400

    table = get_portal_table()

    student = get_item(table, "STUDENT", student_id)

    if not student:

        return {"success": False, "message": "Student not found"}, 404

    now = datetime.now(timezone.utc).isoformat()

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
            ":updatedBy": request.user.get("user_id"),
        },
        ReturnValues="ALL_NEW",
    )

    # --------------------------------------------------------
    # Update linked USER account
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
        "message": ("Student status updated successfully"),
        "data": response.get("Attributes"),
    }, 200
