import uuid
import csv
import io

from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify, send_file

from boto3.dynamodb.conditions import Attr

from openpyxl import Workbook, load_workbook

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required

# ============================================================
# BLUEPRINT
# ============================================================

default_subjects_bp = Blueprint(
    "default_subjects", __name__, url_prefix="/superadmin/default-subjects"
)


# ============================================================
# CONSTANTS
# ============================================================

VALID_TYPES = {"theory", "practical"}

VALID_CATEGORIES = {"compulsory", "elective"}

VALID_STATUSES = {"active", "inactive"}

VALID_SEMESTERS = set(range(1, 9))

IMPORT_COLUMNS = [
    "code",
    "name",
    "courseId",
    "departmentId",
    "semester",
    "lectureHours",
    "tutorialHours",
    "practicalHours",
    "type",
    "category",
    "status",
    "description",
]

REQUIRED_IMPORT_COLUMNS = ["code", "name", "departmentId", "semester"]

MAX_IMPORT_ROWS = 5000


# ============================================================
# COMMON HELPERS
# ============================================================


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def json_safe(value):

    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, dict):
        return {key: json_safe(item) for key, item in value.items()}

    if isinstance(value, list):
        return [json_safe(item) for item in value]

    return value


def get_profile(table, entity_type, entity_id):

    if not entity_id:
        return None

    response = table.get_item(Key={"PK": f"{entity_type}#{entity_id}", "SK": "PROFILE"})

    return response.get("Item")


def scan_all(table, filter_expression=None):

    items = []
    kwargs = {}

    if filter_expression is not None:
        kwargs["FilterExpression"] = filter_expression

    while True:

        response = table.scan(**kwargs)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        kwargs["ExclusiveStartKey"] = last_key

    return items


def error_response(message, status=400):

    return jsonify({"success": False, "message": message}), status


# ============================================================
# CREDIT CALCULATION
# ============================================================


def parse_non_negative_hours(value, field):

    try:

        number = Decimal(str(value if value is not None else 0))

    except (InvalidOperation, ValueError, TypeError):

        raise ValueError(f"{field} must be a valid number")

    if not number.is_finite() or number < 0:

        raise ValueError(f"{field} must be non-negative")

    if number != number.to_integral_value():

        raise ValueError(f"{field} must be a whole number")

    return number


def calculate_ltp(data):

    lecture = parse_non_negative_hours(
        data.get("lectureHours", data.get("L", 0)), "Lecture hours"
    )

    tutorial = parse_non_negative_hours(
        data.get("tutorialHours", data.get("T", 0)), "Tutorial hours"
    )

    practical = parse_non_negative_hours(
        data.get("practicalHours", data.get("P", 0)), "Practical hours"
    )

    credits = lecture + tutorial + (practical / Decimal("2"))

    return {
        "lectureHours": lecture,
        "tutorialHours": tutorial,
        "practicalHours": practical,
        "ltp": (f"{int(lecture)}-" f"{int(tutorial)}-" f"{int(practical)}"),
        "credits": credits.quantize(Decimal("0.01")),
    }


# ============================================================
# SUBJECT VALIDATION
# ============================================================


def validate_subject_data(table, data):

    code = str(data.get("code", "")).strip().upper()

    name = str(data.get("name", "")).strip()

    course_id = str(data.get("courseId") or "").strip()

    department_id = str(data.get("departmentId", "")).strip()

    semester = data.get("semester")

    subject_type = str(data.get("type", "theory")).strip().lower()

    category = str(data.get("category", "compulsory")).strip().lower()

    status = str(data.get("status", "active")).strip().lower()

    if not code:
        raise ValueError("Subject code is required")

    if not name:
        raise ValueError("Subject name is required")

    if not department_id:
        raise ValueError("Department is required")

    if semester is None or str(semester).strip() == "":
        raise ValueError("Semester is required")

    try:
        semester = int(semester)

    except (ValueError, TypeError):
        raise ValueError("Invalid semester")

    if semester not in VALID_SEMESTERS:
        raise ValueError("Semester must be between 1 and 8")

    if subject_type not in VALID_TYPES:
        raise ValueError("Subject type must be theory or practical")

    if category not in VALID_CATEGORIES:
        raise ValueError("Subject category must be compulsory or elective")

    if status not in VALID_STATUSES:
        raise ValueError("Status must be active or inactive")

    department = get_profile(table, "DEPARTMENT", department_id)

    if not department:
        raise ValueError("Department not found")

    if course_id:

        course = get_profile(table, "COURSE", course_id)

        if not course:
            raise ValueError("Course not found")

    ltp = calculate_ltp(data)

    return {
        "code": code,
        "name": name,
        "courseId": course_id or None,
        "departmentId": department_id,
        "semester": semester,
        **ltp,
        "type": subject_type,
        "category": category,
        "status": status,
        "description": str(data.get("description", "")).strip(),
    }


# ============================================================
# DUPLICATE VALIDATION
# ============================================================


def find_duplicate(
    table, code, department_id, semester, course_id=None, exclude_id=None
):

    subjects = scan_all(table, Attr("entityType").eq("DEFAULT_SUBJECT"))

    for subject in subjects:

        if exclude_id and subject.get("defaultSubjectId") == exclude_id:
            continue

        same_code = str(subject.get("code", "")).upper() == code.upper()

        same_department = str(subject.get("departmentId", "")) == str(department_id)

        same_semester = int(subject.get("semester", 0)) == int(semester)

        same_course = str(subject.get("courseId") or "") == str(course_id or "")

        if same_code and same_department and same_semester and same_course:
            return subject

    return None


# ============================================================
# LIST DEFAULT SUBJECTS
# GET /superadmin/default-subjects
# ============================================================


@default_subjects_bp.get("")
@token_required(["super_admin"])
def list_default_subjects():

    table = get_portal_table()

    try:

        subjects = scan_all(table, Attr("entityType").eq("DEFAULT_SUBJECT"))

        course_id = request.args.get("courseId")
        department_id = request.args.get("departmentId")
        semester = request.args.get("semester")
        subject_type = request.args.get("type")
        category = request.args.get("category")
        status = request.args.get("status")

        search = request.args.get("search", "").strip().lower()

        if course_id:
            subjects = [
                s
                for s in subjects
                if str(s.get("courseId") or "").strip() in ("", course_id)
            ]

        if department_id:

            subjects = [
                s for s in subjects if str(s.get("departmentId")) == department_id
            ]

        if semester:

            subjects = [s for s in subjects if str(s.get("semester")) == semester]

        if subject_type:

            subjects = [s for s in subjects if s.get("type") == subject_type.lower()]

        if category:

            subjects = [s for s in subjects if s.get("category") == category.lower()]

        if status:

            subjects = [s for s in subjects if s.get("status") == status.lower()]

        if search:

            subjects = [
                s
                for s in subjects
                if (
                    search in str(s.get("name", "")).lower()
                    or search in str(s.get("code", "")).lower()
                )
            ]

        subjects.sort(key=lambda s: (int(s.get("semester", 0)), s.get("code", "")))

        return (
            jsonify(
                {"success": True, "count": len(subjects), "data": json_safe(subjects)}
            ),
            200,
        )

    except Exception as error:

        return error_response(f"Unable to retrieve default subjects: {str(error)}", 500)


# ============================================================
# GET SINGLE DEFAULT SUBJECT
# GET /superadmin/default-subjects/<id>
# ============================================================


@default_subjects_bp.get("/<subject_id>")
@token_required(["super_admin"])
def get_default_subject(subject_id):

    table = get_portal_table()

    subject = get_profile(table, "DEFAULT_SUBJECT", subject_id)

    if not subject:

        return error_response("Default subject not found", 404)

    return jsonify({"success": True, "data": json_safe(subject)}), 200


# ============================================================
# CREATE DEFAULT SUBJECT
# POST /superadmin/default-subjects
# ============================================================


@default_subjects_bp.post("")
@token_required(["super_admin"])
def create_default_subject():

    data = request.get_json(silent=True) or {}

    table = get_portal_table()

    try:

        subject_data = validate_subject_data(table, data)

        duplicate = find_duplicate(
            table,
            subject_data["code"],
            subject_data["departmentId"],
            subject_data["semester"],
            subject_data["courseId"],
        )

        if duplicate:

            return error_response(
                "A default subject with this code already exists "
                "for this course, department and semester",
                409,
            )

        subject_id = str(uuid.uuid4())
        timestamp = now_iso()

        subject = {
            "PK": f"DEFAULT_SUBJECT#{subject_id}",
            "SK": "PROFILE",
            "entityType": "DEFAULT_SUBJECT",
            "defaultSubjectId": subject_id,
            **subject_data,
            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id"),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=subject, ConditionExpression="attribute_not_exists(PK)")

        return (
            jsonify(
                {
                    "success": True,
                    "message": "Default subject created successfully",
                    "data": json_safe(subject),
                }
            ),
            201,
        )

    except ValueError as error:

        return error_response(str(error), 400)

    except Exception as error:

        return error_response(f"Unable to create default subject: {str(error)}", 500)


# ============================================================
# UPDATE DEFAULT SUBJECT
# PUT /superadmin/default-subjects/<id>
# ============================================================


@default_subjects_bp.put("/<subject_id>")
@token_required(["super_admin"])
def update_default_subject(subject_id):

    data = request.get_json(silent=True) or {}

    table = get_portal_table()

    existing = get_profile(table, "DEFAULT_SUBJECT", subject_id)

    if not existing:

        return error_response("Default subject not found", 404)

    try:

        merged_data = {**existing, **data}

        subject_data = validate_subject_data(table, merged_data)

        duplicate = find_duplicate(
            table,
            subject_data["code"],
            subject_data["departmentId"],
            subject_data["semester"],
            subject_data["courseId"],
            exclude_id=subject_id,
        )

        if duplicate:

            return error_response(
                "Another default subject already uses this code "
                "in the same academic context",
                409,
            )

        updated = {
            **existing,
            **subject_data,
            "updatedAt": now_iso(),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=updated)

        return (
            jsonify(
                {
                    "success": True,
                    "message": "Default subject updated successfully",
                    "data": json_safe(updated),
                }
            ),
            200,
        )

    except ValueError as error:

        return error_response(str(error), 400)

    except Exception as error:

        return error_response(f"Unable to update default subject: {str(error)}", 500)


# ============================================================
# DELETE DEFAULT SUBJECT
# DELETE /superadmin/default-subjects/<id>
# ============================================================


@default_subjects_bp.delete("/<subject_id>")
@token_required(["super_admin"])
def delete_default_subject(subject_id):

    table = get_portal_table()

    existing = get_profile(table, "DEFAULT_SUBJECT", subject_id)

    if not existing:

        return error_response("Default subject not found", 404)

    try:

        table.delete_item(
            Key={"PK": f"DEFAULT_SUBJECT#{subject_id}", "SK": "PROFILE"},
            ConditionExpression="attribute_exists(PK)",
        )

        return (
            jsonify(
                {"success": True, "message": "Default subject deleted successfully"}
            ),
            200,
        )

    except Exception as error:

        return error_response(f"Unable to delete default subject: {str(error)}", 500)


# ============================================================
# BULK UPDATE
# PUT /superadmin/default-subjects/bulk-update
# ============================================================


@default_subjects_bp.put("/bulk-update")
@token_required(["super_admin"])
def bulk_update_default_subjects():

    data = request.get_json(silent=True) or {}

    subject_ids = data.get("subjectIds", [])
    updates = data.get("updates", {})

    if not isinstance(subject_ids, list) or not subject_ids:

        return error_response("Select at least one subject")

    if not isinstance(updates, dict) or not updates:

        return error_response("No updates provided")

    allowed_fields = {"status", "category"}

    if not set(updates.keys()).issubset(allowed_fields):

        return error_response("Unsupported bulk update fields")

    if "status" in updates and updates["status"] not in VALID_STATUSES:

        return error_response("Invalid status")

    if "category" in updates and updates["category"] not in VALID_CATEGORIES:

        return error_response("Invalid category")

    table = get_portal_table()

    updated_count = 0
    skipped_count = 0

    for subject_id in set(map(str, subject_ids)):

        existing = get_profile(table, "DEFAULT_SUBJECT", subject_id)

        if not existing:

            skipped_count += 1
            continue

        updated = {
            **existing,
            **updates,
            "updatedAt": now_iso(),
            "updatedBy": request.user.get("user_id"),
        }

        table.put_item(Item=updated)

        updated_count += 1

    return (
        jsonify(
            {
                "success": True,
                "message": "Bulk update completed",
                "updated": updated_count,
                "skipped": skipped_count,
            }
        ),
        200,
    )


# ============================================================
# BULK DELETE
# POST /superadmin/default-subjects/bulk-delete
# ============================================================


@default_subjects_bp.post("/bulk-delete")
@token_required(["super_admin"])
def bulk_delete_default_subjects():

    data = request.get_json(silent=True) or {}

    subject_ids = data.get("subjectIds", [])

    if not isinstance(subject_ids, list) or not subject_ids:

        return error_response("Select at least one subject")

    table = get_portal_table()

    deleted = 0
    skipped = 0

    for subject_id in set(map(str, subject_ids)):

        existing = get_profile(table, "DEFAULT_SUBJECT", subject_id)

        if not existing:

            skipped += 1
            continue

        table.delete_item(Key={"PK": f"DEFAULT_SUBJECT#{subject_id}", "SK": "PROFILE"})

        deleted += 1

    return (
        jsonify(
            {
                "success": True,
                "message": "Bulk deletion completed",
                "deleted": deleted,
                "skipped": skipped,
            }
        ),
        200,
    )


# ============================================================
# IMPORT / EXPORT HELPERS
# ============================================================


def normalize_import_value(value):

    if value is None:
        return ""

    if isinstance(value, float) and value.is_integer():
        return str(int(value))

    return str(value).strip()


def read_subject_import_file(file):

    filename = (file.filename or "").lower()

    file_content = file.read()

    if not file_content:
        raise ValueError("Uploaded file is empty")

    rows = []

    if filename.endswith(".csv"):

        try:
            content = file_content.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise ValueError("CSV must use UTF-8 encoding")

        reader = csv.DictReader(io.StringIO(content))

        if not reader.fieldnames:
            raise ValueError("CSV header row is missing")

        headers = [
            str(header).strip() if header else "" for header in reader.fieldnames
        ]

        for row in reader:

            normalized = {
                str(key).strip(): normalize_import_value(value)
                for key, value in row.items()
                if key is not None
            }

            rows.append(normalized)

    elif filename.endswith(".xlsx"):

        try:

            workbook = load_workbook(
                io.BytesIO(file_content), read_only=True, data_only=True
            )

        except Exception:

            raise ValueError("Invalid Excel file")

        worksheet = workbook.active

        header_values = next(
            worksheet.iter_rows(min_row=1, max_row=1, values_only=True), None
        )

        if not header_values:

            workbook.close()
            raise ValueError("Excel header row is missing")

        headers = [
            str(value).strip() if value is not None else "" for value in header_values
        ]

        for values in worksheet.iter_rows(min_row=2, values_only=True):

            if not any(value is not None for value in values):
                continue

            row = {}

            for index, header in enumerate(headers):

                if not header:
                    continue

                value = values[index] if index < len(values) else None

                row[header] = normalize_import_value(value)

            rows.append(row)

        workbook.close()

    else:

        raise ValueError("Only CSV and XLSX files are supported")

    if len(rows) > MAX_IMPORT_ROWS:

        raise ValueError(f"Maximum import limit is {MAX_IMPORT_ROWS} rows")

    return headers, rows


def validate_import_headers(headers):

    normalized_headers = {str(header).strip() for header in headers if header}

    missing = [
        column for column in REQUIRED_IMPORT_COLUMNS if column not in normalized_headers
    ]

    if missing:

        raise ValueError("Missing required columns: " + ", ".join(missing))

    unknown = [column for column in normalized_headers if column not in IMPORT_COLUMNS]

    if unknown:

        raise ValueError("Unsupported columns: " + ", ".join(unknown))


def validate_import_rows(table, rows):

    results = []

    seen_codes = set()

    valid_count = 0
    invalid_count = 0
    duplicate_count = 0
    skipped_count = 0

    for index, row in enumerate(rows, start=2):

        if not any(str(value).strip() for value in row.values()):

            skipped_count += 1
            continue

        errors = []

        code = str(row.get("code", "")).strip().upper()

        if not code:

            errors.append("Subject code is required")

        duplicate_key = (
            code,
            str(row.get("courseId", "")).strip(),
            str(row.get("departmentId", "")).strip(),
            str(row.get("semester", "")).strip(),
        )

        if code and duplicate_key in seen_codes:

            errors.append("Duplicate subject in uploaded file")

        if code:
            seen_codes.add(duplicate_key)

        subject_data = None

        if not errors:

            try:

                subject_data = validate_subject_data(table, row)

                duplicate = find_duplicate(
                    table,
                    subject_data["code"],
                    subject_data["departmentId"],
                    subject_data["semester"],
                    subject_data["courseId"],
                )

                if duplicate:

                    errors.append("Subject already exists in Default Subject Library")

            except ValueError as error:

                errors.append(str(error))

            except Exception as error:

                errors.append(f"Validation error: {str(error)}")

        if errors:

            is_duplicate = any(
                "duplicate" in error.lower() or "already exists" in error.lower()
                for error in errors
            )

            if is_duplicate:
                duplicate_count += 1
            else:
                invalid_count += 1

            results.append(
                {
                    "row": index,
                    "code": code,
                    "name": row.get("name", ""),
                    "status": ("duplicate" if is_duplicate else "invalid"),
                    "errors": errors,
                }
            )

            continue

        valid_count += 1

        results.append(
            {
                "row": index,
                "code": subject_data["code"],
                "name": subject_data["name"],
                "status": "valid",
                "errors": [],
                "subject": subject_data,
            }
        )

    return {
        "results": results,
        "validCount": valid_count,
        "invalidCount": invalid_count,
        "duplicateCount": duplicate_count,
        "skippedCount": skipped_count,
    }


# ============================================================
# DOWNLOAD IMPORT TEMPLATE
# GET /import/template
# ============================================================


@default_subjects_bp.get("/import/template")
@token_required(["super_admin"])
def download_default_subject_template():

    workbook = Workbook()

    worksheet = workbook.active
    worksheet.title = "Default Subjects"

    worksheet.append(IMPORT_COLUMNS)

    worksheet.append(
        [
            "CSE101",
            "Programming Fundamentals",
            "",
            "YOUR_DEPARTMENT_ID",
            1,
            3,
            0,
            2,
            "theory",
            "compulsory",
            "active",
            "Introduction to programming",
        ]
    )

    for column in worksheet.columns:

        max_length = max(len(str(cell.value or "")) for cell in column)

        worksheet.column_dimensions[column[0].column_letter].width = min(
            max_length + 3, 35
        )

    output = io.BytesIO()

    workbook.save(output)
    output.seek(0)

    return send_file(
        output,
        as_attachment=True,
        download_name="Acadlyx_Default_Subject_Template.xlsx",
        mimetype=(
            "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
        ),
    )


# ============================================================
# IMPORT PREVIEW
# POST /import/preview
# ============================================================


@default_subjects_bp.post("/import/preview")
@token_required(["super_admin"])
def preview_default_subject_import():

    file = request.files.get("file")

    if not file:

        return error_response("Please upload a file")

    table = get_portal_table()

    try:

        headers, rows = read_subject_import_file(file)

        validate_import_headers(headers)

        if not rows:

            return error_response("No subject records found")

        validation = validate_import_rows(table, rows)

        return (
            jsonify(
                {
                    "success": True,
                    "message": "Import validation completed",
                    "summary": {
                        "totalRows": len(rows),
                        "valid": validation["validCount"],
                        "invalid": validation["invalidCount"],
                        "duplicates": validation["duplicateCount"],
                        "skipped": validation["skippedCount"],
                    },
                    "data": validation["results"],
                }
            ),
            200,
        )

    except ValueError as error:

        return error_response(str(error))

    except Exception as error:

        return error_response(f"Import preview failed: {str(error)}", 500)


# ============================================================
# CONFIRMED IMPORT
# POST /import
# ============================================================


@default_subjects_bp.post("/import")
@token_required(["super_admin"])
def import_default_subjects():

    file = request.files.get("file")

    if not file:

        return error_response("Please upload a file")

    table = get_portal_table()

    try:

        headers, rows = read_subject_import_file(file)

        validate_import_headers(headers)

        if not rows:

            return error_response("No subject records found")

        validation = validate_import_rows(table, rows)

        imported = 0
        failed = 0

        imported_records = []
        failed_records = []

        for result in validation["results"]:

            if result["status"] != "valid":
                continue

            subject_data = result["subject"]

            subject_id = str(uuid.uuid4())
            timestamp = now_iso()

            subject = {
                "PK": f"DEFAULT_SUBJECT#{subject_id}",
                "SK": "PROFILE",
                "entityType": "DEFAULT_SUBJECT",
                "defaultSubjectId": subject_id,
                **subject_data,
                "createdAt": timestamp,
                "updatedAt": timestamp,
                "createdBy": request.user.get("user_id"),
                "updatedBy": request.user.get("user_id"),
            }

            try:

                table.put_item(
                    Item=subject, ConditionExpression="attribute_not_exists(PK)"
                )

                imported += 1

                imported_records.append(
                    {
                        "row": result["row"],
                        "code": subject_data["code"],
                        "name": subject_data["name"],
                    }
                )

            except Exception as error:

                failed += 1

                failed_records.append(
                    {
                        "row": result["row"],
                        "code": subject_data["code"],
                        "error": str(error),
                    }
                )

        return (
            jsonify(
                {
                    "success": True,
                    "message": "Import process completed",
                    "summary": {
                        "totalRows": len(rows),
                        "imported": imported,
                        "failed": failed,
                        "skipped": validation["skippedCount"],
                        "duplicates": validation["duplicateCount"],
                        "invalid": validation["invalidCount"],
                    },
                    "importedRecords": imported_records,
                    "failedRecords": failed_records,
                }
            ),
            200,
        )

    except ValueError as error:

        return error_response(str(error))

    except Exception as error:

        return error_response(f"Import failed: {str(error)}", 500)


# ============================================================
# EXPORT FILE HELPER
# ============================================================


def build_export_file(subjects, file_format):

    output = io.BytesIO()

    if file_format == "csv":

        text_output = io.StringIO()

        writer = csv.DictWriter(text_output, fieldnames=IMPORT_COLUMNS)

        writer.writeheader()

        for subject in subjects:

            writer.writerow(
                {
                    field: (
                        str(subject.get(field, ""))
                        if subject.get(field) is not None
                        else ""
                    )
                    for field in IMPORT_COLUMNS
                }
            )

        output.write(text_output.getvalue().encode("utf-8-sig"))

        output.seek(0)

        return (output, "text/csv", "Acadlyx_Default_Subjects.csv")

    workbook = Workbook()

    worksheet = workbook.active
    worksheet.title = "Default Subjects"

    worksheet.append(IMPORT_COLUMNS)

    for subject in subjects:

        worksheet.append(
            [
                (str(subject.get(field, "")) if subject.get(field) is not None else "")
                for field in IMPORT_COLUMNS
            ]
        )

    for column in worksheet.columns:

        max_length = max(len(str(cell.value or "")) for cell in column)

        worksheet.column_dimensions[column[0].column_letter].width = min(
            max_length + 3, 35
        )

    workbook.save(output)
    output.seek(0)

    return (
        output,
        ("application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"),
        "Acadlyx_Default_Subjects.xlsx",
    )


# ============================================================
# EXPORT DEFAULT SUBJECTS
# GET /export
# ============================================================


@default_subjects_bp.get("/export")
@token_required(["super_admin"])
def export_default_subjects():

    table = get_portal_table()

    try:

        subjects = scan_all(table, Attr("entityType").eq("DEFAULT_SUBJECT"))

        course_id = request.args.get("courseId")
        department_id = request.args.get("departmentId")
        semester = request.args.get("semester")
        subject_type = request.args.get("type")
        category = request.args.get("category")
        status = request.args.get("status")

        search = request.args.get("search", "").strip().lower()

        if course_id:

            subjects = [
                s for s in subjects if str(s.get("courseId") or "") == course_id
            ]

        if department_id:

            subjects = [
                s for s in subjects if str(s.get("departmentId")) == department_id
            ]

        if semester:

            subjects = [s for s in subjects if str(s.get("semester")) == semester]

        if subject_type:

            subjects = [s for s in subjects if s.get("type") == subject_type.lower()]

        if category:

            subjects = [s for s in subjects if s.get("category") == category.lower()]

        if status:

            subjects = [s for s in subjects if s.get("status") == status.lower()]

        if search:

            subjects = [
                s
                for s in subjects
                if (
                    search in str(s.get("name", "")).lower()
                    or search in str(s.get("code", "")).lower()
                )
            ]

        subjects.sort(key=lambda s: (int(s.get("semester", 0)), s.get("code", "")))

        file_format = request.args.get("format", "xlsx").lower()

        if file_format not in {"xlsx", "csv"}:

            return error_response("Format must be xlsx or csv")

        output, mimetype, filename = build_export_file(subjects, file_format)

        return send_file(
            output, as_attachment=True, download_name=filename, mimetype=mimetype
        )

    except Exception as error:

        return error_response(f"Export failed: {str(error)}", 500)


# ============================================================
# EXPORT SELECTED SUBJECTS
# POST /export/selected
# ============================================================


@default_subjects_bp.post("/export/selected")
@token_required(["super_admin"])
def export_selected_default_subjects():

    data = request.get_json(silent=True) or {}

    subject_ids = data.get("subjectIds", [])

    file_format = str(data.get("format", "xlsx")).lower()

    if not isinstance(subject_ids, list) or not subject_ids:

        return error_response("Select at least one subject")

    if file_format not in {"xlsx", "csv"}:

        return error_response("Format must be xlsx or csv")

    table = get_portal_table()

    subjects = []

    for subject_id in set(map(str, subject_ids)):

        subject = get_profile(table, "DEFAULT_SUBJECT", subject_id)

        if subject:
            subjects.append(subject)

    if not subjects:

        return error_response("No matching subjects found", 404)

    output, mimetype, filename = build_export_file(subjects, file_format)

    return send_file(
        output, as_attachment=True, download_name=filename, mimetype=mimetype
    )
