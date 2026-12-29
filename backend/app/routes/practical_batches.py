import uuid
from datetime import datetime, timezone

from flask import Blueprint, request
from boto3.dynamodb.conditions import Attr

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


practical_batch_bp = Blueprint(
    "practical_batches",
    __name__,
    url_prefix="/practical-batches"
)


# =====================================================
# HELPERS
# =====================================================

def get_table_instance():
    return get_table(Config.PORTAL_TABLE)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_item(table, pk):
    response = table.get_item(
        Key={
            "PK": pk,
            "SK": "PROFILE"
        }
    )
    return response.get("Item")


def scan_entity(table, entity_type):
    items = []
    scan_kwargs = {
        "FilterExpression": Attr("entityType").eq(entity_type)
    }

    while True:
        response = table.scan(**scan_kwargs)
        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")
        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def response_error(message, status=400):
    return {
        "success": False,
        "message": message
    }, status


def get_scope(data):
    return {
        "courseId": str(data.get("courseId", "")).strip(),
        "sectionId": str(data.get("sectionId", "")).strip(),
        "academicYearId": str(data.get("academicYearId", "")).strip(),
        "semesterId": str(data.get("semesterId", "")).strip(),
        "subjectId": str(data.get("subjectId", "")).strip()
    }


def validate_scope(table, scope):
    required = [
        "courseId",
        "sectionId",
        "academicYearId",
        "semesterId",
        "subjectId"
    ]

    missing = [
        field for field in required
        if not scope.get(field)
    ]

    if missing:
        return f"Missing required fields: {', '.join(missing)}"

    course = get_item(table, f"COURSE#{scope['courseId']}")
    section = get_item(table, f"SECTION#{scope['sectionId']}")
    subject = get_item(table, f"SUBJECT#{scope['subjectId']}")
    academic_year = get_item(
        table,
        f"ACADEMIC_YEAR#{scope['academicYearId']}"
    )
    semester = get_item(
        table,
        f"SEMESTER#{scope['semesterId']}"
    )

    if not course:
        return "Course not found"

    if not section:
        return "Section not found"

    if not subject:
        return "Subject not found"

    if not academic_year:
        return "Academic year not found"

    if not semester:
        return "Semester not found"

    if section.get("status") != "active":
        return "Section is inactive"

    if subject.get("status") != "active":
        return "Subject is inactive"

    subject_type = str(
        subject.get("type") or subject.get("subjectType") or ""
    ).strip().lower()

    if subject_type not in ["practical", "lab"]:
        return "Batches can only be created for practical subjects"

    for field in [
        "courseId",
        "academicYearId",
        "semesterId"
    ]:
        if section.get(field) != scope[field]:
            return f"Section {field} does not match"

        if subject.get(field) != scope[field]:
            return f"Subject {field} does not match"

    if semester.get("academicYearId") != scope["academicYearId"]:
        return "Semester does not belong to the selected academic year"

    return None


def get_matching_students(table, scope):
    students = scan_entity(table, "STUDENT")

    return [
        student for student in students
        if student.get("status") == "active"
        and student.get("courseId") == scope["courseId"]
        and student.get("sectionId") == scope["sectionId"]
        and student.get("academicYearId") == scope["academicYearId"]
        and student.get("semesterId") == scope["semesterId"]
    ]


def get_active_batches(table, scope, exclude_batch_id=None):
    batches = scan_entity(table, "PRACTICAL_BATCH")

    return [
        batch for batch in batches
        if batch.get("status") == "active"
        and batch.get("courseId") == scope["courseId"]
        and batch.get("sectionId") == scope["sectionId"]
        and batch.get("academicYearId") == scope["academicYearId"]
        and batch.get("semesterId") == scope["semesterId"]
        and batch.get("subjectId") == scope["subjectId"]
        and batch.get("batchId") != exclude_batch_id
    ]


def validate_student_assignments(
    table,
    scope,
    student_ids,
    exclude_batch_id=None
):
    if not isinstance(student_ids, list):
        return "studentIds must be a list"

    if len(student_ids) != len(set(student_ids)):
        return "Duplicate student IDs are not allowed"

    eligible_students = get_matching_students(table, scope)

    eligible_ids = {
        student.get("studentId")
        for student in eligible_students
    }

    invalid_ids = [
        student_id for student_id in student_ids
        if student_id not in eligible_ids
    ]

    if invalid_ids:
        return "One or more students do not belong to this section and semester"

    active_batches = get_active_batches(
        table,
        scope,
        exclude_batch_id
    )

    already_assigned = set()

    for batch in active_batches:
        already_assigned.update(batch.get("studentIds", []))

    conflicts = [
        student_id for student_id in student_ids
        if student_id in already_assigned
    ]

    if conflicts:
        return "One or more students are already assigned to another active batch for this practical subject"

    return None


# =====================================================
# CREATE PRACTICAL BATCH
# =====================================================

@practical_batch_bp.post("/")
@token_required(["super_admin", "admin"])
def create_practical_batch():

    data = request.get_json(silent=True) or {}

    try:
        table = get_table_instance()

        scope = get_scope(data)

        batch_name = str(
            data.get("batchName", "")
        ).strip()

        student_ids = data.get("studentIds", [])

        if not batch_name:
            return response_error("Batch name is required")

        scope_error = validate_scope(table, scope)

        if scope_error:
            return response_error(scope_error)

        assignment_error = validate_student_assignments(
            table,
            scope,
            student_ids
        )

        if assignment_error:
            return response_error(assignment_error)

        existing_batches = get_active_batches(table, scope)

        duplicate_name = any(
            batch.get("batchName", "").lower() == batch_name.lower()
            for batch in existing_batches
        )

        if duplicate_name:
            return response_error(
                "A batch with this name already exists for this subject",
                409
            )

        batch_id = str(uuid.uuid4())
        timestamp = now_iso()

        batch = {
            "PK": f"PRACTICAL_BATCH#{batch_id}",
            "SK": "PROFILE",
            "entityType": "PRACTICAL_BATCH",

            "batchId": batch_id,
            "batchName": batch_name,

            "courseId": scope["courseId"],
            "sectionId": scope["sectionId"],
            "academicYearId": scope["academicYearId"],
            "semesterId": scope["semesterId"],
            "subjectId": scope["subjectId"],

            "studentIds": student_ids,
            "studentCount": len(student_ids),

            "status": "active",

            "createdAt": timestamp,
            "updatedAt": timestamp,
            "createdBy": request.user.get("user_id")
        }

        table.put_item(
            Item=batch,
            ConditionExpression="attribute_not_exists(PK)"
        )

        return {
            "success": True,
            "message": "Practical batch created successfully",
            "batch": batch
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to create practical batch",
            "error": str(error)
        }, 500


# =====================================================
# GET PRACTICAL BATCHES
# =====================================================

@practical_batch_bp.get("/")
@token_required(["super_admin", "admin"])
def get_practical_batches():

    try:
        table = get_table_instance()

        batches = scan_entity(table, "PRACTICAL_BATCH")

        course_id = request.args.get("courseId")
        section_id = request.args.get("sectionId")
        academic_year_id = request.args.get("academicYearId")
        semester_id = request.args.get("semesterId")
        subject_id = request.args.get("subjectId")

        filters = {
            "courseId": course_id,
            "sectionId": section_id,
            "academicYearId": academic_year_id,
            "semesterId": semester_id,
            "subjectId": subject_id
        }

        for field, value in filters.items():
            if value:
                batches = [
                    batch for batch in batches
                    if batch.get(field) == value
                ]

        batches.sort(
            key=lambda batch: batch.get("batchName", "").lower()
        )

        return {
            "success": True,
            "data": batches,
            "total": len(batches)
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load practical batches",
            "error": str(error)
        }, 500


# =====================================================
# GET STUDENTS AVAILABLE FOR A PRACTICAL SUBJECT
# =====================================================

@practical_batch_bp.get("/available-students")
@token_required(["super_admin", "admin"])
def get_available_students():

    try:
        table = get_table_instance()

        scope = get_scope(request.args)

        scope_error = validate_scope(table, scope)

        if scope_error:
            return response_error(scope_error)

        students = get_matching_students(table, scope)

        active_batches = get_active_batches(table, scope)

        assigned_ids = set()

        for batch in active_batches:
            assigned_ids.update(batch.get("studentIds", []))

        available = []

        for student in students:
            student_id = student.get("studentId")

            available.append({
                "studentId": student_id,
                "name": student.get("name"),
                "rollNumber": student.get("rollNumber"),
                "admissionNumber": student.get("admissionNumber"),
                "assigned": student_id in assigned_ids
            })

        available.sort(
            key=lambda student: str(student.get("rollNumber") or "")
        )

        return {
            "success": True,
            "data": available,
            "total": len(available)
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load students",
            "error": str(error)
        }, 500


# =====================================================
# GET SINGLE BATCH WITH STUDENTS
# =====================================================

@practical_batch_bp.get("/<batch_id>")
@token_required(["super_admin", "admin"])
def get_practical_batch(batch_id):

    try:
        table = get_table_instance()

        batch = get_item(
            table,
            f"PRACTICAL_BATCH#{batch_id}"
        )

        if not batch:
            return response_error("Practical batch not found", 404)

        student_ids = set(batch.get("studentIds", []))

        students = scan_entity(table, "STUDENT")

        batch_students = [
            {
                "studentId": student.get("studentId"),
                "name": student.get("name"),
                "rollNumber": student.get("rollNumber"),
                "admissionNumber": student.get("admissionNumber")
            }
            for student in students
            if student.get("studentId") in student_ids
        ]

        batch_students.sort(
            key=lambda student: str(student.get("rollNumber") or "")
        )

        return {
            "success": True,
            "batch": batch,
            "students": batch_students,
            "totalStudents": len(batch_students)
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to load practical batch",
            "error": str(error)
        }, 500


# =====================================================
# UPDATE BATCH / TRANSFER STUDENTS
# =====================================================

@practical_batch_bp.put("/<batch_id>")
@token_required(["super_admin", "admin"])
def update_practical_batch(batch_id):

    data = request.get_json(silent=True) or {}

    try:
        table = get_table_instance()

        batch = get_item(
            table,
            f"PRACTICAL_BATCH#{batch_id}"
        )

        if not batch:
            return response_error("Practical batch not found", 404)

        if batch.get("status") != "active":
            return response_error("Cannot update an inactive batch")

        scope = {
            "courseId": batch.get("courseId"),
            "sectionId": batch.get("sectionId"),
            "academicYearId": batch.get("academicYearId"),
            "semesterId": batch.get("semesterId"),
            "subjectId": batch.get("subjectId")
        }

        update_values = {}

        if "batchName" in data:
            batch_name = str(data.get("batchName", "")).strip()

            if not batch_name:
                return response_error("Batch name cannot be empty")

            other_batches = get_active_batches(
                table,
                scope,
                exclude_batch_id=batch_id
            )

            if any(
                item.get("batchName", "").lower() == batch_name.lower()
                for item in other_batches
            ):
                return response_error(
                    "Another batch already uses this name",
                    409
                )

            update_values["batchName"] = batch_name

        if "studentIds" in data:
            student_ids = data.get("studentIds")

            assignment_error = validate_student_assignments(
                table,
                scope,
                student_ids,
                exclude_batch_id=batch_id
            )

            if assignment_error:
                return response_error(assignment_error)

            update_values["studentIds"] = student_ids
            update_values["studentCount"] = len(student_ids)

        if not update_values:
            return response_error("No changes provided")

        update_values["updatedAt"] = now_iso()
        update_values["updatedBy"] = request.user.get("user_id")

        update_parts = []
        expression_values = {}

        for index, (field, value) in enumerate(update_values.items()):
            placeholder = f":value{index}"
            update_parts.append(f"{field} = {placeholder}")
            expression_values[placeholder] = value

        result = table.update_item(
            Key={
                "PK": f"PRACTICAL_BATCH#{batch_id}",
                "SK": "PROFILE"
            },
            UpdateExpression="SET " + ", ".join(update_parts),
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW"
        )

        return {
            "success": True,
            "message": "Practical batch updated successfully",
            "batch": result.get("Attributes", {})
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update practical batch",
            "error": str(error)
        }, 500


# =====================================================
# ACTIVATE / DEACTIVATE BATCH
# =====================================================

@practical_batch_bp.patch("/<batch_id>/status")
@token_required(["super_admin", "admin"])
def update_practical_batch_status(batch_id):

    data = request.get_json(silent=True) or {}

    status = str(data.get("status", "")).strip().lower()

    if status not in ["active", "inactive"]:
        return response_error(
            "Status must be active or inactive"
        )

    try:
        table = get_table_instance()

        batch = get_item(
            table,
            f"PRACTICAL_BATCH#{batch_id}"
        )

        if not batch:
            return response_error("Practical batch not found", 404)

        timestamp = now_iso()

        result = table.update_item(
            Key={
                "PK": f"PRACTICAL_BATCH#{batch_id}",
                "SK": "PROFILE"
            },
            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),
            ExpressionAttributeNames={
                "#status": "status"
            },
            ExpressionAttributeValues={
                ":status": status,
                ":updatedAt": timestamp,
                ":updatedBy": request.user.get("user_id")
            },
            ReturnValues="ALL_NEW"
        )

        return {
            "success": True,
            "message": f"Practical batch {status} successfully",
            "batch": result.get("Attributes", {})
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message": "Unable to update batch status",
            "error": str(error)
        }, 500