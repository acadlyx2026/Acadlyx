import os
import secrets
import smtplib
import string
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import hash_password, token_required
from app.socket_service import notify_users

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")


# ============================================================
# COMMON HELPERS
# ============================================================


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def portal_table():
    return get_table(Config.PORTAL_TABLE)


def get_item(pk, sk="PROFILE"):
    response = portal_table().get_item(Key={"PK": pk, "SK": sk})
    return response.get("Item")


def scan_entity(entity_type):
    """Return all records for an entity type, including DynamoDB scan pages."""
    table = portal_table()
    items = []

    scan_kwargs = {
        "FilterExpression": "entityType = :entityType",
        "ExpressionAttributeValues": {":entityType": entity_type},
    }

    while True:
        response = table.scan(**scan_kwargs)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def get_active_item(pk):
    item = get_item(pk)

    if not item:
        return None

    if item.get("status") != "active":
        return None

    return item


def user_email_exists(email):
    """
    Check whether a USER already exists with the given email.

    Uses paginated DynamoDB Scan so the check continues
    across all Scan pages.
    """
    table = portal_table()

    scan_kwargs = {
        "FilterExpression": ("entityType = :entityType " "AND email = :email"),
        "ExpressionAttributeValues": {":entityType": "USER", ":email": email},
    }

    while True:
        response = table.scan(**scan_kwargs)

        if response.get("Items"):
            return True

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            return False

        scan_kwargs["ExclusiveStartKey"] = last_key


def error(message, status=400):
    return {"success": False, "message": message}, status


def emit_admin_update(event_type, resource, action, user_ids=None):
    """
    Notify the admin performing the action and
    any affected user accounts.
    """

    recipients = {request.user.get("user_id")}

    if user_ids:
        recipients.update(user_ids)

    recipients.discard(None)
    recipients.discard("")

    notify_users(recipients, event_type, {"resource": resource, "action": action})


# ============================================================
# STUDENT AUTO-GENERATION HELPERS
# ============================================================


def generate_temporary_password(length=10):
    """Generate a secure temporary password for a new student."""
    characters = string.ascii_letters + string.digits

    return "".join(secrets.choice(characters) for _ in range(length))


def get_roll_number_rule(course_id):
    """
    Return the active Super Admin roll-number rule
    for a course.
    """
    table = portal_table()

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType "
            "AND courseId = :courseId "
            "AND #status = :status"
        ),
        "ExpressionAttributeNames": {"#status": "status"},
        "ExpressionAttributeValues": {
            ":entityType": "ROLL_NUMBER_RULE",
            ":courseId": course_id,
            ":status": "active",
        },
    }

    while True:
        response = table.scan(**scan_kwargs)

        rules = response.get("Items", [])

        if rules:
            return rules[0]

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            return None

        scan_kwargs["ExclusiveStartKey"] = last_key


def reserve_next_roll_number(rule):
    """
    Atomically reserve the next roll number
    from the configured rule.
    """
    rule_id = rule.get("ruleId")

    if not rule_id:
        raise ValueError("Roll number rule ID is missing")

    response = portal_table().update_item(
        Key={"PK": (f"ROLL_NUMBER_RULE#{rule_id}"), "SK": "PROFILE"},
        UpdateExpression=(
            "SET nextSequence = " "nextSequence + :increment, " "updatedAt = :updatedAt"
        ),
        ConditionExpression=("#status = :active " "AND attribute_exists(nextSequence)"),
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":increment": 1,
            ":active": "active",
            ":updatedAt": now_iso(),
        },
        ReturnValues="UPDATED_OLD",
    )

    old_values = response.get("Attributes", {})

    sequence = int(old_values.get("nextSequence", 1))

    prefix = str(rule.get("prefix", ""))

    sequence_length = int(rule.get("sequenceLength", 3))

    return f"{prefix}" f"{sequence:0{sequence_length}d}"


def reserve_next_admission_number():
    """
    Atomically generate:
    ADM + year + four-digit sequence.
    """
    year = datetime.now(timezone.utc).year

    response = portal_table().update_item(
        Key={"PK": (f"ADMISSION_COUNTER#{year}"), "SK": "PROFILE"},
        UpdateExpression=(
            "SET #entityType = :entityType, "
            "#year = :year, "
            "#nextNumber = "
            "if_not_exists("
            "#nextNumber, :start"
            ") + :increment, "
            "#updatedAt = :updatedAt"
        ),
        ExpressionAttributeNames={
            "#entityType": "entityType",
            "#year": "year",
            "#nextNumber": "nextNumber",
            "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues={
            ":entityType": "ADMISSION_COUNTER",
            ":year": year,
            ":start": 0,
            ":increment": 1,
            ":updatedAt": now_iso(),
        },
        ReturnValues="UPDATED_NEW",
    )

    sequence = int(response["Attributes"]["nextNumber"])

    return f"ADM{year}" f"{sequence:04d}"


# ============================================================
# STUDENT EMAIL
# ============================================================


def send_student_credentials_email(
    name, email, admission_number, roll_number, temporary_password, course, department
):
    """
    Send automatically generated student credentials by SMTP.
    """

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")

    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    smtp_username = os.getenv("SMTP_USERNAME")

    smtp_password = os.getenv("SMTP_PASSWORD")

    smtp_from_email = os.getenv("SMTP_FROM_EMAIL", smtp_username or "")

    if not smtp_username or not smtp_password:
        print("STUDENT EMAIL ERROR: " "SMTP credentials are not configured")
        return False

    course_name = course.get("name", course.get("code", ""))

    department_name = department.get("name", department.get("code", ""))

    message = EmailMessage()

    message["Subject"] = "Smart Attendance Portal - Student Account"

    message["From"] = smtp_from_email
    message["To"] = email

    message.set_content(f"""Dear {name},

Your student account has been created in the Smart Attendance Portal.

Student Details
---------------
Name: {name}
Admission Number: {admission_number}
Roll Number: {roll_number}
Department: {department_name}
Course: {course_name}
Login Email: {email}
Temporary Password: {temporary_password}

Please log in using these credentials and change your password after your first login.

Keep your login credentials confidential.

Regards,
Smart Attendance Portal
""")

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=20) as server:

            server.starttls()

            server.login(smtp_username, smtp_password)

            server.send_message(message)

        return True

    except Exception as exc:
        print("STUDENT EMAIL ERROR:", exc)

        return False


# ============================================================
# ADMIN DASHBOARD
# ============================================================


@admin_bp.get("/dashboard")
@token_required(["admin"])
def dashboard():

    try:
        students = scan_entity("STUDENT")

        teachers = scan_entity("TEACHER")

        departments = scan_entity("DEPARTMENT")

        courses = scan_entity("COURSE")

        subjects = scan_entity("SUBJECT")

        sections = scan_entity("SECTION")

        classrooms = scan_entity("CLASSROOM")

        assignments = scan_entity("TEACHER_ASSIGNMENT")

        timetables = scan_entity("TIMETABLE")

        active_students = [item for item in students if item.get("status") == "active"]

        active_teachers = [item for item in teachers if item.get("status") == "active"]

        return {
            "success": True,
            "dashboard": {
                "totalStudents": len(active_students),
                "totalTeachers": len(active_teachers),
                "totalDepartments": len(departments),
                "totalCourses": len(courses),
                "totalSubjects": len(subjects),
                "totalSections": len(sections),
                "totalClassrooms": len(classrooms),
                "totalAssignments": len(assignments),
                "totalTimetables": len(timetables),
            },
        }, 200

    except Exception as exc:
        return error(f"Unable to load admin dashboard: {str(exc)}", 500)


# ============================================================
# MASTER DATA - READ ONLY FOR ADMIN
# ============================================================


@admin_bp.get("/departments")
@token_required(["admin"])
def list_departments():

    try:
        items = scan_entity("DEPARTMENT")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "departments": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load departments: {str(exc)}", 500)


@admin_bp.get("/courses")
@token_required(["admin"])
def list_courses():

    try:
        items = scan_entity("COURSE")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "courses": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load courses: {str(exc)}", 500)


@admin_bp.get("/academic-years")
@token_required(["admin"])
def list_academic_years():

    try:
        items = scan_entity("ACADEMIC_YEAR")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "academicYears": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load academic years: {str(exc)}", 500)


@admin_bp.get("/semesters")
@token_required(["admin"])
def list_semesters():

    try:
        items = scan_entity("SEMESTER")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "semesters": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load semesters: {str(exc)}", 500)


@admin_bp.get("/sections")
@token_required(["admin"])
def list_sections():

    try:
        items = scan_entity("SECTION")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "sections": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load sections: {str(exc)}", 500)


@admin_bp.get("/classrooms")
@token_required(["admin"])
def list_classrooms():

    try:
        items = scan_entity("CLASSROOM")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "classrooms": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load classrooms: {str(exc)}", 500)


@admin_bp.get("/subjects")
@token_required(["admin"])
def list_subjects():

    try:
        items = scan_entity("SUBJECT")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "subjects": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load subjects: {str(exc)}", 500)


@admin_bp.get("/teachers")
@token_required(["admin"])
def list_teachers():

    try:
        items = scan_entity("TEACHER")
        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "teachers": items, "data": items}, 200

    except Exception as exc:
        return error(f"Unable to load teachers: {str(exc)}", 500)


# ============================================================
# TEACHER MANAGEMENT
# ============================================================


@admin_bp.post("/teachers")
@token_required(["admin"])
def create_teacher():

    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = str(data.get("phone", "")).strip()
    department_id = str(data.get("departmentId", "")).strip()
    designation = str(data.get("designation", "")).strip()

    if not name:
        return error("Teacher name is required")

    if not email:
        return error("Teacher email is required")

    if not department_id:
        return error("departmentId is required")

    try:
        table = portal_table()

        if user_email_exists(email):
            return error("A user with this email already exists", 409)

        department = get_active_item(f"DEPARTMENT#{department_id}")

        if not department:
            return error("Department not found or inactive", 404)

        teacher_id = str(uuid.uuid4())
        user_id = str(uuid.uuid4())
        temporary_password = generate_temporary_password()
        timestamp = now_iso()
        employee_id = (
            f"EMP{datetime.now(timezone.utc).year}" f"{uuid.uuid4().hex[:4].upper()}"
        )

        user_item = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",
            "userId": user_id,
            "name": name,
            "email": email,
            "passwordHash": hash_password(temporary_password),
            "role": "teacher",
            "status": "active",
            "mustChangePassword": True,
            "createdAt": timestamp,
            "updatedAt": timestamp,
        }

        teacher_item = {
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
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=user_item, ConditionExpression="attribute_not_exists(PK)")

        try:
            table.put_item(
                Item=teacher_item, ConditionExpression="attribute_not_exists(PK)"
            )
        except Exception:
            try:
                table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})
            except Exception as cleanup_error:
                print("TEACHER USER CLEANUP ERROR:", cleanup_error)
            raise
        emit_admin_update("teacher_updated", "teacher", "created", [user_id])

        return {
            "success": True,
            "message": "Teacher created successfully",
            "teacher": {
                "teacherId": teacher_id,
                "userId": user_id,
                "employeeId": employee_id,
                "name": name,
                "email": email,
                "phone": phone,
                "departmentId": department_id,
                "designation": designation,
                "status": "active",
            },
            "temporaryPassword": temporary_password,
        }, 201

    except Exception as exc:
        return error(f"Unable to create teacher: {str(exc)}", 500)


@admin_bp.get("/teachers/<teacher_id>")
@token_required(["admin"])
def get_teacher(teacher_id):

    try:
        teacher = get_item(f"TEACHER#{teacher_id}")

        if not teacher:
            return error("Teacher not found", 404)

        return {"success": True, "teacher": teacher}, 200

    except Exception as exc:
        return error(f"Unable to load teacher: {str(exc)}", 500)


@admin_bp.put("/teachers/<teacher_id>")
@token_required(["admin"])
def update_teacher(teacher_id):

    data = request.get_json(silent=True) or {}

    try:
        teacher = get_item(f"TEACHER#{teacher_id}")

        if not teacher:
            return error("Teacher not found", 404)

        allowed_fields = ["name", "email", "phone", "departmentId", "designation"]

        updates = {}

        for field in allowed_fields:
            if field in data:
                value = data.get(field)
                if isinstance(value, str):
                    value = value.strip()
                if value:
                    if field == "email":
                        value = value.lower()
                    updates[field] = value

        if not updates:
            return error("No valid fields were provided")

        if "email" in updates:
            old_email = str(teacher.get("email", "")).strip().lower()
            new_email = updates["email"]
            if new_email != old_email and user_email_exists(new_email):
                return error("A user with this email already exists", 409)

        if "departmentId" in updates:
            department = get_active_item(f"DEPARTMENT#{updates['departmentId']}")
            if not department:
                return error("Department not found or inactive", 404)

        timestamp = now_iso()
        expression_names = {}
        expression_values = {}
        parts = []

        for index, (field, value) in enumerate(updates.items()):
            name_key = f"#f{index}"
            value_key = f":v{index}"
            parts.append(f"{name_key} = {value_key}")
            expression_names[name_key] = field
            expression_values[value_key] = value

        parts.append("#updatedAt = :updatedAt")
        expression_names["#updatedAt"] = "updatedAt"
        expression_values[":updatedAt"] = timestamp

        response = portal_table().update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(parts),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW",
        )

        updated_teacher = response.get("Attributes", {})

        user_id = teacher.get("userId")
        if user_id:
            user_updates = {}
            if "name" in updates:
                user_updates["name"] = updates["name"]
            if "email" in updates:
                user_updates["email"] = updates["email"]

            if user_updates:
                user_parts = []
                user_names = {}
                user_values = {}

                for index, (field, value) in enumerate(user_updates.items()):
                    name_key = f"#u{index}"
                    value_key = f":uv{index}"
                    user_parts.append(f"{name_key} = {value_key}")
                    user_names[name_key] = field
                    user_values[value_key] = value

                user_parts.append("#updatedAt = :updatedAt")
                user_names["#updatedAt"] = "updatedAt"
                user_values[":updatedAt"] = timestamp

                portal_table().update_item(
                    Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                    UpdateExpression="SET " + ", ".join(user_parts),
                    ExpressionAttributeNames=user_names,
                    ExpressionAttributeValues=user_values,
                )

        return {
            "success": True,
            "message": "Teacher updated successfully",
            "teacher": updated_teacher,
        }, 200

    except Exception as exc:
        return error(f"Unable to update teacher: {str(exc)}", 500)


@admin_bp.put("/teachers/<teacher_id>/status")
@admin_bp.patch("/teachers/<teacher_id>/status")
@token_required(["admin"])
def update_teacher_status(teacher_id):

    data = request.get_json(silent=True) or {}
    status = str(data.get("status", "")).strip().lower()

    if status not in ["active", "inactive"]:
        return error("Status must be active or inactive")

    try:
        teacher = get_item(f"TEACHER#{teacher_id}")

        if not teacher:
            return error("Teacher not found", 404)

        timestamp = now_iso()

        portal_table().update_item(
            Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, #updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status", "#updatedAt": "updatedAt"},
            ExpressionAttributeValues={":status": status, ":updatedAt": timestamp},
        )

        user_id = teacher.get("userId")
        if user_id:
            portal_table().update_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                UpdateExpression=("SET #status = :status, #updatedAt = :updatedAt"),
                ExpressionAttributeNames={
                    "#status": "status",
                    "#updatedAt": "updatedAt",
                },
                ExpressionAttributeValues={":status": status, ":updatedAt": timestamp},
            )

        return {"success": True, "message": "Teacher status updated successfully"}, 200

    except Exception as exc:
        return error(f"Unable to update teacher status: {str(exc)}", 500)


@admin_bp.get("/students")
@token_required(["admin"])
def list_students():

    try:
        items = scan_entity("STUDENT")

        items.sort(key=lambda item: item.get("name", "").lower())

        return {"success": True, "students": items}, 200

    except Exception as exc:
        return error(f"Unable to load students: {str(exc)}", 500)


@admin_bp.get("/assignments")
@token_required(["admin"])
def list_assignments():

    try:
        items = scan_entity("TEACHER_ASSIGNMENT")

        return {"success": True, "assignments": items}, 200

    except Exception as exc:
        return error(f"Unable to load teacher assignments: {str(exc)}", 500)


@admin_bp.get("/timetable")
@token_required(["admin"])
def list_timetable():

    try:
        items = scan_entity("TIMETABLE")

        return {"success": True, "timetable": items}, 200

    except Exception as exc:
        return error(f"Unable to load timetable: {str(exc)}", 500)


# ============================================================
# DELETE TEACHER
# ============================================================


@admin_bp.delete("/teachers/<teacher_id>")
@token_required(["admin"])
def delete_teacher(teacher_id):

    try:
        table = portal_table()

        # ----------------------------------------------------
        # FIND TEACHER
        # ----------------------------------------------------

        teacher = get_item(f"TEACHER#{teacher_id}")

        if not teacher:
            return error("Teacher not found", 404)

        user_id = teacher.get("userId")

        # ----------------------------------------------------
        # DELETE TEACHER RECORD
        # ----------------------------------------------------

        table.delete_item(Key={"PK": f"TEACHER#{teacher_id}", "SK": "PROFILE"})

        # ----------------------------------------------------
        # DELETE LINKED USER ACCOUNT
        # ----------------------------------------------------

        if user_id:

            table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

        return {"success": True, "message": "Teacher deleted successfully"}, 200

    except Exception as exc:

        return error(f"Unable to delete teacher: {str(exc)}", 500)


# ============================================================
# STUDENT MANAGEMENT
# ============================================================


@admin_bp.post("/students")
@token_required(["admin"])
def create_student():

    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()

    email = str(data.get("email", "")).strip().lower()

    phone = str(data.get("phone", "")).strip()

    department_id = str(data.get("departmentId", "")).strip()

    course_id = str(data.get("courseId", "")).strip()

    section_id = str(data.get("sectionId", "")).strip()

    academic_year_id = str(data.get("academicYearId", "")).strip()

    semester_id = str(data.get("semesterId", "")).strip()

    if not name:
        return error("Student name is required")

    if not email:
        return error("Student email is required")

    required_ids = {
        "departmentId": department_id,
        "courseId": course_id,
        "sectionId": section_id,
        "academicYearId": academic_year_id,
        "semesterId": semester_id,
    }

    for field, value in required_ids.items():

        if not value:
            return error(f"{field} is required")

    try:

        table = portal_table()

        # ----------------------------------------------------
        # CHECK EXISTING USER EMAIL
        # ----------------------------------------------------

        if user_email_exists(email):

            return error("A user with this email already exists", 409)

        # ----------------------------------------------------
        # GET ACTIVE MASTER DATA
        # ----------------------------------------------------

        department = get_active_item(f"DEPARTMENT#{department_id}")

        course = get_active_item(f"COURSE#{course_id}")

        section = get_active_item(f"SECTION#{section_id}")

        academic_year = get_active_item(f"ACADEMIC_YEAR#{academic_year_id}")

        semester = get_active_item(f"SEMESTER#{semester_id}")

        if not department:
            return error("Department not found or inactive", 404)

        if not course:
            return error("Course not found or inactive", 404)

        if not section:
            return error("Section not found or inactive", 404)

        if not academic_year:
            return error("Academic year not found or inactive", 404)

        if not semester:
            return error("Semester not found or inactive", 404)

        # ----------------------------------------------------
        # RELATIONSHIP VALIDATION
        # ----------------------------------------------------

        if course.get("departmentId") != department_id:

            return error("Selected course does not belong to the selected department")

        if section.get("departmentId") != department_id:

            return error("Selected section does not belong to the selected department")

        if section.get("courseId") != course_id:

            return error("Selected section does not belong to the selected course")

        if section.get("academicYearId") != academic_year_id:

            return error(
                "Selected section does not belong to the selected academic year"
            )

        if section.get("semesterId") != semester_id:

            return error("Selected section does not belong to the selected semester")

        if semester.get("academicYearId") != academic_year_id:

            return error(
                "Selected semester does not belong to the selected academic year"
            )

        # ----------------------------------------------------
        # ROLL NUMBER RULE
        # ----------------------------------------------------

        roll_rule = get_roll_number_rule(course_id)

        if not roll_rule:

            return error(
                "No active roll number format is configured for the selected course. "
                "Ask Super Admin to configure it first.",
                400,
            )

        # ----------------------------------------------------
        # AUTO-GENERATE CREDENTIALS
        # ----------------------------------------------------

        admission_number = reserve_next_admission_number()

        roll_number = reserve_next_roll_number(roll_rule)

        temporary_password = generate_temporary_password()

        user_id = str(uuid.uuid4())

        student_id = str(uuid.uuid4())

        timestamp = now_iso()

        # ----------------------------------------------------
        # USER ITEM
        # ----------------------------------------------------

        user_item = {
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
            "createdAt": timestamp,
            "updatedAt": timestamp,
        }

        # ----------------------------------------------------
        # STUDENT ITEM
        # ----------------------------------------------------

        student_item = {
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
            "updatedBy": request.user.get("user_id"),
        }

        # ----------------------------------------------------
        # CREATE USER
        # ----------------------------------------------------

        table.put_item(Item=user_item, ConditionExpression=("attribute_not_exists(PK)"))

        try:

            # ------------------------------------------------
            # CREATE STUDENT
            # ------------------------------------------------

            table.put_item(
                Item=student_item, ConditionExpression=("attribute_not_exists(PK)")
            )

        except Exception:

            # Remove USER if STUDENT creation fails.
            try:

                table.delete_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})

            except Exception as cleanup_error:

                print("STUDENT USER CLEANUP ERROR:", cleanup_error)

            raise

        # ----------------------------------------------------
        # SEND CREDENTIALS EMAIL
        # ----------------------------------------------------

        email_sent = send_student_credentials_email(
            name=name,
            email=email,
            admission_number=admission_number,
            roll_number=roll_number,
            temporary_password=temporary_password,
            course=course,
            department=department,
        )

        return {
            "success": True,
            "message": (
                "Student created successfully. "
                + (
                    "Login credentials were sent to the student's email."
                    if email_sent
                    else "Student was created, but the credentials email could not be sent."
                )
            ),
            "student": {
                "studentId": student_id,
                "admissionNumber": admission_number,
                "rollNumber": roll_number,
                "name": name,
                "email": email,
                "departmentId": department_id,
                "courseId": course_id,
                "sectionId": section_id,
                "academicYearId": academic_year_id,
                "semesterId": semester_id,
                "status": "active",
                "emailSent": email_sent,
            },
        }, 201

    except Exception as exc:

        return error(f"Unable to create student: {str(exc)}", 500)


# ============================================================
# GET SINGLE STUDENT
# ============================================================


@admin_bp.get("/students/<student_id>")
@token_required(["admin"])
def get_student(student_id):

    try:

        student = get_item(f"STUDENT#{student_id}")

        if not student:

            return error("Student not found", 404)

        return {"success": True, "student": student}, 200

    except Exception as exc:

        return error(f"Unable to load student: {str(exc)}", 500)


# ============================================================
# UPDATE STUDENT
# ============================================================


@admin_bp.put("/students/<student_id>")
@token_required(["admin"])
def update_student(student_id):

    data = request.get_json(silent=True) or {}

    try:

        student = get_item(f"STUDENT#{student_id}")

        if not student:

            return error("Student not found", 404)

        # IMPORTANT:
        # courseId is intentionally NOT editable.
        #
        # A student's roll number is generated from the
        # course's roll-number rule during registration.
        # Changing course later could make the roll number
        # inconsistent with the course rule.
        allowed_fields = [
            "name",
            "phone",
            "departmentId",
            "sectionId",
            "academicYearId",
            "semesterId",
        ]

        updates = {}

        for field in allowed_fields:

            if field in data:

                value = data.get(field)

                if isinstance(value, str):
                    value = value.strip()

                if value:
                    updates[field] = value

        if not updates:

            return error("No valid fields were provided")

        department_id = updates.get("departmentId", student.get("departmentId"))

        # Course is always taken from the existing student.
        course_id = student.get("courseId")

        section_id = updates.get("sectionId", student.get("sectionId"))

        academic_year_id = updates.get("academicYearId", student.get("academicYearId"))

        semester_id = updates.get("semesterId", student.get("semesterId"))

        # ----------------------------------------------------
        # GET ACTIVE MASTER DATA
        # ----------------------------------------------------

        department = get_active_item(f"DEPARTMENT#{department_id}")

        course = get_active_item(f"COURSE#{course_id}")

        section = get_active_item(f"SECTION#{section_id}")

        academic_year = get_active_item(f"ACADEMIC_YEAR#{academic_year_id}")

        semester = get_active_item(f"SEMESTER#{semester_id}")

        if not department:

            return error("Department not found or inactive", 404)

        if not course:

            return error("Course not found or inactive", 404)

        if not section:

            return error("Section not found or inactive", 404)

        if not academic_year:

            return error("Academic year not found or inactive", 404)

        if not semester:

            return error("Semester not found or inactive", 404)

        # ----------------------------------------------------
        # RELATIONSHIP VALIDATION
        # ----------------------------------------------------

        if course.get("departmentId") != department_id:

            return error("Selected course does not belong to the selected department")

        if section.get("departmentId") != department_id:

            return error("Selected section does not belong to the selected department")

        if section.get("courseId") != course_id:

            return error("Selected section does not belong to the selected course")

        if section.get("academicYearId") != academic_year_id:

            return error(
                "Selected section does not belong to the selected academic year"
            )

        if section.get("semesterId") != semester_id:

            return error("Selected section does not belong to the selected semester")

        if semester.get("academicYearId") != academic_year_id:

            return error(
                "Selected semester does not belong to the selected academic year"
            )

        timestamp = now_iso()

        # ----------------------------------------------------
        # BUILD STUDENT UPDATE
        # ----------------------------------------------------

        expression_names = {}
        expression_values = {}
        parts = []

        for index, (field, value) in enumerate(updates.items()):

            name_key = f"#f{index}"

            value_key = f":v{index}"

            parts.append(f"{name_key} = {value_key}")

            expression_names[name_key] = field

            expression_values[value_key] = value

        parts.append("#updatedAt = :updatedAt")

        expression_names["#updatedAt"] = "updatedAt"

        expression_values[":updatedAt"] = timestamp

        response = portal_table().update_item(
            Key={"PK": (f"STUDENT#{student_id}"), "SK": "PROFILE"},
            UpdateExpression=("SET " + ", ".join(parts)),
            ExpressionAttributeNames=(expression_names),
            ExpressionAttributeValues=(expression_values),
            ReturnValues="ALL_NEW",
        )

        updated_student = response.get("Attributes", {})

        # ----------------------------------------------------
        # UPDATE LINKED USER
        # ----------------------------------------------------

        user_id = student.get("userId")

        if user_id:

            user_updates = {}

            if "name" in updates:

                user_updates["name"] = updates["name"]

            if user_updates:

                user_parts = []
                user_names = {}
                user_values = {}

                for index, (field, value) in enumerate(user_updates.items()):

                    name_key = f"#u{index}"

                    value_key = f":uv{index}"

                    user_parts.append(f"{name_key} = {value_key}")

                    user_names[name_key] = field

                    user_values[value_key] = value

                user_parts.append("#updatedAt = :updatedAt")

                user_names["#updatedAt"] = "updatedAt"

                user_values[":updatedAt"] = timestamp

                portal_table().update_item(
                    Key={"PK": (f"USER#{user_id}"), "SK": "PROFILE"},
                    UpdateExpression=("SET " + ", ".join(user_parts)),
                    ExpressionAttributeNames=(user_names),
                    ExpressionAttributeValues=(user_values),
                )

        return {
            "success": True,
            "message": ("Student updated successfully"),
            "student": updated_student,
        }, 200

    except Exception as exc:

        return error(f"Unable to update student: {str(exc)}", 500)


# ============================================================
# STUDENT STATUS
# ============================================================


@admin_bp.put("/students/<student_id>/status")
@admin_bp.patch("/students/<student_id>/status")
@token_required(["admin"])
def update_student_status(student_id):

    data = request.get_json(silent=True) or {}

    status = str(data.get("status", "")).strip().lower()

    if status not in ["active", "inactive"]:

        return error("Status must be active or inactive")

    try:

        student = get_item(f"STUDENT#{student_id}")

        if not student:

            return error("Student not found", 404)

        timestamp = now_iso()

        # ----------------------------------------------------
        # UPDATE STUDENT STATUS
        # ----------------------------------------------------

        portal_table().update_item(
            Key={"PK": (f"STUDENT#{student_id}"), "SK": "PROFILE"},
            UpdateExpression=("SET #status = :status, " "#updatedAt = :updatedAt"),
            ExpressionAttributeNames={"#status": "status", "#updatedAt": "updatedAt"},
            ExpressionAttributeValues={":status": status, ":updatedAt": timestamp},
        )

        # ----------------------------------------------------
        # UPDATE USER STATUS
        # ----------------------------------------------------

        user_id = student.get("userId")

        if user_id:

            portal_table().update_item(
                Key={"PK": (f"USER#{user_id}"), "SK": "PROFILE"},
                UpdateExpression=("SET #status = :status, " "#updatedAt = :updatedAt"),
                ExpressionAttributeNames={
                    "#status": "status",
                    "#updatedAt": "updatedAt",
                },
                ExpressionAttributeValues={":status": status, ":updatedAt": timestamp},
            )

        return {
            "success": True,
            "message": ("Student status updated successfully"),
        }, 200

    except Exception as exc:

        return error(f"Unable to update student status: {str(exc)}", 500)


# ============================================================
# TEACHER ASSIGNMENTS
# ============================================================


@admin_bp.post("/assignments")
@token_required(["admin"])
def create_assignment():

    data = request.get_json(silent=True) or {}

    teacher_id = str(data.get("teacherId", "")).strip()

    subject_id = str(data.get("subjectId", "")).strip()

    course_id = str(data.get("courseId", "")).strip()

    section_id = str(data.get("sectionId", "")).strip()

    academic_year_id = str(data.get("academicYearId", "")).strip()

    semester_id = str(data.get("semesterId", "")).strip()

    fields = {
        "teacherId": teacher_id,
        "subjectId": subject_id,
        "courseId": course_id,
        "sectionId": section_id,
        "academicYearId": academic_year_id,
        "semesterId": semester_id,
    }

    for field, value in fields.items():

        if not value:

            return error(f"{field} is required")

    try:

        teacher = get_active_item(f"TEACHER#{teacher_id}")

        subject = get_active_item(f"SUBJECT#{subject_id}")

        course = get_active_item(f"COURSE#{course_id}")

        section = get_active_item(f"SECTION#{section_id}")

        academic_year = get_active_item(f"ACADEMIC_YEAR#{academic_year_id}")

        semester = get_active_item(f"SEMESTER#{semester_id}")

        if not teacher:

            return error("Teacher not found or inactive", 404)

        if not subject:

            return error("Subject not found or inactive", 404)

        if not course:

            return error("Course not found or inactive", 404)

        if not section:

            return error("Section not found or inactive", 404)

        if not academic_year:

            return error("Academic year not found or inactive", 404)

        if not semester:

            return error("Semester not found or inactive", 404)

        # ----------------------------------------------------
        # SUBJECT VALIDATION
        # ----------------------------------------------------

        if subject.get("courseId") != course_id:

            return error("Selected subject does not belong to the selected course")

        if subject.get("semesterId") != semester_id:

            return error("Selected subject does not belong to the selected semester")

        # ----------------------------------------------------
        # SECTION VALIDATION
        # ----------------------------------------------------

        if section.get("courseId") != course_id:

            return error("Selected section does not belong to the selected course")

        if section.get("academicYearId") != academic_year_id:

            return error(
                "Selected section does not belong to the selected academic year"
            )

        if section.get("semesterId") != semester_id:

            return error("Selected section does not belong to the selected semester")

        # ----------------------------------------------------
        # SEMESTER VALIDATION
        # ----------------------------------------------------

        if semester.get("academicYearId") != academic_year_id:

            return error(
                "Selected semester does not belong to the selected academic year"
            )

        # ----------------------------------------------------
        # DUPLICATE ASSIGNMENT CHECK
        # ----------------------------------------------------

        existing = (
            portal_table()
            .scan(
                FilterExpression=(
                    "entityType = :entityType AND "
                    "teacherId = :teacherId AND "
                    "subjectId = :subjectId AND "
                    "sectionId = :sectionId AND "
                    "academicYearId = :academicYearId AND "
                    "semesterId = :semesterId"
                ),
                ExpressionAttributeValues={
                    ":entityType": ("TEACHER_ASSIGNMENT"),
                    ":teacherId": teacher_id,
                    ":subjectId": subject_id,
                    ":sectionId": section_id,
                    ":academicYearId": (academic_year_id),
                    ":semesterId": semester_id,
                },
            )
            .get("Items", [])
        )

        if existing:

            return error("This teacher assignment already exists", 409)

        assignment_id = str(uuid.uuid4())

        timestamp = now_iso()

        assignment = {
            "PK": (f"ASSIGNMENT#{assignment_id}"),
            "SK": "PROFILE",
            "entityType": ("TEACHER_ASSIGNMENT"),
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

        portal_table().put_item(Item=assignment)

        return {
            "success": True,
            "message": ("Teacher assignment created successfully"),
            "assignment": assignment,
        }, 201

    except Exception as exc:

        return error(f"Unable to create assignment: {str(exc)}", 500)


# ============================================================
# ADMIN PROFILE
# ============================================================


@admin_bp.get("/profile")
@token_required(["admin"])
def admin_profile():

    try:

        user_id = request.user.get("user_id")

        user = get_item(f"USER#{user_id}")

        if not user:

            return error("Admin profile not found", 404)

        # Never return passwordHash.
        user.pop("passwordHash", None)

        return {"success": True, "profile": user}, 200

    except Exception as exc:

        return error(f"Unable to load admin profile: {str(exc)}", 500)
