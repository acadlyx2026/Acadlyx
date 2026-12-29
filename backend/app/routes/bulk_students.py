import re
import uuid
from io import BytesIO
from datetime import datetime, timezone

from flask import Blueprint, request, send_file
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from botocore.exceptions import ClientError

from app.config import Config
from app.services.dynamodb_service import get_table
from app.services.email_service import send_student_credentials
from app.utils.auth import hash_password, token_required

# =========================================================
# BLUEPRINT
# =========================================================

bulk_students_bp = Blueprint(
    "bulk_students",
    __name__,
    url_prefix="/superadmin/students/bulk",
)


# =========================================================
# CONSTANTS
# =========================================================

EXPECTED_HEADERS = [
    "Student Name",
    "Email",
    "Phone",
    "Department",
    "Course",
    "Section",
    "Academic Year",
    "Semester",
]


DEPARTMENT_ALIASES = {
    "cse": "computer science & engineering (cse)",
    "eee": "electrical & electronics engineering (eee)",
    "ece": "electronics and communication engineering (ece)",
    "me": "mechanical engineering (me)",
    "ce": "civil engineering (ce)",
}


COURSE_ALIASES = {
    "btech": "bachelor of technology",
    "b.tech": "bachelor of technology",
    "b tech": "bachelor of technology",
    "bca": "bachelor of computer applications",
    "b.sc": "bachelor of science",
    "bsc": "bachelor of science",
}


DEPARTMENT_NAME_FIELDS = [
    "name",
    "departmentName",
    "deptName",
    "department_name",
    "dept_name",
    "title",
    "department",
    "displayName",
    "display_name",
]

DEPARTMENT_ID_FIELDS = [
    "departmentId",
    "department_id",
    "deptId",
    "dept_id",
    "id",
]

COURSE_NAME_FIELDS = [
    "name",
    "courseName",
    "courseTitle",
    "course_name",
    "course_title",
    "title",
    "course",
    "displayName",
    "display_name",
]

COURSE_ID_FIELDS = [
    "courseId",
    "course_id",
    "id",
]

SECTION_NAME_FIELDS = [
    "name",
    "sectionName",
    "section_name",
    "section",
    "title",
    "displayName",
    "display_name",
]

SECTION_ID_FIELDS = [
    "sectionId",
    "section_id",
    "id",
]

ACADEMIC_YEAR_NAME_FIELDS = [
    "name",
    "academicYearName",
    "academic_year_name",
    "code",
    "title",
]

ACADEMIC_YEAR_ID_FIELDS = [
    "academicYearId",
    "academic_year_id",
    "id",
]

SEMESTER_NAME_FIELDS = [
    "name",
    "semesterName",
    "semester_name",
    "title",
]

SEMESTER_ID_FIELDS = [
    "semesterId",
    "semester_id",
    "id",
]


# =========================================================
# NORMALIZATION HELPERS
# =========================================================


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def normalize_email(value):
    return str(value or "").strip().lower()


def normalize_name(value):
    if value is None:
        return ""

    return " ".join(str(value).strip().lower().split())


def normalize_type(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").strip().lower())


def normalize_department(value):
    normalized = normalize_name(value)

    return DEPARTMENT_ALIASES.get(normalized, normalized)


def normalize_course(value):
    normalized = normalize_name(value)

    return COURSE_ALIASES.get(normalized, normalized)


def is_valid_email(email):
    pattern = r"^[A-Za-z0-9._%+-]+@" r"[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"

    return bool(re.match(pattern, str(email or "").strip()))


def normalize_semester_number(value):
    """
    Supports:
    1
    1.0
    Semester 1
    Sem 1
    1st Semester
    """

    if value is None:
        return None

    match = re.search(r"\d+", str(value).strip().lower())

    if not match:
        return None

    try:
        return int(match.group())
    except (ValueError, TypeError):
        return None


# =========================================================
# DYNAMODB HELPERS
# =========================================================


def get_all_items(table):

    items = []
    scan_kwargs = {}

    while True:

        response = table.scan(**scan_kwargs)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def get_record_type(record):

    fields = [
        "entityType",
        "entity_type",
        "recordType",
        "record_type",
        "type",
        "itemType",
        "item_type",
    ]

    for field in fields:

        value = record.get(field)

        if value:
            return normalize_type(value)

    return ""


def get_records_by_type(items, accepted_types):

    accepted = {normalize_type(value) for value in accepted_types}

    return [item for item in items if get_record_type(item) in accepted]


def get_record_name(record, fields):

    for field in fields:

        value = record.get(field)

        if value is not None and str(value).strip():
            return str(value).strip()

    return ""


def get_record_id(record, fields):

    for field in fields:

        value = record.get(field)

        if value is not None and str(value).strip():
            return value

    return None


def build_lookup(records, name_fields, id_fields):

    lookup = {}

    for record in records:

        name = get_record_name(record, name_fields)

        record_id = get_record_id(record, id_fields)

        normalized_name = normalize_name(name)

        if not normalized_name or not record_id:
            continue

        lookup[normalized_name] = record_id

        # Support abbreviations inside parentheses.
        # Example: Computer Science & Engineering (CSE)

        abbreviations = re.findall(r"\(([^)]+)\)", name)

        for abbreviation in abbreviations:

            normalized_abbreviation = normalize_name(abbreviation)

            if normalized_abbreviation:
                lookup[normalized_abbreviation] = record_id

    return lookup


def get_record_by_id(records, record_id, id_fields):

    if not record_id:
        return None

    for record in records:

        current_id = get_record_id(record, id_fields)

        if str(current_id) == str(record_id):
            return record

    return None


# =========================================================
# ADMISSION NUMBER GENERATION
# =========================================================


def generate_admission_number(table):

    year = datetime.now().year
    prefix = f"ADM{year}"

    students = get_records_by_type(get_all_items(table), ["STUDENT"])

    numbers = []

    for student in students:

        admission_number = str(student.get("admissionNumber", ""))

        if admission_number.startswith(prefix):

            try:
                numbers.append(int(admission_number[len(prefix) :]))

            except ValueError:
                continue

    next_number = max(numbers, default=0) + 1

    return f"{prefix}{next_number:04d}"


# =========================================================
# ROLL NUMBER GENERATION
# =========================================================


def generate_roll_number(table, course_id):

    scan_kwargs = {
        "FilterExpression": ("entityType = :entityType " "AND courseId = :courseId"),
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
        (item for item in rules if str(item.get("status", "")).lower() == "active"),
        None,
    )

    if not rule:

        raise ValueError("No active roll-number rule exists for this course.")

    sequence = int(rule.get("nextSequence", rule.get("startingNumber", 1)))

    prefix = str(rule.get("prefix", ""))

    sequence_length = int(rule.get("sequenceLength", 3))

    roll_number = f"{prefix}{sequence:0{sequence_length}d}"

    # Atomically reserve the next sequence.

    if "nextSequence" in rule:

        table.update_item(
            Key={
                "PK": rule["PK"],
                "SK": rule["SK"],
            },
            UpdateExpression=("SET nextSequence = :next, " "updatedAt = :updatedAt"),
            ConditionExpression=("nextSequence = :current"),
            ExpressionAttributeValues={
                ":next": sequence + 1,
                ":current": sequence,
                ":updatedAt": now_iso(),
            },
        )

    else:

        table.update_item(
            Key={
                "PK": rule["PK"],
                "SK": rule["SK"],
            },
            UpdateExpression=("SET nextSequence = :next, " "updatedAt = :updatedAt"),
            ConditionExpression=("attribute_not_exists(nextSequence)"),
            ExpressionAttributeValues={
                ":next": sequence + 1,
                ":updatedAt": now_iso(),
            },
        )

    return roll_number


# =========================================================
# EXCEL TEMPLATE DOWNLOAD
# =========================================================


@bulk_students_bp.get("/template")
@token_required(["super_admin"])
def download_student_template():

    wb = Workbook()

    ws = wb.active
    ws.title = "Students"

    ws.append(EXPECTED_HEADERS)

    # Example row

    ws.append(
        [
            "Rahul Kumar",
            "rahul@example.com",
            "9876543210",
            "CSE",
            "BCA",
            "A",
            "2026-27",
            "1",
        ]
    )

    header_fill = PatternFill(fill_type="solid", fgColor="641E32")

    for cell in ws[1]:

        cell.font = Font(bold=True, color="FFFFFF")

        cell.fill = header_fill

        cell.alignment = Alignment(horizontal="center", vertical="center")

    widths = [
        25,
        32,
        18,
        20,
        25,
        15,
        20,
        15,
    ]

    for index, width in enumerate(widths, start=1):

        ws.column_dimensions[get_column_letter(index)].width = width

    ws.freeze_panes = "A2"
    ws.auto_filter.ref = "A1:H2"

    instructions = wb.create_sheet("Instructions")

    instruction_rows = [
        ["BULK STUDENT REGISTRATION"],
        [""],
        ["Instructions:"],
        ["1. Enter student information in the Students sheet."],
        ["2. Student Name and Email are required."],
        ["3. Do not modify the column headers."],
        ["4. Remove the example row before uploading."],
        ["5. Admission Number is generated automatically."],
        ["6. Roll Number is generated automatically."],
        ["7. Use existing Department, Course and Section names."],
        ["8. Department abbreviations such as CSE, EEE, ECE, ME and CE are supported."],
        ["9. Course abbreviations such as BTech, BCA and BSc are supported."],
        ["10. Academic Year must exist in Acadlyx."],
        ["11. Semester must belong to the selected Academic Year."],
        ["12. Semester can be entered as 1 or Semester 1."],
    ]

    for row in instruction_rows:
        instructions.append(row)

    instructions["A1"].font = Font(bold=True, size=16, color="641E32")

    instructions.column_dimensions["A"].width = 100

    output = BytesIO()

    wb.save(output)
    output.seek(0)

    return send_file(
        output,
        as_attachment=True,
        download_name="Acadlyx_Student_Import_Template.xlsx",
        mimetype=(
            "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
        ),
    )


# =========================================================
# SEMESTER MATCHING
# =========================================================


def find_semester(semesters, academic_year_id, excel_semester):

    excel_semester_normalized = normalize_name(excel_semester)

    excel_semester_number = normalize_semester_number(excel_semester)

    for item in semesters:

        item_academic_year_id = item.get("academicYearId")

        # Semester must belong to the selected academic year.

        if str(item_academic_year_id) != str(academic_year_id):
            continue

        # Ignore inactive semesters.

        if str(item.get("status", "active")).lower() not in ("active", "enabled"):

            continue

        semester_name = normalize_name(get_record_name(item, SEMESTER_NAME_FIELDS))

        database_semester_number = normalize_semester_number(item.get("number"))

        matches_name = semester_name == excel_semester_normalized

        matches_number = (
            excel_semester_number is not None
            and database_semester_number is not None
            and excel_semester_number == database_semester_number
        )

        if matches_name or matches_number:

            semester_id = get_record_id(item, SEMESTER_ID_FIELDS)

            if semester_id:
                return item, semester_id

    return None, None


# =========================================================
# EXCEL VALIDATION
# =========================================================


def validate_workbook(file):

    workbook = None

    try:

        file.seek(0)

        workbook = load_workbook(file, data_only=True, read_only=True)

        if "Students" not in workbook.sheetnames:

            return {
                "success": False,
                "message": "Students sheet not found.",
            }, 400

        worksheet = workbook["Students"]

        headers = [str(cell.value or "").strip() for cell in worksheet[1]]

        if headers[:8] != EXPECTED_HEADERS:

            return {
                "success": False,
                "message": "Invalid Excel template headers.",
                "expectedHeaders": EXPECTED_HEADERS,
                "receivedHeaders": headers[:8],
            }, 400

        table = get_table(Config.PORTAL_TABLE)

        all_items = get_all_items(table)

        # -------------------------------------------------
        # EXISTING USERS
        # -------------------------------------------------

        existing_users = get_records_by_type(all_items, ["USER"])

        existing_emails = {
            normalize_email(user.get("email"))
            for user in existing_users
            if user.get("email")
        }

        # -------------------------------------------------
        # DEPARTMENTS
        # -------------------------------------------------

        departments = get_records_by_type(all_items, ["DEPARTMENT", "DEPT"])

        department_lookup = build_lookup(
            departments, DEPARTMENT_NAME_FIELDS, DEPARTMENT_ID_FIELDS
        )

        # -------------------------------------------------
        # COURSES
        # -------------------------------------------------

        courses = get_records_by_type(all_items, ["COURSE"])

        course_lookup = build_lookup(courses, COURSE_NAME_FIELDS, COURSE_ID_FIELDS)

        # -------------------------------------------------
        # SECTIONS
        # -------------------------------------------------

        sections = get_records_by_type(all_items, ["SECTION"])

        section_lookup = build_lookup(sections, SECTION_NAME_FIELDS, SECTION_ID_FIELDS)

        # -------------------------------------------------
        # ACADEMIC YEARS
        # -------------------------------------------------

        academic_years = get_records_by_type(all_items, ["ACADEMIC_YEAR"])

        academic_year_lookup = build_lookup(
            academic_years, ACADEMIC_YEAR_NAME_FIELDS, ACADEMIC_YEAR_ID_FIELDS
        )

        # -------------------------------------------------
        # SEMESTERS
        # -------------------------------------------------

        semesters = get_records_by_type(all_items, ["SEMESTER"])

        # -------------------------------------------------
        # PROCESS EXCEL ROWS
        # -------------------------------------------------

        seen_emails = set()
        records = []

        for row_number, row in enumerate(
            worksheet.iter_rows(min_row=2, values_only=True), start=2
        ):

            values = list(row[:8])

            if not any(value is not None and str(value).strip() for value in values):
                continue

            values += [None] * (8 - len(values))

            name = str(values[0] or "").strip()

            email = normalize_email(values[1])

            phone = str(values[2] or "").strip()

            department_name = str(values[3] or "").strip()

            course_name = str(values[4] or "").strip()

            section_name = str(values[5] or "").strip()

            academic_year = str(values[6] or "").strip()

            semester = str(values[7] or "").strip()

            errors = []

            # ---------------------------------------------
            # NAME
            # ---------------------------------------------

            if not name:
                errors.append("Student name is required.")

            # ---------------------------------------------
            # EMAIL
            # ---------------------------------------------

            if not email:

                errors.append("Email is required.")

            elif not is_valid_email(email):

                errors.append("Invalid email format.")

            elif email in existing_emails:

                errors.append("Email already registered.")

            elif email in seen_emails:

                errors.append("Duplicate email in Excel file.")

            # ---------------------------------------------
            # DEPARTMENT
            # ---------------------------------------------

            department_id = None

            if not department_name:

                errors.append("Department is required.")

            else:

                department_id = department_lookup.get(
                    normalize_department(department_name)
                )

                if not department_id:

                    errors.append("Department not found.")

            # ---------------------------------------------
            # COURSE
            # ---------------------------------------------

            course_id = None

            if not course_name:

                errors.append("Course is required.")

            else:

                course_id = course_lookup.get(normalize_course(course_name))

                if not course_id:

                    errors.append("Course not found.")

            # ---------------------------------------------
            # SECTION
            # ---------------------------------------------

            section_id = None
            matching_section = None

            if not section_name:

                errors.append("Section is required.")

            else:

                section_id = section_lookup.get(normalize_name(section_name))

                if not section_id:

                    errors.append("Section not found.")

                else:

                    matching_section = get_record_by_id(
                        sections, section_id, SECTION_ID_FIELDS
                    )

            # ---------------------------------------------
            # ACADEMIC YEAR
            # ---------------------------------------------

            academic_year_id = None
            matching_academic_year = None

            if not academic_year:

                errors.append("Academic year is required.")

            else:

                academic_year_id = academic_year_lookup.get(
                    normalize_name(academic_year)
                )

                if not academic_year_id:

                    errors.append("Academic year not found.")

                else:

                    matching_academic_year = get_record_by_id(
                        academic_years, academic_year_id, ACADEMIC_YEAR_ID_FIELDS
                    )

            # ---------------------------------------------
            # SEMESTER
            # ---------------------------------------------

            semester_id = None
            matching_semester = None

            if not semester:

                errors.append("Semester is required.")

            elif academic_year_id:

                matching_semester, semester_id = find_semester(
                    semesters, academic_year_id, semester
                )

                if not matching_semester:

                    print("\n========== SEMESTER VALIDATION DEBUG ==========")

                    print("Excel Academic Year:", academic_year)

                    print("Resolved Academic Year ID:", academic_year_id)

                    print("Excel Semester:", semester)

                    print("Available Academic Years:")

                    for item in academic_years:

                        print(
                            {
                                "name": get_record_name(
                                    item, ACADEMIC_YEAR_NAME_FIELDS
                                ),
                                "academicYearId": item.get("academicYearId"),
                                "PK": item.get("PK"),
                                "status": item.get("status"),
                            }
                        )

                    print("Available Semesters:")

                    for item in semesters:

                        print(
                            {
                                "name": item.get("name"),
                                "number": item.get("number"),
                                "academicYearId": item.get("academicYearId"),
                                "semesterId": item.get("semesterId"),
                                "status": item.get("status"),
                            }
                        )

                    print("================================================\n")

                    errors.append("Semester not found for the selected Academic Year.")

            # ---------------------------------------------
            # SECTION ACADEMIC YEAR VALIDATION
            # ---------------------------------------------

            if (
                matching_section
                and academic_year_id
                and matching_section.get("academicYearId")
                and str(matching_section.get("academicYearId")) != str(academic_year_id)
            ):

                errors.append(
                    "Selected section does not belong to the selected Academic Year."
                )

            # ---------------------------------------------
            # SECTION COURSE VALIDATION
            # ---------------------------------------------

            if (
                matching_section
                and course_id
                and matching_section.get("courseId")
                and str(matching_section.get("courseId")) != str(course_id)
            ):

                errors.append(
                    "Selected section does not belong to the selected Course."
                )

            # ---------------------------------------------
            # TRACK EMAILS
            # ---------------------------------------------

            if email:
                seen_emails.add(email)

            # ---------------------------------------------
            # SAVE VALIDATION RESULT
            # ---------------------------------------------

            records.append(
                {
                    "rowNumber": row_number,
                    "name": name,
                    "email": email,
                    "phone": phone,
                    "department": department_name,
                    "departmentId": department_id,
                    "course": course_name,
                    "courseId": course_id,
                    "section": section_name,
                    "sectionId": section_id,
                    "academicYear": academic_year,
                    "academicYearId": academic_year_id,
                    "semester": semester,
                    "semesterId": semester_id,
                    "valid": len(errors) == 0,
                    "errors": errors,
                }
            )

        # -------------------------------------------------
        # VALIDATION SUMMARY
        # -------------------------------------------------

        valid_count = sum(1 for record in records if record["valid"])

        invalid_count = len(records) - valid_count

        return {
            "success": True,
            "message": "Validation completed.",
            "totalRecords": len(records),
            "validRecords": valid_count,
            "invalidRecords": invalid_count,
            "records": records,
        }, 200

    except Exception as error:

        print("BULK VALIDATION ERROR:", str(error))

        return {
            "success": False,
            "message": "Failed to validate Excel file.",
            "error": str(error),
        }, 500

    finally:

        if workbook:
            workbook.close()


# =========================================================
# VALIDATE ROUTE
# =========================================================


@bulk_students_bp.post("/validate")
@token_required(["super_admin"])
def validate_student_excel():

    if "file" not in request.files:

        return {
            "success": False,
            "message": "Excel file is required.",
        }, 400

    uploaded_file = request.files["file"]

    if not uploaded_file.filename:

        return {
            "success": False,
            "message": "No file selected.",
        }, 400

    if not uploaded_file.filename.lower().endswith(".xlsx"):

        return {
            "success": False,
            "message": "Only .xlsx files are supported.",
        }, 400

    return validate_workbook(uploaded_file)


# =========================================================
# CREATE BULK STUDENT
# =========================================================


def create_bulk_student(table, record, created_by):

    name = record["name"]
    email = normalize_email(record["email"])
    phone = record["phone"]

    department_id = record["departmentId"]
    course_id = record["courseId"]
    section_id = record["sectionId"]

    academic_year_id = record["academicYearId"]
    semester_id = record["semesterId"]

    # Temporary password

    password = uuid.uuid4().hex[:12]

    # Generate admission and roll numbers

    admission_number = generate_admission_number(table)

    roll_number = generate_roll_number(table, course_id)

    user_id = str(uuid.uuid4())
    student_id = str(uuid.uuid4())

    timestamp = now_iso()

    # -----------------------------------------------------
    # USER
    # -----------------------------------------------------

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
        "createdBy": created_by,
    }

    # -----------------------------------------------------
    # STUDENT
    # -----------------------------------------------------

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
        "createdBy": created_by,
    }

    # -----------------------------------------------------
    # SAVE RECORDS
    # -----------------------------------------------------

    user_saved = False

    try:

        table.put_item(Item=user, ConditionExpression="attribute_not_exists(PK)")

        user_saved = True

        table.put_item(Item=student, ConditionExpression="attribute_not_exists(PK)")

    except Exception:

        if user_saved:

            try:

                table.delete_item(
                    Key={
                        "PK": f"USER#{user_id}",
                        "SK": "PROFILE",
                    }
                )

            except Exception as cleanup_error:

                print("USER CLEANUP ERROR:", str(cleanup_error))

        raise

    # -----------------------------------------------------
    # SEND CREDENTIALS
    # -----------------------------------------------------

    email_sent = False

    try:

        email_sent = bool(
            send_student_credentials(
                email=email,
                student_name=name,
                temporary_password=password,
                admission_number=admission_number,
                roll_number=roll_number,
            )
        )

    except Exception as email_error:

        print("STUDENT CREDENTIAL EMAIL ERROR:", email, str(email_error))

    return {
        "success": True,
        "studentId": student_id,
        "userId": user_id,
        "name": name,
        "email": email,
        "admissionNumber": admission_number,
        "rollNumber": roll_number,
        "emailSent": email_sent,
    }


# =========================================================
# BULK IMPORT ROUTE
# =========================================================


@bulk_students_bp.post("/import")
@token_required(["super_admin"])
def import_bulk_students():

    if "file" not in request.files:

        return {
            "success": False,
            "message": "Excel file is required.",
        }, 400

    uploaded_file = request.files["file"]

    if not uploaded_file.filename:

        return {
            "success": False,
            "message": "No file selected.",
        }, 400

    if not uploaded_file.filename.lower().endswith(".xlsx"):

        return {
            "success": False,
            "message": "Only .xlsx files are supported.",
        }, 400

    try:

        # -------------------------------------------------
        # REVALIDATE THE FILE
        # -------------------------------------------------

        validation_result, status_code = validate_workbook(uploaded_file)

        if status_code != 200:
            return validation_result, status_code

        if not validation_result.get("success"):
            return validation_result, 400

        total_records = validation_result.get("totalRecords", 0)

        valid_records = validation_result.get("validRecords", 0)

        invalid_records = validation_result.get("invalidRecords", 0)

        records = validation_result.get("records", [])

        # -------------------------------------------------
        # EMPTY FILE
        # -------------------------------------------------

        if total_records == 0:

            return {
                "success": False,
                "message": "The Excel file contains no student records.",
            }, 400

        # -------------------------------------------------
        # STOP IF INVALID RECORDS EXIST
        # -------------------------------------------------

        if invalid_records > 0 or valid_records != total_records:

            return {
                "success": False,
                "message": (
                    "Import cancelled. Please correct all invalid "
                    "records and upload the Excel file again."
                ),
                "totalRecords": total_records,
                "validRecords": valid_records,
                "invalidRecords": invalid_records,
                "records": records,
            }, 400

        # -------------------------------------------------
        # DATABASE
        # -------------------------------------------------

        table = get_table(Config.PORTAL_TABLE)

        created_by = request.user.get("user_id")

        imported_students = []
        failed_students = []

        # -------------------------------------------------
        # IMPORT STUDENTS
        # -------------------------------------------------

        for record in records:

            try:

                result = create_bulk_student(
                    table=table,
                    record=record,
                    created_by=created_by,
                )

                result["rowNumber"] = record["rowNumber"]

                imported_students.append(result)

            except ClientError as error:

                error_message = error.response.get("Error", {}).get(
                    "Message", str(error)
                )

                failed_students.append(
                    {
                        "rowNumber": record["rowNumber"],
                        "name": record["name"],
                        "email": record["email"],
                        "message": error_message,
                    }
                )

                print("BULK STUDENT DYNAMODB ERROR:", record["email"], error_message)

            except Exception as error:

                failed_students.append(
                    {
                        "rowNumber": record["rowNumber"],
                        "name": record["name"],
                        "email": record["email"],
                        "message": str(error),
                    }
                )

                print("BULK STUDENT IMPORT ERROR:", record["email"], str(error))

        # -------------------------------------------------
        # SUMMARY
        # -------------------------------------------------

        imported_count = len(imported_students)
        failed_count = len(failed_students)

        if imported_count == total_records:

            message = "All students imported successfully."

        elif imported_count > 0:

            message = "Import completed with some failed student records."

        else:

            message = "Student import failed."

        return {
            "success": imported_count > 0,
            "message": message,
            "totalRecords": total_records,
            "importedRecords": imported_count,
            "failedRecords": failed_count,
            "emailSentCount": sum(
                1 for student in imported_students if student["emailSent"]
            ),
            "emailFailedCount": sum(
                1 for student in imported_students if not student["emailSent"]
            ),
            "students": imported_students,
            "errors": failed_students,
        }, (200 if imported_count > 0 else 500)

    except Exception as error:

        print("\n========== BULK STUDENT IMPORT ERROR ==========")

        print(str(error))

        return {
            "success": False,
            "message": "Unable to import students.",
            "error": str(error),
        }, 500
