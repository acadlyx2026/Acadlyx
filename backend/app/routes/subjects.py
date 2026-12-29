import uuid
import csv
import io

from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone

from flask import Blueprint, request, Response, send_file

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required

subject_bp = Blueprint("subject", __name__, url_prefix="/superadmin/subjects")


# ============================================================
# CONSTANTS
# ============================================================

ALLOWED_SUBJECT_TYPES = {"theory", "practical"}
ALLOWED_STATUS = {"active", "inactive"}


# ============================================================
# COMMON HELPERS
# ============================================================


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_item(table, entity_type, item_id):
    response = table.get_item(Key={"PK": f"{entity_type}#{item_id}", "SK": "PROFILE"})

    return response.get("Item")


def _dynamodb_safe_ltp(ltp_values):
    """Return L-T-P values with DynamoDB-compatible Decimal credits."""
    values = dict(ltp_values)
    values["credits"] = Decimal(str(values.get("credits", 0)))
    return values


def _json_safe(value):
    """Convert DynamoDB Decimal values to JSON-compatible numbers."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, dict):
        return {key: _json_safe(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_json_safe(item) for item in value]
    return value


def validate_subject_type(value, default="theory"):
    subject_type = str(value or default).strip().lower()

    if subject_type not in ALLOWED_SUBJECT_TYPES:
        raise ValueError("Subject type must be theory or practical")

    return subject_type


def validate_subject_status(value):
    status = str(value or "").strip().lower()

    if status not in ALLOWED_STATUS:
        raise ValueError("Status must be active or inactive")

    return status


# ============================================================
# L-T-P AND CREDIT CALCULATION
# ============================================================


def _read_ltp(data, fallback=None):
    """
    Calculate credits using:

    Credits = Lecture + Tutorial + (Practical / 2)
    """

    fallback = fallback or {}

    aliases = {
        "lectureHours": ("lectureHours", "lecture", "L", "l"),
        "tutorialHours": ("tutorialHours", "tutorial", "T", "t"),
        "practicalHours": ("practicalHours", "practical", "P", "p"),
    }

    values = {}

    for field, keys in aliases.items():

        raw = next((data[k] for k in keys if k in data), None)

        if raw is None:
            raw = fallback.get(field, 0)

        try:
            number = float(raw or 0)

        except (TypeError, ValueError):
            raise ValueError(f"{field} must be a valid non-negative number")

        if number < 0 or not number.is_integer():
            raise ValueError(f"{field} must be a non-negative whole number")

        values[field] = int(number)

    lecture = values["lectureHours"]
    tutorial = values["tutorialHours"]
    practical = values["practicalHours"]

    values["ltp"] = f"{lecture}-{tutorial}-{practical}"

    values["credits"] = round(lecture + tutorial + (practical / 2), 2)

    return values


# ============================================================
# RELATIONSHIP VALIDATION
# ============================================================


def validate_relationships(table, department_id, academic_year_id, semester_id):

    department = get_item(table, "DEPARTMENT", department_id)

    if not department:
        return "Department not found"

    academic_year = get_item(table, "ACADEMIC_YEAR", academic_year_id)

    if not academic_year:
        return "Academic year not found"

    semester = get_item(table, "SEMESTER", semester_id)

    if not semester:
        return "Semester not found"

    if str(semester.get("academicYearId")) != str(academic_year_id):
        return "Semester does not belong to " "the selected academic year"

    return None


# ============================================================
# CREATE SUBJECT
# POST /superadmin/subjects
# ============================================================


@subject_bp.post("")
@token_required(["super_admin"])
def create_subject():

    data = request.get_json(silent=True) or {}

    code = str(data.get("code", "")).strip().upper()
    name = str(data.get("name", "")).strip()

    department_id = str(data.get("departmentId", "")).strip()

    academic_year_id = str(data.get("academicYearId", "")).strip()

    semester_id = str(data.get("semesterId", "")).strip()

    if not code:
        return {"success": False, "message": "Subject code is required"}, 400

    if not name:
        return {"success": False, "message": "Subject name is required"}, 400

    if not department_id or not academic_year_id or not semester_id:
        return {
            "success": False,
            "message": ("Department, academic year and semester are required"),
        }, 400

    try:
        subject_type = validate_subject_type(data.get("type", "theory"))

        ltp_values = _read_ltp(data)

    except ValueError as error:
        return {"success": False, "message": str(error)}, 400

    table = get_portal_table()

    relationship_error = validate_relationships(
        table, department_id, academic_year_id, semester_id
    )

    if relationship_error:
        return {"success": False, "message": relationship_error}, 400

    # Check duplicate subject code.
    response = table.scan(
        FilterExpression=("entityType = :entityType AND #code = :code"),
        ExpressionAttributeNames={"#code": "code"},
        ExpressionAttributeValues={":entityType": "SUBJECT", ":code": code},
    )

    if response.get("Items"):
        return {
            "success": False,
            "message": "A subject with this code already exists",
        }, 409

    subject_id = str(uuid.uuid4())
    now = now_iso()

    subject = {
        "PK": f"SUBJECT#{subject_id}",
        "SK": "PROFILE",
        "entityType": "SUBJECT",
        "subjectId": subject_id,
        "code": code,
        "name": name,
        "departmentId": department_id,
        "semesterId": semester_id,
        "academicYearId": academic_year_id,
        **_dynamodb_safe_ltp(ltp_values),
        "type": subject_type,
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
        "createdBy": request.user.get("user_id"),
        "updatedBy": request.user.get("user_id"),
    }

    table.put_item(Item=subject)

    return {
        "success": True,
        "message": "Subject created successfully",
        "data": _json_safe(subject),
    }, 201


# ============================================================
# DEFAULT SUBJECT LIBRARY GENERATION
# POST /superadmin/subjects/generate-from-defaults
# Category is intentionally kept out of actual SUBJECT records.
# It is retained only in generation history for registration mapping.
# ============================================================


def _scan_all_items(table, filter_expression=None):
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


def _semester_number(record):
    value = record.get(
        "semesterNumber",
        record.get("semester_number", record.get("semester", record.get("number"))),
    )
    try:
        number = int(value)
        return number if 1 <= number <= 8 else None
    except (TypeError, ValueError):
        label = str(
            record.get(
                "semesterName", record.get("semester_name", record.get("name", ""))
            )
        )
        import re

        match = re.search(r"(?:semester|sem)\s*(\d+)", label, re.I) or re.match(
            r"^(\d+)$", label.strip()
        )
        return int(match.group(1)) if match and 1 <= int(match.group(1)) <= 8 else None


def _generation_ltp(item):
    def read(keys):
        raw = next(
            (item[key] for key in keys if key in item and item[key] is not None), 0
        )
        try:
            number = Decimal(str(raw or 0))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(f"Invalid L-T-P value: {raw}")
        if number < 0 or number != number.to_integral_value():
            raise ValueError("L-T-P hours must be non-negative whole numbers")
        return int(number)

    lecture = read(("lectureHours", "lecture", "L", "l"))
    tutorial = read(("tutorialHours", "tutorial", "T", "t"))
    practical = read(("practicalHours", "practical", "P", "p"))
    credits = Decimal(lecture) + Decimal(tutorial) + (Decimal(practical) / Decimal(2))
    return {
        "lectureHours": lecture,
        "tutorialHours": tutorial,
        "practicalHours": practical,
        "ltp": f"{lecture}-{tutorial}-{practical}",
        "credits": credits,
    }


@subject_bp.post("/generate-from-defaults")
@token_required(["super_admin"])
def generate_subjects_from_defaults():
    data = request.get_json(silent=True) or {}
    course_id = str(data.get("courseId", "")).strip()
    department_id = str(data.get("departmentId", "")).strip()
    academic_year_id = str(data.get("academicYearId", "")).strip()
    semester_numbers = data.get("semesters", [])
    if not course_id or not department_id or not academic_year_id:
        return {
            "success": False,
            "message": "Course, department and academic year are required.",
        }, 400
    if not isinstance(semester_numbers, list) or not semester_numbers:
        return {"success": False, "message": "Select at least one semester."}, 400
    try:
        semester_numbers = sorted({int(value) for value in semester_numbers})
    except (TypeError, ValueError):
        return {
            "success": False,
            "message": "Semester values must be numbers from 1 to 8.",
        }, 400
    if any(number < 1 or number > 8 for number in semester_numbers):
        return {
            "success": False,
            "message": "Semester values must be between 1 and 8.",
        }, 400

    table = get_portal_table()
    library = _scan_all_items(table)

    def library_semester(item):
        try:
            return int(item.get("semester", 0) or 0)
        except (TypeError, ValueError):
            return None

    library = [
        item
        for item in library
        if item.get("entityType") == "DEFAULT_SUBJECT"
        and str(item.get("courseId") or "").strip() in ("", course_id)
        and str(item.get("departmentId", "")) == department_id
        and str(item.get("status", "active")).lower() == "active"
        and library_semester(item) in semester_numbers
    ]
    semesters = _scan_all_items(table)
    semester_records = [
        item
        for item in semesters
        if item.get("entityType") == "SEMESTER"
        and str(item.get("academicYearId", "")) == academic_year_id
    ]
    semester_map = {
        _semester_number(item): item
        for item in semester_records
        if _semester_number(item)
    }
    existing_subjects = [
        item for item in _scan_all_items(table) if item.get("entityType") == "SUBJECT"
    ]
    timestamp = now_iso()
    created, updated, skipped, invalid, failed = [], [], [], [], []
    history_rows = []

    for template in library:
        code = str(template.get("code", "")).strip().upper()
        name = str(template.get("name", "")).strip()
        number = int(template.get("semester", 0) or 0)
        semester = semester_map.get(number)
        category = str(template.get("category", "compulsory")).strip().lower()
        if (
            not code
            or not name
            or category not in {"compulsory", "elective"}
            or not semester
        ):
            reason = "Missing code/name, invalid library category, or semester not found for selected academic year."
            invalid.append(
                {"code": code, "name": name, "semester": number, "reason": reason}
            )
            history_rows.append(
                {
                    "code": code,
                    "semester": number,
                    "category": category,
                    "status": "invalid",
                    "reason": reason,
                }
            )
            continue
        semester_id = str(
            semester.get(
                "semesterId", semester.get("semester_id", semester.get("id", ""))
            )
        )
        if not semester_id:
            invalid.append(
                {
                    "code": code,
                    "name": name,
                    "semester": number,
                    "reason": "Semester record has no ID.",
                }
            )
            continue
        try:
            # Read and validate the authoritative L-T-P values from the library.
            ltp = _generation_ltp(template)
            if not any(
                (ltp["lectureHours"], ltp["tutorialHours"], ltp["practicalHours"])
            ):
                raise ValueError(
                    "Default subject has no lecture, tutorial or practical hours. "
                    "Configure its L-T-P values in the Default Subject Library."
                )

            duplicate = next(
                (
                    subject
                    for subject in existing_subjects
                    if str(subject.get("code", "")).strip().upper() == code
                    and str(subject.get("departmentId", "")) == department_id
                    and str(subject.get("academicYearId", "")) == academic_year_id
                    and str(subject.get("semesterId", "")) == semester_id
                ),
                None,
            )

            if duplicate:
                subject_id = duplicate.get("subjectId")
                if not subject_id:
                    raise ValueError("Existing subject record has no subjectId.")

                # Backfill only missing L-T-P attributes. Never overwrite configured hours.
                update_values = {}
                hour_fields = ("lectureHours", "tutorialHours", "practicalHours")
                final_hours = {}
                for field in hour_fields:
                    current = duplicate.get(field)
                    if current is None:
                        update_values[field] = ltp[field]
                        final_hours[field] = ltp[field]
                    else:
                        try:
                            final_hours[field] = int(Decimal(str(current)))
                        except (InvalidOperation, TypeError, ValueError):
                            raise ValueError(
                                f"Existing {field} value is invalid: {current}"
                            )

                derived_ltp = (
                    f"{final_hours['lectureHours']}-"
                    f"{final_hours['tutorialHours']}-"
                    f"{final_hours['practicalHours']}"
                )
                if not duplicate.get("ltp"):
                    update_values["ltp"] = derived_ltp

                if duplicate.get("credits") is None:
                    update_values["credits"] = (
                        Decimal(final_hours["lectureHours"])
                        + Decimal(final_hours["tutorialHours"])
                        + Decimal(final_hours["practicalHours"]) / Decimal(2)
                    )

                if update_values:
                    update_values["updatedAt"] = timestamp
                    update_values["updatedBy"] = request.user.get("user_id")
                    expression_names = {}
                    expression_values = {}
                    update_parts = []
                    for index, (field, value) in enumerate(update_values.items()):
                        name_key = f"#field{index}"
                        value_key = f":value{index}"
                        expression_names[name_key] = field
                        expression_values[value_key] = value
                        update_parts.append(f"{name_key} = {value_key}")

                    response = table.update_item(
                        Key={"PK": f"SUBJECT#{subject_id}", "SK": "PROFILE"},
                        UpdateExpression="SET " + ", ".join(update_parts),
                        ExpressionAttributeNames=expression_names,
                        ExpressionAttributeValues=expression_values,
                        ReturnValues="ALL_NEW",
                    )
                    duplicate.update(response.get("Attributes", {}))
                    updated.append(
                        {
                            "code": code,
                            "name": name,
                            "semester": number,
                            "subjectId": subject_id,
                        }
                    )
                    history_rows.append(
                        {
                            "code": code,
                            "semester": number,
                            "category": category,
                            "status": "updated",
                            "subjectId": subject_id,
                        }
                    )
                else:
                    skipped.append(
                        {
                            "code": code,
                            "name": name,
                            "semester": number,
                            "subjectId": subject_id,
                        }
                    )
                    history_rows.append(
                        {
                            "code": code,
                            "semester": number,
                            "category": category,
                            "status": "skipped",
                            "subjectId": subject_id,
                        }
                    )
                continue

            subject_id = str(uuid.uuid4())
            subject = {
                "PK": f"SUBJECT#{subject_id}",
                "SK": "PROFILE",
                "entityType": "SUBJECT",
                "subjectId": subject_id,
                "code": code,
                "name": name,
                "departmentId": department_id,
                "semesterId": semester_id,
                "academicYearId": academic_year_id,
                **ltp,
                "type": validate_subject_type(template.get("type", "theory")),
                "status": "active",
                "createdAt": timestamp,
                "updatedAt": timestamp,
                "createdBy": request.user.get("user_id"),
                "updatedBy": request.user.get("user_id"),
            }
            table.put_item(Item=subject, ConditionExpression="attribute_not_exists(PK)")
            existing_subjects.append(subject)
            created.append(
                {
                    "code": code,
                    "name": name,
                    "semester": number,
                    "subjectId": subject_id,
                }
            )
            history_rows.append(
                {
                    "code": code,
                    "semester": number,
                    "category": category,
                    "status": "created",
                    "subjectId": subject_id,
                }
            )
        except Exception as error:
            failed.append(
                {"code": code, "name": name, "semester": number, "reason": str(error)}
            )
            history_rows.append(
                {
                    "code": code,
                    "semester": number,
                    "category": category,
                    "status": "failed",
                    "reason": str(error),
                }
            )

    history_id = str(uuid.uuid4())
    history = {
        "PK": f"SUBJECT_GENERATION_HISTORY#{history_id}",
        "SK": "PROFILE",
        "entityType": "SUBJECT_GENERATION_HISTORY",
        "generationId": history_id,
        "courseId": course_id,
        "departmentId": department_id,
        "academicYearId": academic_year_id,
        "semesters": semester_numbers,
        "createdCount": len(created),
        "updatedCount": len(updated),
        "skippedCount": len(skipped),
        "invalidCount": len(invalid),
        "failedCount": len(failed),
        "results": history_rows,
        "createdAt": timestamp,
        "createdBy": request.user.get("user_id"),
    }
    table.put_item(Item=history, ConditionExpression="attribute_not_exists(PK)")
    return {
        "success": True,
        "message": "Subject generation completed.",
        "summary": {
            "total": len(library),
            "created": len(created),
            "updated": len(updated),
            "skipped": len(skipped),
            "invalid": len(invalid),
            "failed": len(failed),
        },
        "created": created,
        "updated": updated,
        "skipped": skipped,
        "invalid": invalid,
        "failed": failed,
        "generationId": history_id,
    }, 200


@subject_bp.get("/generation-history")
@token_required(["super_admin"])
def get_subject_generation_history():
    table = get_portal_table()
    history = [
        item
        for item in _scan_all_items(table)
        if item.get("entityType") == "SUBJECT_GENERATION_HISTORY"
    ]
    history.sort(key=lambda item: item.get("createdAt", ""), reverse=True)
    return {"success": True, "data": _json_safe(history)}, 200


# ============================================================
# GET ALL SUBJECTS
# GET /superadmin/subjects
# ============================================================


@subject_bp.get("")
@token_required(["super_admin"])
def get_subjects():

    table = get_portal_table()

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": "SUBJECT"},
    )

    return {"success": True, "data": _json_safe(response.get("Items", []))}, 200


# ============================================================
# GET SINGLE SUBJECT
# GET /superadmin/subjects/<subject_id>
# ============================================================


@subject_bp.get("/<subject_id>")
@token_required(["super_admin"])
def get_subject(subject_id):

    table = get_portal_table()

    subject = get_item(table, "SUBJECT", subject_id)

    if not subject:
        return {"success": False, "message": "Subject not found"}, 404

    return {"success": True, "data": _json_safe(subject)}, 200


# ============================================================
# UPDATE SUBJECT
# PUT /superadmin/subjects/<subject_id>
# ============================================================


@subject_bp.put("/<subject_id>")
@token_required(["super_admin"])
def update_subject(subject_id):

    data = request.get_json(silent=True) or {}

    table = get_portal_table()

    existing = get_item(table, "SUBJECT", subject_id)

    if not existing:
        return {"success": False, "message": "Subject not found"}, 404

    allowed_fields = [
        "code",
        "name",
        "departmentId",
        "semesterId",
        "academicYearId",
        "type",
        "lectureHours",
        "tutorialHours",
        "practicalHours",
        "ltp",
        "credits",
    ]

    try:
        ltp_values = _read_ltp(data, existing)

    except ValueError as error:
        return {"success": False, "message": str(error)}, 400

    data = dict(data)

    # Keep L-T-P and credits synchronized.
    data.update(ltp_values)

    if "type" in data:
        try:
            data["type"] = validate_subject_type(data["type"])

        except ValueError as error:
            return {"success": False, "message": str(error)}, 400

    update_parts = []
    expression_names = {}
    expression_values = {}

    for field in allowed_fields:

        if field not in data:
            continue

        value = data[field]

        if field == "code":
            value = str(value).strip().upper()

        elif field in ["name", "departmentId", "semesterId", "academicYearId"]:
            value = str(value).strip()

        if value is None or (isinstance(value, str) and not value.strip()):
            if field != "credits":
                return {"success": False, "message": f"{field} cannot be empty"}, 400

        placeholder_name = f"#{field}"
        placeholder_value = f":{field}"

        update_parts.append(f"{placeholder_name} = {placeholder_value}")

        expression_names[placeholder_name] = field
        if field == "credits":
            value = Decimal(str(value))
        expression_values[placeholder_value] = value

    if not update_parts:
        return {"success": False, "message": "No valid fields provided for update"}, 400

    # Check duplicate subject code.
    if "code" in data:

        new_code = str(data["code"]).strip().upper()

        response = table.scan(
            FilterExpression=("entityType = :entityType AND #code = :code"),
            ExpressionAttributeNames={"#code": "code"},
            ExpressionAttributeValues={":entityType": "SUBJECT", ":code": new_code},
        )

        for item in response.get("Items", []):

            if item.get("subjectId") != subject_id:
                return {
                    "success": False,
                    "message": ("A subject with this code already exists"),
                }, 409

    # Validate final relationship values.
    department_id = data.get("departmentId", existing.get("departmentId"))

    academic_year_id = data.get("academicYearId", existing.get("academicYearId"))

    semester_id = data.get("semesterId", existing.get("semesterId"))

    relationship_error = validate_relationships(
        table,
        str(department_id).strip(),
        str(academic_year_id).strip(),
        str(semester_id).strip(),
    )

    if relationship_error:
        return {"success": False, "message": relationship_error}, 400

    now = now_iso()

    update_parts.append("#updatedAt = :updatedAt")

    expression_names["#updatedAt"] = "updatedAt"
    expression_values[":updatedAt"] = now

    update_parts.append("#updatedBy = :updatedBy")

    expression_names["#updatedBy"] = "updatedBy"
    expression_values[":updatedBy"] = request.user.get("user_id")

    response = table.update_item(
        Key={"PK": f"SUBJECT#{subject_id}", "SK": "PROFILE"},
        UpdateExpression="SET " + ", ".join(update_parts),
        ExpressionAttributeNames=expression_names,
        ExpressionAttributeValues=expression_values,
        ReturnValues="ALL_NEW",
    )

    return {
        "success": True,
        "message": "Subject updated successfully",
        "data": _json_safe(response.get("Attributes")),
    }, 200


# ============================================================
# UPDATE SUBJECT STATUS
# PUT /superadmin/subjects/<subject_id>/status
# ============================================================


@subject_bp.put("/<subject_id>/status")
@token_required(["super_admin"])
def update_subject_status(subject_id):

    data = request.get_json(silent=True) or {}

    try:
        status = validate_subject_status(data.get("status"))

    except ValueError as error:
        return {"success": False, "message": str(error)}, 400

    table = get_portal_table()

    subject = get_item(table, "SUBJECT", subject_id)

    if not subject:
        return {"success": False, "message": "Subject not found"}, 404

    response = table.update_item(
        Key={"PK": f"SUBJECT#{subject_id}", "SK": "PROFILE"},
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
            ":updatedAt": now_iso(),
            ":updatedBy": request.user.get("user_id"),
        },
        ReturnValues="ALL_NEW",
    )

    return {
        "success": True,
        "message": "Subject status updated successfully",
        "data": response.get("Attributes"),
    }, 200


# ============================================================
# SUBJECT BULK IMPORT HELPERS
# ============================================================


def _get_entities(table, entity_type):

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": entity_type},
    )

    return response.get("Items", [])


def _parse_subject_upload(file):

    filename = (file.filename or "").lower()

    # CSV file.
    if filename.endswith(".csv"):

        text = file.stream.read().decode("utf-8-sig")

        return list(csv.DictReader(io.StringIO(text)))

    # Excel file.
    if filename.endswith(".xlsx"):

        try:
            from openpyxl import load_workbook

        except ImportError:
            raise ValueError(
                "Excel import requires openpyxl. "
                "Install it with: pip install openpyxl"
            )

        workbook = load_workbook(file, data_only=True, read_only=True)

        sheet = (
            workbook["Subjects"]
            if "Subjects" in workbook.sheetnames
            else workbook.active
        )

        first_row = next(sheet.iter_rows(min_row=1, max_row=1, values_only=True), None)

        if not first_row:
            workbook.close()
            raise ValueError("The Excel file is empty")

        headers = [str(value or "").strip() for value in first_row]

        rows = []

        for values in sheet.iter_rows(min_row=2, values_only=True):

            if not any(value is not None and str(value).strip() for value in values):
                continue

            rows.append(
                {
                    headers[index]: (values[index] if index < len(values) else "")
                    for index in range(len(headers))
                    if headers[index]
                }
            )

        workbook.close()

        return rows

    raise ValueError("Only .xlsx and .csv files are supported")


def _normalize_import_row(row):

    lowered = {str(key or "").strip().lower(): value for key, value in row.items()}

    code = lowered.get("subject code", lowered.get("code", ""))

    name = lowered.get("subject name", lowered.get("name", ""))

    semester = lowered.get("semester", "")

    credits = lowered.get("credits", "")

    subject_type = lowered.get("type", lowered.get("subject type", "theory"))

    ltp = {
        "lectureHours": lowered.get(
            "lecture hours", lowered.get("lecture", lowered.get("l", 0))
        ),
        "tutorialHours": lowered.get(
            "tutorial hours", lowered.get("tutorial", lowered.get("t", 0))
        ),
        "practicalHours": lowered.get(
            "practical hours", lowered.get("practical", lowered.get("p", 0))
        ),
    }

    return (code, name, semester, credits, subject_type, ltp)


# ============================================================
# PREPARE BULK IMPORT PREVIEW
# ============================================================


def _prepare_import_rows(raw_rows, table, department_id, academic_year_id):

    semesters = [
        semester
        for semester in _get_entities(table, "SEMESTER")
        if str(semester.get("academicYearId")) == str(academic_year_id)
    ]

    semester_by_number = {}

    for semester in semesters:

        number = semester.get(
            "semesterNumber",
            semester.get("number", semester.get("semester", semester.get("name", ""))),
        )

        digits = "".join(character for character in str(number) if character.isdigit())

        if digits:
            semester_by_number[digits] = semester

    existing = _get_entities(table, "SUBJECT")

    existing_codes = {str(item.get("code", "")).strip().upper() for item in existing}

    seen_codes = set()

    preview = []

    for index, raw in enumerate(raw_rows, start=2):

        code_raw, name_raw, semester_raw, credits_raw, type_raw, ltp_raw = (
            _normalize_import_row(raw)
        )

        code = str(code_raw or "").strip().upper()

        name = str(name_raw or "").strip()

        semester_text = str(semester_raw or "").strip()

        semester_digits = "".join(
            character for character in semester_text if character.isdigit()
        )

        credits_text = str(credits_raw or "").strip()

        type_value = str(type_raw or "theory").strip().lower()

        errors = []
        duplicate = False

        if not code:
            errors.append("Subject Code is required")

        if not name:
            errors.append("Subject Name is required")

        semester = semester_by_number.get(semester_digits) if semester_digits else None

        if not semester:
            errors.append("Semester is invalid for the selected academic year")

        try:
            ltp_values = _read_ltp(ltp_raw)

            credits = ltp_values["credits"]

        except ValueError as error:

            ltp_values = {
                "lectureHours": 0,
                "tutorialHours": 0,
                "practicalHours": 0,
                "ltp": "0-0-0",
                "credits": 0,
            }

            errors.append(str(error))

        if type_value not in ALLOWED_SUBJECT_TYPES:
            errors.append("Type must be theory or practical")

        if code and (code in existing_codes or code in seen_codes):
            duplicate = True

        if code:
            seen_codes.add(code)

        if duplicate:
            status = "duplicate"

        elif errors:
            status = "invalid"

        else:
            status = "valid"

        preview.append(
            {
                "row": index,
                "code": code,
                "name": name,
                "semester": semester_text,
                "credits": (credits if credits is not None else credits_text),
                "type": type_value,
                "status": status,
                "errors": (
                    ["Subject code already exists " "or is duplicated in this file"]
                    if duplicate
                    else errors
                ),
                "semesterId": (semester.get("semesterId") if semester else None),
                "creditsValue": credits,
                **ltp_values,
            }
        )

    return preview


def _import_response(preview):

    valid = sum(1 for item in preview if item["status"] == "valid")

    duplicates = sum(1 for item in preview if item["status"] == "duplicate")

    invalid = sum(1 for item in preview if item["status"] == "invalid")

    return {
        "total": len(preview),
        "valid": valid,
        "duplicates": duplicates,
        "invalid": invalid,
        "rows": preview,
    }


# ============================================================
# DOWNLOAD SUBJECT IMPORT TEMPLATE
# GET /superadmin/subjects/import/template
# ============================================================


@subject_bp.get("/import/template")
@token_required(["super_admin"])
def download_subject_import_template():

    try:
        from openpyxl import Workbook

        from openpyxl.styles import Font, PatternFill

        from openpyxl.worksheet.datavalidation import DataValidation

    except ImportError:
        return {
            "success": False,
            "message": (
                "Excel template requires openpyxl. "
                "Install it with: pip install openpyxl"
            ),
        }, 500

    workbook = Workbook()

    instructions = workbook.active
    instructions.title = "Instructions"

    instructions.append(["Acadlyx Subject Bulk Import Template"])

    instructions.append(
        [
            "Fill the Subjects sheet. Department and "
            "Academic Year are selected in Acadlyx before upload."
        ]
    )

    instructions.append(
        [
            "Semester: enter the semester number "
            "(1, 2, 3, ...), not the semester name."
        ]
    )

    instructions.append(
        [
            "Enter Lecture Hours, Tutorial Hours and "
            "Practical Hours. Credits are calculated as "
            "L + T + (P / 2). Type options: theory or practical."
        ]
    )

    worksheet = workbook.create_sheet("Subjects")

    worksheet.append(
        [
            "Subject Code",
            "Subject Name",
            "Semester",
            "Lecture Hours",
            "Tutorial Hours",
            "Practical Hours",
            "Type",
        ]
    )

    worksheet.append(["CS101", "Programming Fundamentals", 1, 3, 1, 2, "theory"])

    worksheet.append(["CS102", "Programming Lab", 1, 0, 0, 4, "practical"])

    worksheet.freeze_panes = "A2"
    worksheet.auto_filter.ref = "A1:G1"

    for cell in worksheet[1]:

        cell.font = Font(bold=True, color="FFFFFF")

        cell.fill = PatternFill("solid", fgColor="641E32")

    column_widths = {"A": 18, "B": 34, "C": 14, "D": 16, "E": 17, "F": 18, "G": 18}

    for column, width in column_widths.items():
        worksheet.column_dimensions[column].width = width

    type_validation = DataValidation(
        type="list", formula1='"theory,practical"', allow_blank=False
    )

    worksheet.add_data_validation(type_validation)

    type_validation.add("G2:G500")

    output = io.BytesIO()

    workbook.save(output)

    output.seek(0)

    return Response(
        output.getvalue(),
        mimetype=(
            "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition": (
                "attachment; " "filename=Acadlyx_Subject_Import_Template.xlsx"
            )
        },
    )


# ============================================================
# PREVIEW SUBJECT IMPORT
# POST /superadmin/subjects/import/preview
# ============================================================


@subject_bp.post("/import/preview")
@token_required(["super_admin"])
def preview_subject_import():

    upload = request.files.get("file")

    department_id = str(request.form.get("departmentId", "")).strip()

    academic_year_id = str(request.form.get("academicYearId", "")).strip()

    if not upload or not department_id or not academic_year_id:
        return {
            "success": False,
            "message": ("File, department and academic year are required"),
        }, 400

    try:

        table = get_portal_table()

        if not get_item(table, "DEPARTMENT", department_id):
            return {"success": False, "message": "Department not found"}, 404

        if not get_item(table, "ACADEMIC_YEAR", academic_year_id):
            return {"success": False, "message": "Academic year not found"}, 404

        rows = _parse_subject_upload(upload)

        preview = _prepare_import_rows(rows, table, department_id, academic_year_id)

        return {"success": True, "data": _import_response(preview)}, 200

    except Exception as error:

        return {"success": False, "message": str(error)}, 400


# ============================================================
# IMPORT SUBJECTS
# POST /superadmin/subjects/import
# ============================================================


@subject_bp.post("/import")
@token_required(["super_admin"])
def import_subjects():

    upload = request.files.get("file")

    department_id = str(request.form.get("departmentId", "")).strip()

    academic_year_id = str(request.form.get("academicYearId", "")).strip()

    if not upload or not department_id or not academic_year_id:
        return {
            "success": False,
            "message": ("File, department and academic year are required"),
        }, 400

    try:

        table = get_portal_table()

        if not get_item(table, "DEPARTMENT", department_id):
            return {"success": False, "message": "Department not found"}, 404

        if not get_item(table, "ACADEMIC_YEAR", academic_year_id):
            return {"success": False, "message": "Academic year not found"}, 404

        raw_rows = _parse_subject_upload(upload)

        preview = _prepare_import_rows(raw_rows, table, department_id, academic_year_id)

        imported = 0
        skipped = 0
        failed = 0

        now = now_iso()

        for row in preview:

            if row["status"] != "valid":
                skipped += 1
                continue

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
                "credits": Decimal(str(row["creditsValue"] or 0)),
                "lectureHours": row["lectureHours"],
                "tutorialHours": row["tutorialHours"],
                "practicalHours": row["practicalHours"],
                "ltp": row["ltp"],
                "type": row["type"],
                "status": "active",
                "createdAt": now,
                "updatedAt": now,
                "createdBy": request.user.get("user_id"),
                "updatedBy": request.user.get("user_id"),
            }

            try:

                table.put_item(
                    Item=item, ConditionExpression="attribute_not_exists(PK)"
                )

                imported += 1

            except Exception:
                failed += 1

        return {
            "success": True,
            "message": "Subject import completed",
            "imported": imported,
            "skipped": skipped,
            "failed": failed,
        }, 200

    except Exception as error:

        return {"success": False, "message": str(error)}, 400


# ============================================================
# ADD DEFAULT SUBJECTS
# POST /superadmin/subjects/defaults
# ============================================================


@subject_bp.post("/defaults")
@token_required(["super_admin"])
def add_default_subjects():

    data = request.get_json(silent=True) or {}

    department_id = str(data.get("departmentId", "")).strip()

    academic_year_id = str(data.get("academicYearId", "")).strip()

    semester_id = str(data.get("semesterId", "")).strip()

    subjects = data.get("subjects", [])

    if not department_id or not academic_year_id or not semester_id:
        return {
            "success": False,
            "message": ("Department, academic year and semester are required"),
        }, 400

    if not isinstance(subjects, list) or not subjects:
        return {"success": False, "message": "Please select at least one subject"}, 400

    table = get_portal_table()

    relationship_error = validate_relationships(
        table, department_id, academic_year_id, semester_id
    )

    if relationship_error:
        return {"success": False, "message": relationship_error}, 400

    existing_response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={":entityType": "SUBJECT"},
    )

    existing_codes = {
        str(item.get("code", "")).strip().upper()
        for item in existing_response.get("Items", [])
    }

    added = 0
    skipped = 0
    failed = 0

    now = now_iso()

    for subject_data in subjects:

        if not isinstance(subject_data, dict):
            skipped += 1
            continue

        code = str(subject_data.get("code", "")).strip().upper()

        name = str(subject_data.get("name", "")).strip()

        try:

            subject_type = validate_subject_type(subject_data.get("type", "theory"))

            ltp_values = _read_ltp(subject_data)

        except ValueError:
            skipped += 1
            continue

        if not code or not name:
            skipped += 1
            continue

        if code in existing_codes:
            skipped += 1
            continue

        subject_id = str(uuid.uuid4())

        subject = {
            "PK": f"SUBJECT#{subject_id}",
            "SK": "PROFILE",
            "entityType": "SUBJECT",
            "subjectId": subject_id,
            "code": code,
            "name": name,
            "departmentId": department_id,
            "academicYearId": academic_year_id,
            "semesterId": semester_id,
            **_dynamodb_safe_ltp(ltp_values),
            "type": subject_type,
            "status": "active",
            "createdAt": now,
            "updatedAt": now,
            "createdBy": request.user.get("user_id"),
            "updatedBy": request.user.get("user_id"),
        }

        try:

            table.put_item(Item=subject, ConditionExpression="attribute_not_exists(PK)")

            existing_codes.add(code)
            added += 1

        except Exception:
            failed += 1

    return {
        "success": True,
        "message": "Default subjects processing completed",
        "added": added,
        "skipped": skipped,
        "failed": failed,
    }, 200


# ============================================================
# ACTUAL SUBJECT EXPORT
# GET /superadmin/subjects/export
# ============================================================


@subject_bp.get("/export")
@token_required(["super_admin"])
def export_subjects():

    file_format = str(request.args.get("format", "xlsx")).lower()

    if file_format not in {"xlsx", "csv"}:
        return {"success": False, "message": "Format must be xlsx or csv."}, 400

    try:

        table = get_portal_table()

        subjects = _scan_all_items(table, filter_expression=None)

        subjects = [item for item in subjects if item.get("entityType") == "SUBJECT"]

        # Optional filters.
        department_id = request.args.get("departmentId")
        academic_year_id = request.args.get("academicYearId")
        semester_id = request.args.get("semesterId")
        status = request.args.get("status")

        if department_id:
            subjects = [
                item
                for item in subjects
                if str(item.get("departmentId")) == department_id
            ]

        if academic_year_id:
            subjects = [
                item
                for item in subjects
                if str(item.get("academicYearId")) == academic_year_id
            ]

        if semester_id:
            subjects = [
                item for item in subjects if str(item.get("semesterId")) == semester_id
            ]

        if status:
            subjects = [item for item in subjects if item.get("status") == status]

        fields = [
            "code",
            "name",
            "departmentId",
            "academicYearId",
            "semesterId",
            "lectureHours",
            "tutorialHours",
            "practicalHours",
            "credits",
            "type",
            "status",
        ]

        output = io.BytesIO()

        if file_format == "csv":

            text_output = io.StringIO()

            writer = csv.DictWriter(text_output, fieldnames=fields)

            writer.writeheader()

            for subject in subjects:
                writer.writerow(
                    {
                        field: (
                            str(subject.get(field, ""))
                            if subject.get(field) is not None
                            else ""
                        )
                        for field in fields
                    }
                )

            output.write(text_output.getvalue().encode("utf-8-sig"))

            output.seek(0)

            return Response(
                output.getvalue(),
                mimetype="text/csv",
                headers={
                    "Content-Disposition": "attachment; filename=Acadlyx_Actual_Subjects.csv"
                },
            )

        from openpyxl import Workbook

        workbook = Workbook()
        worksheet = workbook.active
        worksheet.title = "Actual Subjects"

        worksheet.append(fields)

        for subject in subjects:
            worksheet.append(
                [
                    (
                        float(subject.get(field, 0))
                        if isinstance(subject.get(field), Decimal)
                        else (
                            str(subject.get(field, ""))
                            if subject.get(field) is not None
                            else ""
                        )
                    )
                    for field in fields
                ]
            )

        for column in worksheet.columns:

            max_length = max(len(str(cell.value or "")) for cell in column)

            worksheet.column_dimensions[column[0].column_letter].width = min(
                max_length + 3, 40
            )

        workbook.save(output)
        output.seek(0)

        return send_file(
            output,
            as_attachment=True,
            download_name="Acadlyx_Actual_Subjects.xlsx",
            mimetype=(
                "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
            ),
        )

    except Exception as error:

        return {"success": False, "message": f"Export failed: {str(error)}"}, 500


# ============================================================
# EXPORT SELECTED ACTUAL SUBJECTS
# POST /superadmin/subjects/export/selected
# ============================================================


@subject_bp.post("/export/selected")
@token_required(["super_admin"])
def export_selected_subjects():

    data = request.get_json(silent=True) or {}

    subject_ids = data.get("subjectIds", [])
    file_format = str(data.get("format", "xlsx")).lower()

    if not isinstance(subject_ids, list) or not subject_ids:
        return {"success": False, "message": "Select at least one subject."}, 400

    if file_format not in {"xlsx", "csv"}:
        return {"success": False, "message": "Format must be xlsx or csv."}, 400

    table = get_portal_table()

    subjects = []

    for subject_id in dict.fromkeys(map(str, subject_ids)):

        subject = get_item(table, "SUBJECT", subject_id)

        if subject:
            subjects.append(subject)

    if not subjects:
        return {"success": False, "message": "No matching subjects found."}, 404

    fields = [
        "code",
        "name",
        "departmentId",
        "academicYearId",
        "semesterId",
        "lectureHours",
        "tutorialHours",
        "practicalHours",
        "credits",
        "type",
        "status",
    ]

    output = io.BytesIO()

    if file_format == "csv":

        text_output = io.StringIO()

        writer = csv.DictWriter(text_output, fieldnames=fields)

        writer.writeheader()

        for subject in subjects:
            writer.writerow(
                {
                    field: (
                        str(subject.get(field, ""))
                        if subject.get(field) is not None
                        else ""
                    )
                    for field in fields
                }
            )

        return Response(
            text_output.getvalue().encode("utf-8-sig"),
            mimetype="text/csv",
            headers={
                "Content-Disposition": "attachment; filename=Acadlyx_Selected_Subjects.csv"
            },
        )

    from openpyxl import Workbook

    workbook = Workbook()
    worksheet = workbook.active
    worksheet.title = "Selected Subjects"

    worksheet.append(fields)

    for subject in subjects:
        worksheet.append(
            [
                str(subject.get(field, "")) if subject.get(field) is not None else ""
                for field in fields
            ]
        )

    output = io.BytesIO()
    workbook.save(output)
    output.seek(0)

    return send_file(
        output,
        as_attachment=True,
        download_name="Acadlyx_Selected_Subjects.xlsx",
        mimetype=(
            "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
        ),
    )


# ============================================================
# ACTUAL SUBJECT BULK DELETE
# DELETE /superadmin/subjects/bulk-delete
# ============================================================


@subject_bp.delete("/bulk-delete")
@token_required(["super_admin"])
def bulk_delete_subjects():
    data = request.get_json(silent=True) or {}
    subject_ids = data.get("subjectIds", [])

    if not isinstance(subject_ids, list) or not subject_ids:
        return {"success": False, "message": "Select at least one subject."}, 400

    normalized_ids = list(
        dict.fromkeys(str(value).strip() for value in subject_ids if str(value).strip())
    )
    if not normalized_ids:
        return {"success": False, "message": "No valid subject IDs supplied."}, 400

    table = get_portal_table()
    deleted = 0
    skipped = 0
    failed_records = []

    for subject_id in normalized_ids:
        existing = None
        try:
            existing = get_item(table, "SUBJECT", subject_id)
            if not existing:
                skipped += 1
                continue

            # Delete only the actual SUBJECT profile record.
            # Default library and student registration records are untouched.
            table.delete_item(Key={"PK": f"SUBJECT#{subject_id}", "SK": "PROFILE"})
            deleted += 1
        except Exception as error:
            failed_records.append(
                {
                    "subjectId": subject_id,
                    "code": existing.get("code", "") if existing else "",
                    "error": str(error),
                }
            )

    return {
        "success": True,
        "message": "Bulk subject deletion completed.",
        "deleted": deleted,
        "skipped": skipped,
        "failed": len(failed_records),
        "failedRecords": failed_records,
    }, 200


# ============================================================
# ACTUAL SUBJECT BULK UPDATE
# PUT /superadmin/subjects/bulk-update
# ============================================================


@subject_bp.put("/bulk-update")
@token_required(["super_admin"])
def bulk_update_subjects():

    data = request.get_json(silent=True) or {}

    subject_ids = data.get("subjectIds", [])
    updates = data.get("updates", {})

    if not isinstance(subject_ids, list) or not subject_ids:
        return {"success": False, "message": "Select at least one subject."}, 400

    if not isinstance(updates, dict) or not updates:
        return {"success": False, "message": "No update fields provided."}, 400

    # Actual subject fields only.
    # Do not add compulsory/elective category here.
    allowed_fields = {
        "code",
        "name",
        "departmentId",
        "academicYearId",
        "semesterId",
        "type",
        "lectureHours",
        "tutorialHours",
        "practicalHours",
        "credits",
        "status",
    }

    if not set(updates.keys()).issubset(allowed_fields):
        return {"success": False, "message": "Unsupported bulk update fields."}, 400

    table = get_portal_table()

    updated = 0
    skipped = 0
    failed_records = []

    normalized_ids = list(
        dict.fromkeys(str(value).strip() for value in subject_ids if str(value).strip())
    )

    for subject_id in normalized_ids:

        existing = get_item(table, "SUBJECT", subject_id)

        if not existing:
            skipped += 1
            continue

        merged = {**existing, **updates}

        try:

            # Validate subject type.
            subject_type = validate_subject_type(merged.get("type", "theory"))

            # Validate status.
            status = validate_subject_status(merged.get("status", "active"))

            # Validate relationships when relevant fields change.
            validate_relationships(
                table,
                merged.get("departmentId"),
                merged.get("academicYearId"),
                merged.get("semesterId"),
            )

            # Validate L-T-P and credits.
            ltp = _read_ltp(merged, fallback=existing.get("ltp", {}))

            ltp = _dynamodb_safe_ltp(ltp)

            code = str(merged.get("code", "")).strip().upper()

            name = str(merged.get("name", "")).strip()

            if not code:
                raise ValueError("Subject code is required.")

            if not name:
                raise ValueError("Subject name is required.")

            # Check duplicate codes.
            if "code" in updates:

                all_subjects = _scan_all_items(table, filter_expression=None)

                duplicate = any(
                    item.get("entityType") == "SUBJECT"
                    and item.get("subjectId") != subject_id
                    and str(item.get("code", "")).strip().upper() == code
                    and str(item.get("departmentId", ""))
                    == str(merged.get("departmentId", ""))
                    and str(item.get("academicYearId", ""))
                    == str(merged.get("academicYearId", ""))
                    and str(item.get("semesterId", ""))
                    == str(merged.get("semesterId", ""))
                    for item in all_subjects
                )

                if duplicate:
                    raise ValueError(
                        "Another subject already uses this code "
                        "in the same department, academic year and semester."
                    )

            now = now_iso()

            updated_item = {
                **existing,
                "code": code,
                "name": name,
                "departmentId": str(merged.get("departmentId")),
                "academicYearId": str(merged.get("academicYearId")),
                "semesterId": str(merged.get("semesterId")),
                "type": subject_type,
                "status": status,
                "lectureHours": ltp["lectureHours"],
                "tutorialHours": ltp["tutorialHours"],
                "practicalHours": ltp["practicalHours"],
                "ltp": ltp,
                "credits": ltp["credits"],
                "updatedAt": now,
                "updatedBy": request.user.get("user_id"),
            }

            # Preserve the existing SUBJECT key and schema.
            table.put_item(Item=updated_item)

            updated += 1

        except Exception as error:

            failed_records.append(
                {
                    "subjectId": subject_id,
                    "code": existing.get("code", ""),
                    "error": str(error),
                }
            )

    return {
        "success": True,
        "message": "Bulk subject update completed.",
        "updated": updated,
        "skipped": skipped,
        "failed": len(failed_records),
        "failedRecords": failed_records,
    }, 200
