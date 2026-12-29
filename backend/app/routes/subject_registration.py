import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal, InvalidOperation

from flask import Blueprint, request, jsonify
from boto3.dynamodb.conditions import Attr

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required

subject_registration_bp = Blueprint(
    "subject_registration_bp", __name__, url_prefix="/subject-registration"
)


# =========================================================
# HELPERS
# =========================================================


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_allocated_subject_ids(config):
    """Return the subject IDs allocated to a registration configuration."""
    values = config.get("subjectIds", config.get("availableSubjectIds", [])) or []
    if not isinstance(values, list):
        return []
    return list(dict.fromkeys(str(value).strip() for value in values if value))


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def scan_all(table, filter_expression=None):
    items = []
    scan_kwargs = {}

    if filter_expression is not None:
        scan_kwargs["FilterExpression"] = filter_expression

    while True:
        response = table.scan(**scan_kwargs)
        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")
        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def get_profile(table, entity_type, entity_id):
    response = table.get_item(Key={"PK": f"{entity_type}#{entity_id}", "SK": "PROFILE"})

    return response.get("Item")


def get_record_name(record, *keys):
    """Return a readable label from an academic entity profile."""
    if not record:
        return None
    for key in keys:
        value = record.get(key)
        if value not in (None, ""):
            return str(value)
    return None


def get_academic_record(table, entity_type, entity_id, cache):
    """Fetch and cache a related academic profile by its DynamoDB entity key."""
    if not entity_id:
        return None
    cache_key = (entity_type, str(entity_id))
    if cache_key not in cache:
        cache[cache_key] = get_profile(table, entity_type, str(entity_id))
    return cache[cache_key]


def find_student_by_user_id(table, user_id):
    students = scan_all(table, Attr("entityType").eq("STUDENT"))

    for student in students:
        if student.get("userId") == user_id:
            return student

    return None


def find_registration(table, student_id, subject_id):
    registrations = scan_all(table, Attr("entityType").eq("SUBJECT_REGISTRATION"))

    for registration in registrations:
        if (
            registration.get("studentId") == student_id
            and registration.get("subjectId") == subject_id
            and registration.get("registrationStatus") == "registered"
        ):
            return registration

    return None


def validate_subject_context(student, subject):
    """Validate subject eligibility against the student's academic context."""

    if not student:
        return False, "Student record not found."

    if not subject:
        return False, "Subject record not found."

    student_department = str(student.get("departmentId") or "").strip()
    subject_department = str(subject.get("departmentId") or "").strip()

    if subject_department and student_department != subject_department:
        return False, "Subject department does not match the student."

    student_course = str(student.get("courseId") or "").strip()
    subject_course = str(subject.get("courseId") or "").strip()

    if subject_course and student_course != subject_course:
        return False, "Subject course does not match the student."

    student_semester = str(student.get("semesterId") or "").strip()
    subject_semester = str(subject.get("semesterId") or "").strip()

    # If the subject has a semesterId, it must match exactly.
    if subject_semester and student_semester != subject_semester:
        return False, "Subject semester does not match the student."

    return True, None


# =========================================================
# STUDENT LIST FOR SUBJECT REGISTRATION
# =========================================================


@subject_registration_bp.route("/students", methods=["GET"])
@token_required(["super_admin", "admin"])
def get_students_for_subject_registration():

    table = get_portal_table()

    students = scan_all(table, Attr("entityType").eq("STUDENT"))

    # -----------------------------------------------------
    # Only active students
    # -----------------------------------------------------

    students = [student for student in students if student.get("status") == "active"]

    # -----------------------------------------------------
    # Optional filters
    # -----------------------------------------------------

    course_id = request.args.get("courseId")
    department_id = request.args.get("departmentId")
    section_id = request.args.get("sectionId")
    academic_year_id = request.args.get("academicYearId")
    semester_id = request.args.get("semesterId")

    if course_id:
        students = [
            student for student in students if student.get("courseId") == course_id
        ]

    if department_id:
        students = [
            student
            for student in students
            if student.get("departmentId") == department_id
        ]

    if section_id:
        students = [
            student for student in students if student.get("sectionId") == section_id
        ]

    if academic_year_id:
        students = [
            student
            for student in students
            if student.get("academicYearId") == academic_year_id
        ]

    if semester_id:
        students = [
            student for student in students if student.get("semesterId") == semester_id
        ]

    # -----------------------------------------------------
    # Return only required student information
    # -----------------------------------------------------

    student_data = []

    for student in students:

        student_data.append(
            {
                "studentId": student.get("studentId"),
                "name": student.get("name"),
                "rollNumber": student.get("rollNumber"),
                "admissionNumber": student.get("admissionNumber"),
                "courseId": student.get("courseId"),
                "departmentId": student.get("departmentId"),
                "sectionId": student.get("sectionId"),
                "academicYearId": student.get("academicYearId"),
                "semesterId": student.get("semesterId"),
                "status": student.get("status"),
            }
        )

    # -----------------------------------------------------
    # Sort by roll number
    # -----------------------------------------------------

    student_data.sort(key=lambda student: str(student.get("rollNumber") or ""))

    return (
        jsonify(
            {"success": True, "students": student_data, "total": len(student_data)}
        ),
        200,
    )


def _json_safe_value(value):
    """Convert DynamoDB Decimal values to JSON-compatible numbers."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, dict):
        return {key: _json_safe_value(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_json_safe_value(item) for item in value]
    return value


def _dynamodb_decimal(value):
    """Convert numeric values to Decimal; boto3 DynamoDB rejects Python floats."""
    if value in (None, ""):
        return Decimal("0")
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal("0")


def create_registration(table, student, subject, created_by):
    registration_id = str(uuid.uuid4())
    timestamp = now_iso()

    lecture_hours = _dynamodb_decimal(
        subject.get("lectureHours", subject.get("lecture", subject.get("L", 0)))
    )
    tutorial_hours = _dynamodb_decimal(
        subject.get("tutorialHours", subject.get("tutorial", subject.get("T", 0)))
    )
    practical_hours = _dynamodb_decimal(
        subject.get("practicalHours", subject.get("practical", subject.get("P", 0)))
    )
    credits = lecture_hours + tutorial_hours + (practical_hours / Decimal("2"))

    registration = {
        "PK": f"SUBJECT_REGISTRATION#{registration_id}",
        "SK": "PROFILE",
        "entityType": "SUBJECT_REGISTRATION",
        "registrationId": registration_id,
        "studentId": student.get("studentId"),
        "userId": student.get("userId"),
        "studentName": student.get("name"),
        "rollNumber": student.get("rollNumber"),
        "subjectId": subject.get("subjectId"),
        "subjectCode": subject.get("code") or subject.get("subjectCode"),
        "subjectName": subject.get("name") or subject.get("subjectName"),
        "lectureHours": lecture_hours,
        "tutorialHours": tutorial_hours,
        "practicalHours": practical_hours,
        "courseId": student.get("courseId"),
        "departmentId": student.get("departmentId"),
        "sectionId": student.get("sectionId"),
        "academicYearId": student.get("academicYearId"),
        "semesterId": student.get("semesterId"),
        "subjectAcademicType": (
            subject.get("type")
            if str(subject.get("type", "")).strip().lower() in ("theory", "practical")
            else "theory"
        ),
        "registrationStatus": "registered",
        "registeredAt": timestamp,
        "createdAt": timestamp,
        "updatedAt": timestamp,
        "createdBy": created_by,
    }

    # Calculate credits using Acadlyx's L-T-P formula: L + T + (P / 2).
    registration["ltp"] = f"{lecture_hours:g}-{tutorial_hours:g}-{practical_hours:g}"
    registration["credits"] = credits.quantize(Decimal("0.01"))

    table.put_item(Item=registration)

    # Return JSON-safe numbers while keeping Decimal values in DynamoDB.
    response_registration = dict(registration)
    response_registration["lectureHours"] = float(lecture_hours)
    response_registration["tutorialHours"] = float(tutorial_hours)
    response_registration["practicalHours"] = float(practical_hours)
    response_registration["credits"] = float(credits.quantize(Decimal("0.01")))
    return response_registration


# =========================================================
# 4. STUDENT VIEW OWN SUBJECTS
# =========================================================


@subject_registration_bp.route("/my-subjects", methods=["GET"])
@token_required(["student"])
def get_my_subjects():

    table = get_portal_table()

    user_id = request.user.get("user_id")

    student = find_student_by_user_id(table, user_id)

    if not student:
        return jsonify({"success": False, "message": "Student profile not found."}), 404

    registrations = scan_all(table, Attr("entityType").eq("SUBJECT_REGISTRATION"))

    my_registrations = [
        registration
        for registration in registrations
        if registration.get("studentId") == student.get("studentId")
        and registration.get("registrationStatus") == "registered"
    ]

    # Hydrate subject and academic details from their master records.
    # Academic IDs are taken from the student's profile/registration; labels
    # are fetched from COURSE, DEPARTMENT, SEMESTER, SECTION and ACADEMIC_YEAR.
    subject_cache = {}
    academic_cache = {}
    for registration in my_registrations:
        subject_id = registration.get("subjectId")
        if not subject_id:
            continue

        if subject_id not in subject_cache:
            subject_cache[subject_id] = get_profile(table, "SUBJECT", subject_id)

        master_subject = subject_cache.get(subject_id) or {}
        academic_type = (
            str(
                master_subject.get("type")
                or registration.get("subjectAcademicType")
                or "theory"
            )
            .strip()
            .lower()
        )
        if academic_type not in ("theory", "practical"):
            academic_type = "theory"

        registration["subjectAcademicType"] = academic_type
        registration["subjectName"] = (
            master_subject.get("name")
            or master_subject.get("subjectName")
            or registration.get("subjectName")
        )
        registration["subjectCode"] = (
            master_subject.get("code")
            or master_subject.get("subjectCode")
            or registration.get("subjectCode")
        )

        # Refresh L-T-P and credits from the master subject record.
        for field in ("lectureHours", "tutorialHours", "practicalHours", "credits"):
            value = master_subject.get(field)
            if value is None:
                value = registration.get(field, 0)
            try:
                registration[field] = float(value or 0)
            except (TypeError, ValueError):
                registration[field] = 0

        registration["ltp"] = (
            master_subject.get("ltp")
            or registration.get("ltp")
            or (
                f"{registration['lectureHours']:g}-"
                f"{registration['tutorialHours']:g}-"
                f"{registration['practicalHours']:g}"
            )
        )

        # Use the student's academic context as the source of truth.
        # Subject records can be shared/reused across academic contexts.
        related_ids = {
            "courseId": student.get("courseId") or registration.get("courseId"),
            "departmentId": student.get("departmentId")
            or master_subject.get("departmentId")
            or registration.get("departmentId"),
            "semesterId": student.get("semesterId") or registration.get("semesterId"),
            "sectionId": student.get("sectionId") or registration.get("sectionId"),
            "academicYearId": student.get("academicYearId")
            or registration.get("academicYearId"),
        }

        entity_map = {
            "courseId": ("COURSE", ("courseName", "name", "title", "code")),
            "departmentId": ("DEPARTMENT", ("departmentName", "name", "title", "code")),
            "semesterId": (
                "SEMESTER",
                ("semesterName", "name", "title", "semesterNumber", "number"),
            ),
            "sectionId": (
                "SECTION",
                ("sectionName", "name", "title", "section", "code"),
            ),
            "academicYearId": (
                "ACADEMIC_YEAR",
                ("academicYearName", "name", "title", "year", "academicYear"),
            ),
        }

        academic_details = {}
        for id_field, (entity_type, label_keys) in entity_map.items():
            entity_id = related_ids.get(id_field)
            record = get_academic_record(table, entity_type, entity_id, academic_cache)
            label = get_record_name(record, *label_keys)
            # Include both ID and label even if a profile has not been created
            # or its display-name field uses an unexpected schema.
            registration[id_field] = entity_id
            name_field = id_field.replace("Id", "Name")
            registration[name_field] = label or "—"
            academic_details[id_field] = entity_id
            academic_details[name_field] = label or "—"

        # Faculty assignments are commonly stored on the master subject.
        faculty_id = (
            master_subject.get("facultyId")
            or master_subject.get("teacherId")
            or master_subject.get("assignedFacultyId")
            or master_subject.get("assignedTeacherId")
        )
        faculty = None
        if faculty_id:
            faculty = get_academic_record(table, "TEACHER", faculty_id, academic_cache)
            if not faculty:
                faculty = get_academic_record(
                    table, "FACULTY", faculty_id, academic_cache
                )
        faculty_name = get_record_name(
            faculty, "name", "fullName", "teacherName", "facultyName", "displayName"
        )
        registration["facultyId"] = faculty_id
        registration["facultyName"] = faculty_name or "Not assigned"
        academic_details["facultyId"] = faculty_id
        academic_details["facultyName"] = faculty_name or "Not assigned"
        registration["academicDetails"] = academic_details

    return (
        jsonify(
            {
                "success": True,
                "studentId": student.get("studentId"),
                "studentName": student.get("name"),
                "subjects": my_registrations,
                "total": len(my_registrations),
            }
        ),
        200,
    )


# =========================================================
# 5. ADMIN VIEW REGISTRATIONS
# =========================================================


@subject_registration_bp.route("/", methods=["GET"])
@token_required(["super_admin", "admin"])
def get_all_registrations():

    table = get_portal_table()

    registrations = scan_all(table, Attr("entityType").eq("SUBJECT_REGISTRATION"))

    student_id = request.args.get("studentId")
    subject_id = request.args.get("subjectId")
    course_id = request.args.get("courseId")
    section_id = request.args.get("sectionId")
    semester_id = request.args.get("semesterId")
    academic_year_id = request.args.get("academicYearId")

    if student_id:
        registrations = [r for r in registrations if r.get("studentId") == student_id]

    if subject_id:
        registrations = [r for r in registrations if r.get("subjectId") == subject_id]

    if course_id:
        registrations = [r for r in registrations if r.get("courseId") == course_id]

    if section_id:
        registrations = [r for r in registrations if r.get("sectionId") == section_id]

    if semester_id:
        registrations = [r for r in registrations if r.get("semesterId") == semester_id]

    if academic_year_id:
        registrations = [
            r for r in registrations if r.get("academicYearId") == academic_year_id
        ]

    return (
        jsonify(
            {
                "success": True,
                "registrations": registrations,
                "total": len(registrations),
            }
        ),
        200,
    )


# =========================================================
# 6. CANCEL REGISTRATION
# =========================================================


@subject_registration_bp.route("/<registration_id>/cancel", methods=["PUT"])
@token_required(["super_admin", "admin", "student"])
def cancel_registration(registration_id):

    table = get_portal_table()

    registration = get_profile(table, "SUBJECT_REGISTRATION", registration_id)

    if not registration:
        return jsonify({"success": False, "message": "Registration not found."}), 404

    role = request.user.get("role")
    user_id = request.user.get("user_id")

    if role == "student":

        student = find_student_by_user_id(table, user_id)

        if not student:
            return (
                jsonify({"success": False, "message": "Student profile not found."}),
                404,
            )

        if registration.get("studentId") != student.get("studentId"):
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "You cannot cancel another student's registration.",
                    }
                ),
                403,
            )

    if registration.get("registrationStatus") != "registered":
        return (
            jsonify(
                {"success": False, "message": "Registration is already cancelled."}
            ),
            400,
        )

    registration["registrationStatus"] = "cancelled"
    registration["cancelledAt"] = now_iso()
    registration["updatedAt"] = now_iso()
    registration["cancelledBy"] = user_id

    table.put_item(Item=registration)

    return (
        jsonify({"success": True, "message": "Registration cancelled successfully."}),
        200,
    )


# =========================================================
# 7. SUBJECT REGISTRATION CONFIGURATION
# =========================================================


def get_config(table, config_id):
    return get_profile(table, "SUBJECT_REGISTRATION_CONFIG", config_id)


def scan_configs(table):
    return scan_all(table, Attr("entityType").eq("SUBJECT_REGISTRATION_CONFIG"))


def config_context_matches(config, student):
    """Match a registration configuration to a student's academic context.

    Sections are common across departments. Therefore, department is not
    part of the configuration match. The student's department is still stored
    on the student and registration records for reporting and administration.
    """
    return all(
        str(config.get(field, "")) == str(student.get(field, ""))
        for field in ("sectionId", "academicYearId", "semesterId")
    )


def parse_config_datetime(value):
    """
    Parse registration datetimes consistently.

    The admin form uses HTML datetime-local, which sends a timezone-naive
    value (for example, 2026-12-17T18:37). Treat that value as India local
    time, not UTC. Values that already contain an offset or Z keep their
    explicitly supplied timezone.
    """
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=ZoneInfo("Asia/Kolkata"))
        return parsed.astimezone(timezone.utc)
    except (ValueError, TypeError):
        return None


def registration_window_open(config):
    if config.get("status") != "open" or config.get("locked"):
        return False, "Subject registration is not currently open."

    now = datetime.now(timezone.utc)
    start = parse_config_datetime(config.get("registrationStartDate"))
    end = parse_config_datetime(config.get("registrationEndDate"))

    if start is None or end is None:
        return False, "Registration dates are not configured correctly."
    if now < start:
        return False, "Subject registration has not started yet."
    if now > end:
        return False, "Subject registration deadline has passed."
    return True, None


def validate_config_subjects(table, student_context, subject_ids=None):
    """Validate the subjects allocated to a registration configuration."""
    subject_ids = subject_ids or []
    if not isinstance(subject_ids, list):
        return False, "subjectIds must be provided as a list."
    normalized_ids = [str(value).strip() for value in subject_ids if value]
    if len(normalized_ids) != len(subject_ids):
        return False, "Subject IDs must be non-empty strings."
    if len(set(normalized_ids)) != len(normalized_ids):
        return False, "Duplicate subject IDs are not allowed in the allocation."
    for subject_id in normalized_ids:
        subject = get_profile(table, "SUBJECT", subject_id)
        if not subject:
            return False, f"Subject {subject_id} was not found."
        if str(subject.get("status", "active")).lower() != "active":
            return False, f"Subject {subject_id} is inactive."
        config_semester_id = str(student_context.get("semesterId") or "").strip()
        subject_semester_id = str(subject.get("semesterId") or "").strip()
        if not config_semester_id or subject_semester_id != config_semester_id:
            return (
                False,
                f"Subject {subject_id} does not belong to the selected semester.",
            )
        valid, message = validate_subject_context(student_context, subject)
        if not valid:
            return False, message
    return True, None


def student_registration_config(table, student):
    configs = scan_configs(table)
    matching = [
        c
        for c in configs
        if config_context_matches(c, student) and c.get("status") in ("open", "closed")
    ]
    matching.sort(key=lambda c: c.get("createdAt", ""), reverse=True)
    return matching[0] if matching else None


def config_public_data(config, table=None, academic_cache=None):
    """Serialize a registration configuration with readable academic labels.

    Academic labels are resolved from the existing DynamoDB PROFILE records.
    This is read-only: it does not modify the stored configuration.
    """
    if not config:
        return None

    table = table or get_portal_table()
    academic_cache = academic_cache if academic_cache is not None else {}
    allocated_ids = get_allocated_subject_ids(config)

    # Use the same entity types and label fields already used elsewhere in
    # this module when enriching student registration records.
    entity_map = {
        "courseId": (
            "COURSE",
            ("courseName", "name", "title", "code"),
        ),
        "departmentId": (
            "DEPARTMENT",
            ("departmentName", "name", "title", "code"),
        ),
        "sectionId": (
            "SECTION",
            ("sectionName", "name", "title", "section", "code"),
        ),
        "semesterId": (
            "SEMESTER",
            ("semesterName", "name", "title", "semesterNumber", "number"),
        ),
        "academicYearId": (
            "ACADEMIC_YEAR",
            ("academicYearName", "name", "title", "year", "academicYear"),
        ),
    }

    academic_names = {}
    for id_field, (entity_type, label_keys) in entity_map.items():
        entity_id = config.get(id_field)
        record = get_academic_record(table, entity_type, entity_id, academic_cache)
        academic_names[id_field.replace("Id", "Name")] = (
            get_record_name(record, *label_keys) or "—"
        )

    return {
        "configId": config.get("configId"),
        "sectionId": config.get("sectionId"),
        "sectionName": academic_names["sectionName"],
        "academicYearId": config.get("academicYearId"),
        "academicYearName": academic_names["academicYearName"],
        "semesterId": config.get("semesterId"),
        "semesterName": academic_names["semesterName"],
        "subjectIds": allocated_ids,
        "availableSubjectIds": allocated_ids,
        "compulsorySubjectIds": config.get("compulsorySubjectIds", []),
        "electiveSubjectIds": config.get("electiveSubjectIds", []),
        "courseId": config.get("courseId"),
        "courseName": academic_names["courseName"],
        "departmentId": config.get("departmentId"),
        "departmentName": academic_names["departmentName"],
        "generationType": config.get("generationType"),
        "registrationStartDate": config.get("registrationStartDate"),
        "registrationEndDate": config.get("registrationEndDate"),
        "status": config.get("status"),
        "locked": bool(config.get("locked", False)),
        "createdAt": config.get("createdAt"),
        "updatedAt": config.get("updatedAt"),
    }


@subject_registration_bp.route("/config", methods=["POST"])
@token_required(["super_admin", "admin"])
def create_subject_registration_config():
    data = request.get_json() or {}
    required = ["sectionId", "academicYearId", "semesterId"]
    missing = [field for field in required if not data.get(field)]
    if missing:
        return (
            jsonify(
                {
                    "success": False,
                    "message": f"Missing required fields: {', '.join(missing)}",
                }
            ),
            400,
        )

    compulsory_ids = data.get("compulsorySubjectIds", [])
    elective_ids = data.get("electiveSubjectIds", [])
    if not isinstance(compulsory_ids, list) or not isinstance(elective_ids, list):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Subject category selections must be lists.",
                }
            ),
            400,
        )
    compulsory_ids = list(
        dict.fromkeys(str(value).strip() for value in compulsory_ids if value)
    )
    elective_ids = list(
        dict.fromkeys(str(value).strip() for value in elective_ids if value)
    )
    subject_ids = data.get("subjectIds", data.get("availableSubjectIds"))
    if subject_ids is None:
        subject_ids = compulsory_ids + elective_ids
    if not isinstance(subject_ids, list):
        return jsonify({"success": False, "message": "subjectIds must be a list."}), 400
    subject_ids = list(
        dict.fromkeys(str(value).strip() for value in subject_ids if value)
    )
    if not compulsory_ids and not elective_ids:
        # Backward compatibility with clients that only submit subjectIds.
        compulsory_ids = list(subject_ids)
    if set(compulsory_ids) & set(elective_ids):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "A subject cannot be both compulsory and elective.",
                }
            ),
            400,
        )
    if set(compulsory_ids + elective_ids) - set(subject_ids):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Category selections must be included in subjectIds.",
                }
            ),
            400,
        )

    start_value = data.get("registrationStartDate")
    end_value = data.get("registrationEndDate")
    start = parse_config_datetime(start_value)
    end = parse_config_datetime(end_value)
    if not start or not end or end <= start:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Valid registration start and end dates are required.",
                }
            ),
            400,
        )

    table = get_portal_table()

    context = {
        "sectionId": str(data.get("sectionId")).strip(),
        "academicYearId": str(data.get("academicYearId")).strip(),
        "semesterId": str(data.get("semesterId")).strip(),
    }

    section = get_profile(table, "SECTION", context["sectionId"])
    if not section:
        return jsonify({"success": False, "message": "Section not found."}), 404

    if str(section.get("status", "active")).lower() != "active":
        return (
            jsonify({"success": False, "message": "Selected section is inactive."}),
            400,
        )

    if str(section.get("academicYearId", "")) != context["academicYearId"]:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Selected section does not belong to the selected academic year.",
                }
            ),
            400,
        )

    semester = get_profile(table, "SEMESTER", context["semesterId"])
    if not semester:
        return jsonify({"success": False, "message": "Semester not found."}), 404

    if str(semester.get("academicYearId", "")) != context["academicYearId"]:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Semester does not belong to the selected academic year.",
                }
            ),
            400,
        )

    # Use a representative active student for context validation when available.
    students = scan_all(table, Attr("entityType").eq("STUDENT"))
    representative = next(
        (
            s
            for s in students
            if s.get("status") == "active"
            and all(s.get(k) == v for k, v in context.items())
        ),
        context,
    )
    valid, message = validate_config_subjects(table, representative, subject_ids)
    if not valid:
        return jsonify({"success": False, "message": message}), 400

    # Prevent overlapping duplicate configurations for the same academic context.
    existing = scan_configs(table)
    if any(all(c.get(k) == v for k, v in context.items()) for c in existing):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "A configuration already exists for this section, academic year, and semester.",
                }
            ),
            409,
        )

    config_id = str(uuid.uuid4())
    timestamp = now_iso()
    config = {
        "PK": f"SUBJECT_REGISTRATION_CONFIG#{config_id}",
        "SK": "PROFILE",
        "entityType": "SUBJECT_REGISTRATION_CONFIG",
        "configId": config_id,
        **context,
        "subjectIds": subject_ids,
        "availableSubjectIds": subject_ids,
        "compulsorySubjectIds": compulsory_ids,
        "electiveSubjectIds": elective_ids,
        "registrationStartDate": start_value,
        "registrationEndDate": end_value,
        "status": data.get("status", "draft"),
        "locked": bool(data.get("locked", False)),
        "createdBy": request.user.get("user_id"),
        "createdAt": timestamp,
        "updatedAt": timestamp,
    }
    if config["status"] not in ("draft", "open", "closed"):
        return (
            jsonify(
                {"success": False, "message": "Status must be draft, open, or closed."}
            ),
            400,
        )

    table.put_item(Item=config)
    return (
        jsonify(
            {
                "success": True,
                "message": "Configuration created.",
                "config": config_public_data(config),
            }
        ),
        201,
    )


@subject_registration_bp.route("/config/bulk-generate", methods=["POST"])
@token_required(["super_admin", "admin"])
def bulk_generate_subject_registration_configs():
    """Create closed registration configurations with semester-specific subjects."""
    data = request.get_json(silent=True) or {}
    course_id = str(data.get("courseId") or "").strip()
    department_id = str(data.get("departmentId") or "").strip()
    academic_year_id = str(data.get("academicYearId") or "").strip()
    start_value = data.get("registrationStartDate")
    end_value = data.get("registrationEndDate")

    if not all((course_id, department_id, academic_year_id, start_value, end_value)):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Course, department, academic year and registration dates are required.",
                }
            ),
            400,
        )

    start = parse_config_datetime(start_value)
    end = parse_config_datetime(end_value)
    if start is None or end is None or end <= start:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Valid registration start and end dates are required; end must be after start.",
                }
            ),
            400,
        )

    table = get_portal_table()
    students = scan_all(table, Attr("entityType").eq("STUDENT"))
    students = [
        student
        for student in students
        if str(student.get("status", "")).lower() == "active"
        and str(student.get("courseId") or "") == course_id
        and str(student.get("departmentId") or "") == department_id
        and str(student.get("academicYearId") or "") == academic_year_id
        and student.get("sectionId")
        and student.get("semesterId")
    ]
    if not students:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "No active students found for the selected course, department and academic year.",
                }
            ),
            404,
        )

    # Generate one configuration for each section + semester group.
    groups = {}
    for student in students:
        key = (str(student.get("sectionId")), str(student.get("semesterId")))
        groups.setdefault(key, []).append(student)

    master_subjects = scan_all(table, Attr("entityType").eq("SUBJECT"))
    subjects_by_id = {}
    for subject in master_subjects:
        subject_id = str(subject.get("subjectId") or "").strip()
        if not subject_id or str(subject.get("status", "active")).lower() != "active":
            continue
        subject_course = str(subject.get("courseId") or "").strip()
        subject_department = str(subject.get("departmentId") or "").strip()
        if subject_course and subject_course != course_id:
            continue
        if subject_department and subject_department != department_id:
            continue
        subjects_by_id[subject_id] = subject

    if not subjects_by_id:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "No active subjects found for the selected course and department.",
                }
            ),
            404,
        )

    existing_keys = {
        (
            str(config.get("sectionId") or ""),
            str(config.get("academicYearId") or ""),
            str(config.get("semesterId") or ""),
        )
        for config in scan_configs(table)
    }
    timestamp = now_iso()
    created, skipped, failed = [], [], []

    for (section_id, semester_id), group_students in groups.items():
        key = (section_id, academic_year_id, semester_id)
        if key in existing_keys:
            skipped.append(
                {
                    "sectionId": section_id,
                    "semesterId": semester_id,
                    "reason": "Configuration already exists. Existing configuration was not overwritten.",
                }
            )
            continue

        try:
            section = get_profile(table, "SECTION", section_id)
            semester = get_profile(table, "SEMESTER", semester_id)
            if not section:
                raise ValueError("Section profile not found.")
            if str(section.get("status", "active")).lower() != "active":
                raise ValueError("Section is inactive.")
            if str(section.get("academicYearId") or "") != academic_year_id:
                raise ValueError(
                    "Section does not belong to the selected academic year."
                )
            if not semester:
                raise ValueError("Semester profile not found.")
            if str(semester.get("academicYearId") or "") != academic_year_id:
                raise ValueError(
                    "Semester does not belong to the selected academic year."
                )

            representative = group_students[0]
            compulsory_ids, elective_ids = [], []

            for subject_id, subject in subjects_by_id.items():
                # A subject is allocated only to the exact semester it belongs to.
                subject_semester_id = str(subject.get("semesterId") or "").strip()
                if (
                    not subject_semester_id
                    or subject_semester_id != str(semester_id).strip()
                ):
                    continue

                valid, _reason = validate_subject_context(representative, subject)
                if not valid:
                    continue

                category = (
                    str(
                        subject.get("category")
                        or subject.get("subjectCategory")
                        or subject.get("subject_category")
                        or subject.get("category_type")
                        or "compulsory"
                    )
                    .strip()
                    .lower()
                )
                is_elective = (
                    category in ("elective", "optional", "elective subject")
                    or subject.get("isElective") is True
                    or subject.get("is_elective") is True
                )
                (elective_ids if is_elective else compulsory_ids).append(subject_id)

            allocated_ids = list(dict.fromkeys(compulsory_ids + elective_ids))
            if not allocated_ids:
                raise ValueError(
                    f"No active subjects found for semester {semester_id}. Check the SUBJECT records' semesterId values."
                )

            config_id = str(uuid.uuid4())
            config = {
                "PK": f"SUBJECT_REGISTRATION_CONFIG#{config_id}",
                "SK": "PROFILE",
                "entityType": "SUBJECT_REGISTRATION_CONFIG",
                "configId": config_id,
                "courseId": course_id,
                "departmentId": department_id,
                "sectionId": section_id,
                "academicYearId": academic_year_id,
                "semesterId": semester_id,
                "subjectIds": allocated_ids,
                "availableSubjectIds": allocated_ids,
                "compulsorySubjectIds": compulsory_ids,
                "electiveSubjectIds": elective_ids,
                "registrationStartDate": start_value,
                "registrationEndDate": end_value,
                "status": "closed",
                "locked": False,
                "allowStudentModification": True,
                "generationType": "bulk",
                "createdBy": request.user.get("user_id"),
                "createdAt": timestamp,
                "updatedAt": timestamp,
            }
            table.put_item(Item=config, ConditionExpression="attribute_not_exists(PK)")
            existing_keys.add(key)
            created.append(
                {
                    "configId": config_id,
                    "sectionId": section_id,
                    "semesterId": semester_id,
                    "compulsorySubjects": len(compulsory_ids),
                    "electiveSubjects": len(elective_ids),
                    "status": "closed",
                }
            )
        except Exception as exc:
            failed.append(
                {"sectionId": section_id, "semesterId": semester_id, "reason": str(exc)}
            )

    return (
        jsonify(
            {
                "success": True,
                "message": "Bulk registration configuration generation completed.",
                "summary": {
                    "totalGroups": len(groups),
                    "created": len(created),
                    "skipped": len(skipped),
                    "failed": len(failed),
                },
                "created": created,
                "skipped": skipped,
                "failed": failed,
            }
        ),
        200,
    )


@subject_registration_bp.route("/config", methods=["GET"])
@token_required(["super_admin", "admin"])
def list_subject_registration_configs():
    configs = scan_configs(get_portal_table())
    configs.sort(key=lambda c: c.get("createdAt", ""), reverse=True)
    return (
        jsonify(
            {
                "success": True,
                "configs": [config_public_data(c) for c in configs],
                "total": len(configs),
            }
        ),
        200,
    )

    # =========================================================


# DELETE EXISTING SUBJECT REGISTRATION CONFIGURATION
# =========================================================


@subject_registration_bp.route("/config/<config_id>", methods=["DELETE"])
@token_required(["super_admin", "admin"])
def delete_subject_registration_config(config_id):

    table = get_portal_table()

    config = get_config(table, config_id)

    if not config:
        return jsonify({"success": False, "message": "Configuration not found."}), 404

    # Prevent accidental deletion if students have already registered.
    registrations = scan_all(
        table,
        Attr("entityType").eq("SUBJECT_REGISTRATION")
        & Attr("sectionId").eq(config.get("sectionId"))
        & Attr("academicYearId").eq(config.get("academicYearId"))
        & Attr("semesterId").eq(config.get("semesterId"))
        & Attr("registrationStatus").eq("registered"),
    )

    if registrations:
        return (
            jsonify(
                {
                    "success": False,
                    "message": (
                        "Cannot delete this configuration because students "
                        "have already registered subjects under it."
                    ),
                    "registeredCount": len(registrations),
                }
            ),
            409,
        )

    table.delete_item(
        Key={"PK": f"SUBJECT_REGISTRATION_CONFIG#{config_id}", "SK": "PROFILE"}
    )

    return (
        jsonify(
            {
                "success": True,
                "message": "Subject registration configuration deleted successfully.",
                "deletedConfigId": config_id,
            }
        ),
        200,
    )


@subject_registration_bp.route("/config/<config_id>", methods=["GET"])
@token_required(["super_admin", "admin"])
def get_subject_registration_config(config_id):
    config = get_config(get_portal_table(), config_id)
    if not config:
        return jsonify({"success": False, "message": "Configuration not found."}), 404
    return jsonify({"success": True, "config": config_public_data(config)}), 200


@subject_registration_bp.route("/config/<config_id>", methods=["PUT"])
@token_required(["super_admin", "admin"])
def update_subject_registration_config(config_id):
    table = get_portal_table()
    config = get_config(table, config_id)
    if not config:
        return jsonify({"success": False, "message": "Configuration not found."}), 404
    if config.get("locked"):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Configuration is locked and cannot be edited.",
                }
            ),
            403,
        )

    data = request.get_json() or {}
    allowed = [
        "sectionId",
        "academicYearId",
        "semesterId",
        "subjectIds",
        "availableSubjectIds",
        "compulsorySubjectIds",
        "electiveSubjectIds",
        "registrationStartDate",
        "registrationEndDate",
    ]
    updated = {field: data[field] for field in allowed if field in data}
    if "subjectIds" in updated or "availableSubjectIds" in updated:
        subject_ids = updated.get("subjectIds", updated.get("availableSubjectIds"))
        if not isinstance(subject_ids, list):
            return (
                jsonify({"success": False, "message": "subjectIds must be a list."}),
                400,
            )
        subject_ids = list(
            dict.fromkeys(str(value).strip() for value in subject_ids if value)
        )
        updated["subjectIds"] = subject_ids
        updated["availableSubjectIds"] = subject_ids
    candidate = {**config, **updated}
    if "compulsorySubjectIds" in updated or "electiveSubjectIds" in updated:
        compulsory_ids = candidate.get("compulsorySubjectIds", []) or []
        elective_ids = candidate.get("electiveSubjectIds", []) or []
        if not isinstance(compulsory_ids, list) or not isinstance(elective_ids, list):
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "Subject category selections must be lists.",
                    }
                ),
                400,
            )
        compulsory_ids = list(
            dict.fromkeys(str(value).strip() for value in compulsory_ids if value)
        )
        elective_ids = list(
            dict.fromkeys(str(value).strip() for value in elective_ids if value)
        )
        if set(compulsory_ids) & set(elective_ids):
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "A subject cannot be both compulsory and elective.",
                    }
                ),
                400,
            )
        candidate["compulsorySubjectIds"] = compulsory_ids
        candidate["electiveSubjectIds"] = elective_ids
        candidate["subjectIds"] = list(dict.fromkeys(compulsory_ids + elective_ids))
        candidate["availableSubjectIds"] = candidate["subjectIds"]

    start = parse_config_datetime(candidate.get("registrationStartDate"))
    end = parse_config_datetime(candidate.get("registrationEndDate"))
    if not start or not end or end <= start:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Valid registration start and end dates are required.",
                }
            ),
            400,
        )

    context = {
        k: str(candidate.get(k, "")).strip()
        for k in ("sectionId", "academicYearId", "semesterId")
    }
    missing_context = [key for key, value in context.items() if not value]
    if missing_context:
        return (
            jsonify(
                {
                    "success": False,
                    "message": f"Missing required fields: {', '.join(missing_context)}",
                }
            ),
            400,
        )

    section = get_profile(table, "SECTION", context["sectionId"])
    if not section:
        return jsonify({"success": False, "message": "Section not found."}), 404

    if str(section.get("status", "active")).lower() != "active":
        return (
            jsonify({"success": False, "message": "Selected section is inactive."}),
            400,
        )

    if str(section.get("academicYearId", "")) != context["academicYearId"]:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Selected section does not belong to the selected academic year.",
                }
            ),
            400,
        )

    semester = get_profile(table, "SEMESTER", context["semesterId"])
    if not semester:
        return jsonify({"success": False, "message": "Semester not found."}), 404

    if str(semester.get("academicYearId", "")) != context["academicYearId"]:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Semester does not belong to the selected academic year.",
                }
            ),
            400,
        )

    valid, message = validate_config_subjects(
        table, context, get_allocated_subject_ids(candidate)
    )
    if not valid:
        return jsonify({"success": False, "message": message}), 400

    configs = scan_configs(table)
    if any(
        c.get("configId") != config_id
        and all(c.get(k) == v for k, v in context.items())
        for c in configs
    ):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Another configuration already exists for this context.",
                }
            ),
            409,
        )

    config.update(updated)
    config["updatedAt"] = now_iso()
    table.put_item(Item=config)
    return (
        jsonify(
            {
                "success": True,
                "message": "Configuration updated.",
                "config": config_public_data(config),
            }
        ),
        200,
    )


@subject_registration_bp.route("/config/<config_id>/status", methods=["PUT"])
@token_required(["super_admin", "admin"])
def set_subject_registration_config_status(config_id):

    table = get_portal_table()

    config = get_config(table, config_id)

    if not config:
        return jsonify({"success": False, "message": "Configuration not found."}), 404

    if config.get("locked"):
        return jsonify({"success": False, "message": "Configuration is locked."}), 403

    data = request.get_json() or {}

    status = data.get("status")

    if status not in ("draft", "open", "closed"):
        return (
            jsonify(
                {"success": False, "message": "Status must be draft, open, or closed."}
            ),
            400,
        )

    # Update configuration status
    config["status"] = status
    config["updatedAt"] = now_iso()

    table.put_item(Item=config)

    return (
        jsonify(
            {
                "success": True,
                "message": f"Configuration status changed to {status}.",
                "config": config_public_data(config),
            }
        ),
        200,
    )


@subject_registration_bp.route("/config/<config_id>/lock", methods=["PUT"])
@token_required(["super_admin", "admin"])
def set_subject_registration_config_lock(config_id):
    table = get_portal_table()
    config = get_config(table, config_id)
    if not config:
        return jsonify({"success": False, "message": "Configuration not found."}), 404
    locked = (request.get_json() or {}).get("locked")
    if not isinstance(locked, bool):
        return (
            jsonify({"success": False, "message": "locked must be true or false."}),
            400,
        )
    config["locked"] = locked
    config["updatedAt"] = now_iso()
    table.put_item(Item=config)
    return (
        jsonify(
            {
                "success": True,
                "message": "Configuration lock updated.",
                "config": config_public_data(config),
            }
        ),
        200,
    )


@subject_registration_bp.route("/student/config", methods=["GET"])
@token_required(["student"])
def get_student_registration_config():
    table = get_portal_table()
    student = find_student_by_user_id(table, request.user.get("user_id"))

    if not student:
        return jsonify({"success": False, "message": "Student profile not found."}), 404

    if student.get("status") != "active":
        return (
            jsonify({"success": False, "message": "Student account is inactive."}),
            403,
        )

    config = student_registration_config(table, student)

    if not config:
        return (
            jsonify(
                {
                    "success": True,
                    "config": None,
                    "availableSubjects": [],
                    "message": "No subject registration configuration found for your academic context.",
                }
            ),
            200,
        )

    # DEBUG: Check allocated subject semester IDs
    print("\n========== SUBJECT SEMESTER DEBUG ==========")

    print("CONFIG SEMESTER ID:", config.get("semesterId"))

    for subject_id in get_allocated_subject_ids(config):
        subject = get_profile(table, "SUBJECT", subject_id)

        if subject:
            print(
                {
                    "subjectName": subject.get("name"),
                    "subjectCode": subject.get("code"),
                    "semesterId": subject.get("semesterId"),
                    "academicYearId": subject.get("academicYearId"),
                }
            )

    print("========== END DEBUG ==========\n")

    # Keep your existing code below this point:
    subjects = []
    eligible_ids = []

    # Continue with your existing filtering and response code...

    subjects = []
    eligible_ids = []
    config_semester_id = str(config.get("semesterId") or "").strip()
    for subject_id in get_allocated_subject_ids(config):
        subject = get_profile(table, "SUBJECT", subject_id)
        if not subject or str(subject.get("status", "active")).lower() != "active":
            continue
        subject_semester_id = str(subject.get("semesterId") or "").strip()
        if not config_semester_id or subject_semester_id != config_semester_id:
            continue
        valid, _reason = validate_subject_context(student, subject)
        if not valid:
            continue
        subjects.append(subject)
        eligible_ids.append(subject_id)

    # Return a filtered config so stale historical allocations cannot leak
    # subjects from other semesters into the student's registration page.
    student_config = dict(config)
    student_config["subjectIds"] = eligible_ids
    student_config["availableSubjectIds"] = eligible_ids
    student_config["compulsorySubjectIds"] = [
        value
        for value in (config.get("compulsorySubjectIds") or [])
        if value in eligible_ids
    ]
    student_config["electiveSubjectIds"] = [
        value
        for value in (config.get("electiveSubjectIds") or [])
        if value in eligible_ids
    ]

    open_now, reason = registration_window_open(config)
    return (
        jsonify(
            {
                "success": True,
                "config": config_public_data(student_config, table=table),
                "availableSubjects": _json_safe_value(subjects),
                "subjects": _json_safe_value(subjects),
                "registrationOpenNow": open_now,
                "registrationMessage": reason,
            }
        ),
        200,
    )


# =========================================================
# STUDENT ELECTIVE REGISTRATION SUBMISSION
# =========================================================


@subject_registration_bp.route("/student/submit", methods=["POST"])
@token_required(["student"])
def submit_student_subject_registration():
    """Register any subjects selected from the admin-allocated subject list."""
    data = request.get_json() or {}
    subject_ids = data.get("subjectIds")
    if not isinstance(subject_ids, list):
        return jsonify({"success": False, "message": "subjectIds must be a list."}), 400
    if any(not isinstance(value, str) or not value.strip() for value in subject_ids):
        return jsonify({"success": False, "message": "Invalid subject IDs."}), 400
    subject_ids = [value.strip() for value in subject_ids]
    if not subject_ids:
        return (
            jsonify({"success": False, "message": "Select at least one subject."}),
            400,
        )
    if len(subject_ids) != len(set(subject_ids)):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Duplicate subject selections are not allowed.",
                }
            ),
            400,
        )

    table = get_portal_table()
    user_id = request.user.get("user_id")
    student = find_student_by_user_id(table, user_id)
    if not student:
        return jsonify({"success": False, "message": "Student profile not found."}), 404
    if student.get("status") != "active":
        return (
            jsonify({"success": False, "message": "Student account is inactive."}),
            403,
        )

    config = student_registration_config(table, student)
    if not config:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "No registration configuration found for your academic context.",
                }
            ),
            404,
        )
    if config.get("locked"):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Subject registration is locked by the administrator.",
                }
            ),
            403,
        )

    open_now, reason = registration_window_open(config)
    if not open_now:
        return jsonify({"success": False, "message": reason}), 403

    allowed_ids = set(get_allocated_subject_ids(config))
    invalid_ids = [
        subject_id for subject_id in subject_ids if subject_id not in allowed_ids
    ]
    if invalid_ids:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "You selected subjects that are not allocated by the administrator.",
                    "invalidSubjectIds": invalid_ids,
                }
            ),
            400,
        )

    selected_subjects = []
    for subject_id in subject_ids:
        subject = get_profile(table, "SUBJECT", subject_id)
        if not subject:
            return (
                jsonify(
                    {
                        "success": False,
                        "message": f"Subject {subject_id} was not found.",
                    }
                ),
                404,
            )
        if str(subject.get("status", "active")).lower() != "active":
            return (
                jsonify(
                    {
                        "success": False,
                        "message": f"{subject.get('name') or subject.get('subjectName') or subject_id} is inactive.",
                    }
                ),
                400,
            )
        config_semester_id = str(config.get("semesterId") or "").strip()
        subject_semester_id = str(subject.get("semesterId") or "").strip()
        if not config_semester_id or subject_semester_id != config_semester_id:
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "The selected subject does not belong to your semester.",
                    }
                ),
                400,
            )
        valid, validation_error = validate_subject_context(student, subject)
        if not valid:
            return jsonify({"success": False, "message": validation_error}), 400
        selected_subjects.append(subject)

    all_regs = scan_all(table, Attr("entityType").eq("SUBJECT_REGISTRATION"))
    active_context_regs = [
        record
        for record in all_regs
        if record.get("studentId") == student.get("studentId")
        and record.get("registrationStatus") == "registered"
        and record.get("academicYearId") == config.get("academicYearId")
        and record.get("semesterId") == config.get("semesterId")
        and record.get("sectionId") == config.get("sectionId")
    ]
    already_ids = {str(record.get("subjectId")) for record in active_context_regs}
    duplicate_ids = [
        subject_id for subject_id in subject_ids if subject_id in already_ids
    ]
    if duplicate_ids:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Some selected subjects are already registered. Refresh your page and select only unregistered subjects.",
                    "alreadyRegisteredSubjectIds": duplicate_ids,
                }
            ),
            409,
        )

    created = []
    try:
        for subject in selected_subjects:
            registration = create_registration(table, student, subject, user_id)
            created.append(registration)
    except Exception as error:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "An error occurred while saving subject registrations.",
                    "createdCount": len(created),
                    "error": str(error),
                }
            ),
            500,
        )

    return (
        jsonify(
            {
                "success": True,
                "message": "Your subject registration was submitted successfully.",
                "registrations": created,
                "total": len(created),
                "studentId": student.get("studentId"),
                "configId": config.get("configId"),
            }
        ),
        201,
    )
