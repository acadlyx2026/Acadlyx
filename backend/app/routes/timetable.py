import uuid
import traceback

from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required

timetable_bp = Blueprint("timetable", __name__, url_prefix="/superadmin")


DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


# =========================================================
# COMMON HELPERS
# =========================================================


def get_table_instance():
    return get_table(Config.PORTAL_TABLE)


def get_timestamp():
    return datetime.now(timezone.utc).isoformat()


def get_item(pk, sk="PROFILE"):
    return get_table_instance().get_item(Key={"PK": pk, "SK": sk}).get("Item")


def scan_all(filter_expression=None, expression_values=None, expression_names=None):

    table = get_table_instance()

    params = {}

    if filter_expression is not None:
        params["FilterExpression"] = filter_expression

    if expression_values:
        params["ExpressionAttributeValues"] = expression_values

    if expression_names:
        params["ExpressionAttributeNames"] = expression_names

    items = []

    while True:

        response = table.scan(**params)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        params["ExclusiveStartKey"] = last_key

    return items


def parse_time(value):

    try:
        return datetime.strptime(str(value).strip(), "%H:%M").time()

    except (ValueError, TypeError):
        return None


def validate_time_range(start, end):

    start_value = parse_time(start)
    end_value = parse_time(end)

    if not start_value or not end_value:
        return False, "Time must use HH:MM format"

    if start_value >= end_value:
        return False, "Start time must be before end time"

    return True, None


def intervals_overlap(start1, end1, start2, end2):

    return parse_time(start1) < parse_time(end2) and parse_time(start2) < parse_time(
        end1
    )


# =========================================================
# CONFLICT CHECKING
# =========================================================


def find_conflict(data, exclude_id=None):

    entries = scan_all(
        filter_expression="#entity = :entity",
        expression_names={"#entity": "entityType"},
        expression_values={":entity": "TIMETABLE"},
    )

    for item in entries:

        if exclude_id and item.get("timetableId") == exclude_id:
            continue

        if item.get("status", "active") != "active":
            continue

        if item.get("day") != data["day"]:
            continue

        if item.get("academicYearId") != data["academicYearId"]:
            continue

        if item.get("semesterId") != data["semesterId"]:
            continue

        if not intervals_overlap(
            data["startTime"],
            data["endTime"],
            item.get("startTime"),
            item.get("endTime"),
        ):
            continue

        if item.get("teacherId") == data["teacherId"]:
            return "Teacher already has another class during this time"

        if item.get("sectionId") == data["sectionId"]:
            return "Section already has another class during this time"

        if item.get("classroomId") == data["classroomId"]:
            return "Classroom is already booked during this time"

    return None


# =========================================================
# REFERENCE VALIDATION
# =========================================================


def validate_references(data):

    teacher = get_item(f"TEACHER#{data['teacherId']}")

    subject = get_item(f"SUBJECT#{data['subjectId']}")

    course = get_item(f"COURSE#{data['courseId']}")

    section = get_item(f"SECTION#{data['sectionId']}")

    classroom = get_item(f"CLASSROOM#{data['classroomId']}")

    academic_year = get_item(f"ACADEMIC_YEAR#{data['academicYearId']}")

    semester = get_item(f"SEMESTER#{data['semesterId']}")

    references = {
        "Teacher": teacher,
        "Subject": subject,
        "Course": course,
        "Section": section,
        "Classroom": classroom,
        "Academic Year": academic_year,
        "Semester": semester,
    }

    for name, item in references.items():

        if not item:
            return f"{name} not found"

    for name, item in references.items():

        if item.get("status") != "active":
            return f"{name} is inactive"

    # Subject belongs to selected course department.

    if subject.get("departmentId") != course.get("departmentId"):
        return "Subject does not belong to the selected course department"

    if subject.get("academicYearId") != data["academicYearId"]:
        return "Subject does not belong to the selected academic year"

    if subject.get("semesterId") != data["semesterId"]:
        return "Subject does not belong to the selected semester"

    # Section belongs to selected academic year.

    if section.get("academicYearId") != data["academicYearId"]:
        return "Section does not belong to the selected academic year"

    if semester.get("academicYearId") != data["academicYearId"]:
        return "Semester does not belong to the selected academic year"

    # Validate teacher assignment.

    assignments = scan_all(
        filter_expression=(
            "#entity = :entity AND "
            "teacherId = :teacher AND "
            "subjectId = :subject AND "
            "courseId = :course AND "
            "sectionId = :section AND "
            "academicYearId = :year AND "
            "semesterId = :semester"
        ),
        expression_names={"#entity": "entityType"},
        expression_values={
            ":entity": "TEACHER_ASSIGNMENT",
            ":teacher": data["teacherId"],
            ":subject": data["subjectId"],
            ":course": data["courseId"],
            ":section": data["sectionId"],
            ":year": data["academicYearId"],
            ":semester": data["semesterId"],
        },
    )

    valid_assignment = any(
        assignment.get("status") == "active" for assignment in assignments
    )

    if not valid_assignment:

        return (
            "No active teacher assignment exists for "
            "this subject, course, section and semester"
        )

    return None


# =========================================================
# NORMALIZE TIMETABLE DATA
# =========================================================


def normalize_timetable_data(data):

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
        "academicYearId",
        "semesterId",
    ]

    result = {}

    for field in required:

        value = data.get(field)

        if value is None or str(value).strip() == "":
            return None, f"{field} is required"

        result[field] = value

    result["day"] = str(result["day"]).strip().lower()

    if result["day"] not in DAYS:
        return None, "Invalid day"

    try:

        result["period"] = int(result["period"])

        if result["period"] <= 0:
            raise ValueError

    except (TypeError, ValueError):

        return None, "Period must be a positive integer"

    for field in [
        "teacherId",
        "subjectId",
        "courseId",
        "sectionId",
        "classroomId",
        "academicYearId",
        "semesterId",
    ]:

        result[field] = str(result[field]).strip()

    result["startTime"] = str(result["startTime"]).strip()

    result["endTime"] = str(result["endTime"]).strip()

    valid, error = validate_time_range(result["startTime"], result["endTime"])

    if not valid:
        return None, error

    result["durationMinutes"] = (
        datetime.combine(datetime.today(), parse_time(result["endTime"]))
        - datetime.combine(datetime.today(), parse_time(result["startTime"]))
    ).seconds // 60

    return result, None


# =========================================================
# CREATE TIMETABLE
# =========================================================


@timetable_bp.post("/timetable")
@token_required(["super_admin"])
def create_timetable():

    try:

        data = request.get_json(silent=True) or {}

        timetable_data, error = normalize_timetable_data(data)

        if error:

            return {"success": False, "message": error}, 400

        error = validate_references(timetable_data)

        if error:

            return {"success": False, "message": error}, 400

        # Get department from course.

        course = get_item(f"COURSE#{timetable_data['courseId']}")

        if not course:

            return {"success": False, "message": "Course not found"}, 404

        department_id = course.get("departmentId")

        if not department_id:

            return {"success": False, "message": "Course department is missing"}, 400

        timetable_data["departmentId"] = department_id

        # Check conflicts.

        conflict = find_conflict(timetable_data)

        if conflict:

            return {"success": False, "message": conflict}, 409

        timetable_id = str(uuid.uuid4())

        now = get_timestamp()

        timetable = {
            "PK": f"TIMETABLE#{timetable_id}",
            "SK": "PROFILE",
            "entityType": "TIMETABLE",
            "timetableId": timetable_id,
            **timetable_data,
            "status": "active",
            "publicationStatus": "draft",
            "createdAt": now,
            "updatedAt": now,
            "createdBy": request.user.get("user_id"),
            "updatedBy": request.user.get("user_id"),
        }

        get_table_instance().put_item(Item=timetable)

        return {
            "success": True,
            "message": "Timetable created successfully",
            "data": timetable,
        }, 201

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to create timetable",
            "error": str(error),
        }, 500


# =========================================================
# GET ALL TIMETABLES
# =========================================================


@timetable_bp.get("/timetable")
@token_required(["super_admin"])
def get_timetables():

    try:

        items = scan_all(
            filter_expression="#entity = :entity",
            expression_names={"#entity": "entityType"},
            expression_values={":entity": "TIMETABLE"},
        )

        return {"success": True, "count": len(items), "data": items}, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to fetch timetable",
            "error": str(error),
        }, 500


# =========================================================
# GET TIMETABLE BY ID
# =========================================================


@timetable_bp.get("/timetable/<timetable_id>")
@token_required(["super_admin"])
def get_timetable(timetable_id):

    try:

        timetable = get_item(f"TIMETABLE#{timetable_id}")

        if not timetable:

            return {"success": False, "message": "Timetable not found"}, 404

        return {"success": True, "data": timetable}, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to fetch timetable",
            "error": str(error),
        }, 500


# =========================================================
# UPDATE TIMETABLE
# =========================================================


@timetable_bp.put("/timetable/<timetable_id>")
@token_required(["super_admin"])
def update_timetable(timetable_id):

    try:

        existing = get_item(f"TIMETABLE#{timetable_id}")

        if not existing:

            return {"success": False, "message": "Timetable not found"}, 404

        if existing.get("publicationStatus") == "published":

            return {
                "success": False,
                "message": (
                    "Published timetable cannot be edited directly. "
                    "Create a new draft version."
                ),
            }, 409

        data = request.get_json(silent=True) or {}

        merged = {
            field: existing.get(field)
            for field in [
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
        }

        merged.update(data)

        timetable_data, error = normalize_timetable_data(merged)

        if error:

            return {"success": False, "message": error}, 400

        error = validate_references(timetable_data)

        if error:

            return {"success": False, "message": error}, 400

        course = get_item(f"COURSE#{timetable_data['courseId']}")

        if not course:

            return {"success": False, "message": "Course not found"}, 404

        department_id = course.get("departmentId")

        if not department_id:

            return {"success": False, "message": "Course department is missing"}, 400

        timetable_data["departmentId"] = department_id

        conflict = find_conflict(timetable_data, exclude_id=timetable_id)

        if conflict:

            return {"success": False, "message": conflict}, 409

        now = get_timestamp()

        update_fields = {
            **timetable_data,
            "updatedAt": now,
            "updatedBy": request.user.get("user_id"),
        }

        expression_names = {}
        expression_values = {}
        update_parts = []

        for index, (field, value) in enumerate(update_fields.items()):

            name_key = f"#field{index}"
            value_key = f":value{index}"

            expression_names[name_key] = field
            expression_values[value_key] = value

            update_parts.append(f"{name_key} = {value_key}")

        response = get_table_instance().update_item(
            Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW",
        )

        return {
            "success": True,
            "message": "Timetable updated successfully",
            "data": response.get("Attributes"),
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to update timetable",
            "error": str(error),
        }, 500


# =========================================================
# UPDATE TIMETABLE STATUS
# =========================================================


@timetable_bp.put("/timetable/<timetable_id>/status")
@token_required(["super_admin"])
def update_timetable_status(timetable_id):

    try:

        data = request.get_json(silent=True) or {}

        status = str(data.get("status", "")).strip().lower()

        if status not in ["active", "inactive"]:

            return {
                "success": False,
                "message": "Status must be active or inactive",
            }, 400

        existing = get_item(f"TIMETABLE#{timetable_id}")

        if not existing:

            return {"success": False, "message": "Timetable not found"}, 404

        response = get_table_instance().update_item(
            Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": get_timestamp(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        return {
            "success": True,
            "message": "Timetable status updated successfully",
            "data": response.get("Attributes"),
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to update timetable status",
            "error": str(error),
        }, 500


# =========================================================
# PUBLISH INDIVIDUAL TIMETABLE
# =========================================================


@timetable_bp.put("/timetable/<timetable_id>/publish")
@token_required(["super_admin"])
def publish_timetable(timetable_id):

    try:

        table = get_table_instance()

        existing = get_item(f"TIMETABLE#{timetable_id}")

        if not existing:

            return {"success": False, "message": "Timetable not found"}, 404

        if existing.get("status") != "active":

            return {
                "success": False,
                "message": "Inactive timetable cannot be published",
            }, 400

        if existing.get("publicationStatus") == "published":

            return {
                "success": True,
                "message": "Timetable is already published",
                "data": existing,
            }, 200

        response = table.update_item(
            Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
            UpdateExpression=(
                "SET publicationStatus = :published, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeValues={
                ":published": "published",
                ":updatedAt": get_timestamp(),
                ":updatedBy": request.user.get("user_id"),
            },
            ReturnValues="ALL_NEW",
        )

        return {
            "success": True,
            "message": "Timetable published successfully",
            "data": response.get("Attributes"),
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to publish timetable",
            "error": str(error),
        }, 500


# =========================================================
# PUBLISH GENERATED TIMETABLE VERSION
# =========================================================


@timetable_bp.put("/timetable/version/<version_id>/publish")
@token_required(["super_admin"])
def publish_timetable_version(version_id):

    try:

        table = get_table_instance()

        entries = scan_all(
            filter_expression=(
                "#entity = :entity AND " "timetableVersionId = :versionId"
            ),
            expression_names={"#entity": "entityType"},
            expression_values={":entity": "TIMETABLE", ":versionId": version_id},
        )

        if not entries:

            return {"success": False, "message": "Timetable version not found"}, 404

        # Validate every entry before publishing.

        inactive_entries = [item for item in entries if item.get("status") != "active"]

        if inactive_entries:

            return {
                "success": False,
                "message": (
                    "This timetable version contains inactive entries. "
                    "Activate or correct them before publishing."
                ),
                "inactiveCount": len(inactive_entries),
            }, 400

        now = get_timestamp()

        user_id = request.user.get("user_id")

        published_count = 0

        for item in entries:

            timetable_id = item.get("timetableId")

            if not timetable_id:
                continue

            table.update_item(
                Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
                UpdateExpression=(
                    "SET publicationStatus = :published, "
                    "updatedAt = :updatedAt, "
                    "updatedBy = :updatedBy"
                ),
                ExpressionAttributeValues={
                    ":published": "published",
                    ":updatedAt": now,
                    ":updatedBy": user_id,
                },
            )

            published_count += 1

        return {
            "success": True,
            "message": "Timetable version published successfully",
            "timetableVersionId": version_id,
            "publishedCount": published_count,
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to publish timetable version",
            "error": str(error),
        }, 500


# =========================================================
# PUBLISH TIMETABLE BY ACADEMIC CONTEXT
# =========================================================


@timetable_bp.post("/timetable/publish")
@token_required(["super_admin"])
def publish_timetable_by_context():

    try:
        data = request.get_json(silent=True) or {}

        academic_year_id = data.get("academicYearId")
        semester_id = data.get("semesterId")
        section_id = data.get("sectionId")

        if not all([academic_year_id, semester_id, section_id]):
            return {
                "success": False,
                "message": ("Academic year, semester and section are required"),
            }, 400

        table = get_table_instance()

        entries = scan_all(
            filter_expression="#entity = :entity",
            expression_names={"#entity": "entityType"},
            expression_values={":entity": "TIMETABLE"},
        )

        matching_entries = []

        for item in entries:

            if item.get("status") != "active":
                continue

            if str(item.get("academicYearId")) != str(academic_year_id):
                continue

            if str(item.get("semesterId")) != str(semester_id):
                continue

            if str(item.get("sectionId")) != str(section_id):
                continue

            matching_entries.append(item)

        if not matching_entries:
            return {
                "success": False,
                "message": "No active timetable entries found",
            }, 404

        now = get_timestamp()

        published_count = 0

        for item in matching_entries:

            timetable_id = item.get("timetableId")

            if not timetable_id:
                continue

            table.update_item(
                Key={"PK": f"TIMETABLE#{timetable_id}", "SK": "PROFILE"},
                UpdateExpression=(
                    "SET publicationStatus = :published, "
                    "updatedAt = :updatedAt, "
                    "updatedBy = :updatedBy"
                ),
                ExpressionAttributeValues={
                    ":published": "published",
                    ":updatedAt": now,
                    ":updatedBy": request.user.get("user_id"),
                },
            )

            published_count += 1

        return {
            "success": True,
            "message": "Timetable published successfully",
            "publishedCount": published_count,
        }, 200

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to publish timetable",
            "error": str(error),
        }, 500


# =========================================================
# AUTOMATIC TIMETABLE GENERATION HELPERS
# =========================================================


def _number(value):

    try:
        return int(value or 0)

    except (TypeError, ValueError):
        return int(float(value or 0))


def _get_all_entities(entity_type):

    return scan_all(
        filter_expression="#entity = :entity",
        expression_names={"#entity": "entityType"},
        expression_values={":entity": entity_type},
    )


def _to_minutes(value):

    parsed = datetime.strptime(value, "%H:%M")

    return parsed.hour * 60 + parsed.minute


def _to_clock(minutes):

    return f"{minutes // 60:02d}:" f"{minutes % 60:02d}"


def _overlaps_slot(start, end, entries):

    for entry in entries:

        if (
            start < _to_minutes(entry["endTime"])
            and _to_minutes(entry["startTime"]) < end
        ):
            return True

    return False


# =========================================================
# GENERATE AVAILABLE TIME SLOTS
# =========================================================


def _generate_slots(config):

    start = _to_minutes(config["collegeStartTime"])

    end = _to_minutes(config["collegeEndTime"])

    period_minutes = int(config.get("periodMinutes", 60))

    if period_minutes != 60:

        raise ValueError("Acadlyx currently requires 60-minute timetable periods.")

    breaks = config.get("breaks", [])

    normalized_breaks = []

    for item in breaks:

        break_start = _to_minutes(item["startTime"])

        break_end = _to_minutes(item["endTime"])

        if break_start >= break_end:
            raise ValueError("Invalid break time.")

        normalized_breaks.append((break_start, break_end))

    slots = []

    current = start
    period = 1

    while current + period_minutes <= end:

        slot_end = current + period_minutes

        blocked = any(
            current < break_end and break_start < slot_end
            for break_start, break_end in normalized_breaks
        )

        if not blocked:

            slots.append(
                {
                    "period": period,
                    "startTime": _to_clock(current),
                    "endTime": _to_clock(slot_end),
                }
            )

        current = slot_end
        period += 1

    return slots


# =========================================================
# CLASSROOM MATCHING
# =========================================================


def _room_matches(room, practical, department_id, student_count):

    if room.get("status") != "active":
        return False

    capacity = _number(room.get("capacity"))

    if capacity and capacity < student_count:
        return False

    if room.get("departmentId") not in (department_id, None, ""):
        return False

    room_type = str(room.get("type", "")).strip().lower()

    if practical and room_type not in ("laboratory", "lab"):
        return False

    if not practical and room_type in ("laboratory", "lab"):
        return False

    return True


# =========================================================
# COUNT STUDENTS
# =========================================================


def _count_students(students, assignment, course):

    department_id = course.get("departmentId")

    return sum(
        1
        for student in students
        if str(student.get("sectionId")) == str(assignment.get("sectionId"))
        and str(student.get("departmentId")) == str(department_id)
        and str(student.get("academicYearId")) == str(assignment.get("academicYearId"))
        and str(student.get("semesterId")) == str(assignment.get("semesterId"))
        and student.get("status") == "active"
    )


# =========================================================
# CHECK SCHEDULE CONFLICTS DURING GENERATION
# =========================================================


def _can_place(candidate, scheduled):

    for existing in scheduled:

        if existing["day"] != candidate["day"]:
            continue

        if not (
            _to_minutes(candidate["startTime"]) < _to_minutes(existing["endTime"])
            and _to_minutes(existing["startTime"]) < _to_minutes(candidate["endTime"])
        ):
            continue

        if existing["teacherId"] == candidate["teacherId"]:
            return False

        if existing["sectionId"] == candidate["sectionId"]:
            return False

        if existing["classroomId"] == candidate["classroomId"]:
            return False

    return True


# =========================================================
# SUBJECT SESSION GENERATION
# =========================================================


def _subject_sessions(subject):

    sessions = []

    lecture_hours = _number(subject.get("lectureHours"))

    tutorial_hours = _number(subject.get("tutorialHours"))

    practical_hours = _number(subject.get("practicalHours"))

    # Theory: 1 hour.

    for _ in range(lecture_hours):

        sessions.append({"sessionType": "theory", "durationMinutes": 60})

    # Tutorial: 1 hour.

    for _ in range(tutorial_hours):

        sessions.append({"sessionType": "tutorial", "durationMinutes": 60})

    # Practical: 2 continuous hours.

    if practical_hours % 2 != 0:

        raise ValueError(
            f"Subject {subject.get('name')} has an odd number "
            "of practical hours. Practical sessions require "
            "two continuous hours."
        )

    for _ in range(practical_hours // 2):

        sessions.append({"sessionType": "practical", "durationMinutes": 120})

    return sessions


# =========================================================
# AUTOMATIC TIMETABLE GENERATION
# =========================================================


@timetable_bp.post("/timetable/generate")
@token_required(["super_admin"])
def generate_timetable():

    try:

        data = request.get_json(silent=True) or {}

        required = [
            "academicYearId",
            "semesterId",
            "workingDays",
            "collegeStartTime",
            "collegeEndTime",
        ]

        missing = [field for field in required if not data.get(field)]

        if missing:

            return {
                "success": False,
                "message": "Missing timetable configuration",
                "fields": missing,
            }, 400

        academic_year_id = str(data["academicYearId"])

        semester_id = str(data["semesterId"])

        working_days = [str(day).strip().lower() for day in data["workingDays"]]

        if not working_days or any(day not in DAYS for day in working_days):

            return {"success": False, "message": "Invalid working days"}, 400

        if len(set(working_days)) != len(working_days):

            return {
                "success": False,
                "message": "Duplicate working days are not allowed",
            }, 400

        # Generate slots.

        slots = _generate_slots(data)

        if not slots:

            return {"success": False, "message": "No available timetable slots"}, 400

        # Fetch entities.

        courses = _get_all_entities("COURSE")

        subjects = _get_all_entities("SUBJECT")

        sections = _get_all_entities("SECTION")

        assignments = _get_all_entities("TEACHER_ASSIGNMENT")

        classrooms = _get_all_entities("CLASSROOM")

        students = _get_all_entities("STUDENT")

        # -------------------------------------------------
        # FILTER SECTIONS
        # -------------------------------------------------

        selected_sections = [
            section
            for section in sections
            if section.get("academicYearId") == academic_year_id
            and section.get("status") == "active"
        ]

        # -------------------------------------------------
        # FILTER ASSIGNMENTS
        # -------------------------------------------------

        selected_assignments = [
            assignment
            for assignment in assignments
            if assignment.get("academicYearId") == academic_year_id
            and assignment.get("semesterId") == semester_id
            and assignment.get("status") == "active"
        ]

        # -------------------------------------------------
        # FILTER SUBJECTS
        # -------------------------------------------------

        selected_subjects = {
            subject["subjectId"]: subject
            for subject in subjects
            if subject.get("academicYearId") == academic_year_id
            and subject.get("semesterId") == semester_id
            and subject.get("status") == "active"
        }

        if not selected_sections:

            return {
                "success": False,
                "message": ("No active sections found for this academic year"),
            }, 404

        if not selected_assignments:

            return {
                "success": False,
                "message": ("No teacher assignments found for this semester"),
            }, 404

        # -------------------------------------------------
        # CREATE LOOKUP MAPS
        # -------------------------------------------------

        course_map = {course["courseId"]: course for course in courses}

        section_map = {section["sectionId"]: section for section in selected_sections}

        classroom_list = [room for room in classrooms if room.get("status") == "active"]

        scheduled = []

        failures = []

        # -------------------------------------------------
        # PROCESS ASSIGNMENTS
        # -------------------------------------------------

        for assignment in selected_assignments:

            subject = selected_subjects.get(assignment.get("subjectId"))

            section = section_map.get(assignment.get("sectionId"))

            course = course_map.get(assignment.get("courseId"))

            if not subject or not section or not course:

                failures.append(
                    {
                        "assignmentId": assignment.get("assignmentId"),
                        "reason": "Subject, section or course not found",
                    }
                )

                continue

            # -------------------------------------------------
            # DEPARTMENT VALIDATION
            # -------------------------------------------------

            if subject.get("departmentId") != course.get("departmentId"):

                failures.append(
                    {
                        "assignmentId": assignment.get("assignmentId"),
                        "reason": ("Subject department does not match course"),
                    }
                )

                continue

            # -------------------------------------------------
            # COUNT STUDENTS
            # -------------------------------------------------

            student_count = _count_students(students, assignment, course)

            if student_count == 0:

                failures.append(
                    {
                        "assignmentId": assignment.get("assignmentId"),
                        "reason": ("No active students found for this section"),
                    }
                )

                continue

            # -------------------------------------------------
            # CREATE SUBJECT SESSIONS
            # -------------------------------------------------

            try:

                sessions = _subject_sessions(subject)

                if not sessions:
                    failures.append(
                        {
                            "assignmentId": assignment.get("assignmentId"),
                            "subjectId": subject.get("subjectId"),
                            "subjectName": subject.get("name"),
                            "reason": (
                                "Subject has no lecture, tutorial or practical hours. "
                                "Please configure subject hours before generating the timetable."
                            ),
                        }
                    )
                    continue

            except ValueError as exc:

                failures.append(
                    {"subjectId": subject.get("subjectId"), "reason": str(exc)}
                )

                continue

            # -------------------------------------------------
            # SCHEDULE EACH SESSION
            # -------------------------------------------------

            for session in sessions:

                practical = session["sessionType"] == "practical"

                department_id = course.get("departmentId")

                suitable_rooms = [
                    room
                    for room in classroom_list
                    if _room_matches(room, practical, department_id, student_count)
                ]

                if not suitable_rooms:

                    failures.append(
                        {
                            "subject": subject.get("name"),
                            "section": section.get("name"),
                            "reason": (
                                "No suitable active classroom/laboratory "
                                "with sufficient capacity"
                            ),
                        }
                    )

                    continue

                placed = False

                for day in working_days:

                    for index, slot in enumerate(slots):

                        # Practical sessions require two continuous hours.

                        if session["durationMinutes"] == 120:

                            if index + 1 >= len(slots):
                                continue

                            next_slot = slots[index + 1]

                            if _to_minutes(slot["endTime"]) != _to_minutes(
                                next_slot["startTime"]
                            ):
                                continue

                            end_time = next_slot["endTime"]

                        else:

                            end_time = slot["endTime"]

                        for room in suitable_rooms:

                            candidate = {
                                "day": day,
                                "period": slot["period"],
                                "startTime": slot["startTime"],
                                "endTime": end_time,
                                "durationMinutes": (session["durationMinutes"]),
                                "teacherId": assignment["teacherId"],
                                "assignmentId": assignment["assignmentId"],
                                "subjectId": subject["subjectId"],
                                "courseId": assignment["courseId"],
                                "departmentId": department_id,
                                "sectionId": assignment["sectionId"],
                                "classroomId": room["classroomId"],
                                "academicYearId": academic_year_id,
                                "semesterId": semester_id,
                                "sessionType": session["sessionType"],
                            }

                            if _can_place(candidate, scheduled):

                                scheduled.append(candidate)

                                placed = True

                                break

                        if placed:
                            break

                    if placed:
                        break

                if not placed:

                    failures.append(
                        {
                            "subject": subject.get("name"),
                            "section": section.get("name"),
                            "sessionType": session["sessionType"],
                            "reason": "No conflict-free slot available",
                        }
                    )

        # -------------------------------------------------
        # CHECK GENERATED RESULT
        # -------------------------------------------------

        if not scheduled:

            return {
                "success": False,
                "message": "Unable to generate timetable",
                "failures": failures,
            }, 400

        # -------------------------------------------------
        # SAVE GENERATED DRAFT VERSION
        # -------------------------------------------------

        version_id = str(uuid.uuid4())

        now = get_timestamp()

        table = get_table_instance()

        with table.batch_writer() as batch:

            for entry in scheduled:

                timetable_id = str(uuid.uuid4())

                batch.put_item(
                    Item={
                        "PK": f"TIMETABLE#{timetable_id}",
                        "SK": "PROFILE",
                        "entityType": "TIMETABLE",
                        "timetableId": timetable_id,
                        "timetableVersionId": version_id,
                        **entry,
                        "status": "active",
                        "publicationStatus": "draft",
                        "createdAt": now,
                        "updatedAt": now,
                        "createdBy": request.user.get("user_id"),
                    }
                )

        return {
            "success": True,
            "message": "Timetable draft generated",
            "timetableVersionId": version_id,
            "scheduledCount": len(scheduled),
            "failureCount": len(failures),
            "data": scheduled,
            "failures": failures,
        }, 201

    except Exception as error:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Timetable generation failed",
            "error": str(error),
        }, 500
