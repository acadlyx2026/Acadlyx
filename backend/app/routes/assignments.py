import uuid
from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


assignment_bp = Blueprint(
    "assignments",
    __name__,
    url_prefix="/admin"
)


# ============================================================
# HELPERS
# ============================================================

def get_item(pk, sk="PROFILE"):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": pk,
            "SK": sk
        }
    )

    return response.get("Item")


def code_exists(assignment_code):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression="assignmentCode = :code",
        ExpressionAttributeValues={
            ":code": assignment_code
        }
    )

    return len(response.get("Items", [])) > 0


# ============================================================
# CREATE ASSIGNMENT
# ============================================================

@assignment_bp.post("/assignments")
@token_required(["admin"])
def create_assignment():
    data = request.get_json(silent=True) or {}

    teacher_id = str(
        data.get("teacherId", "")
    ).strip()

    subject_id = str(
        data.get("subjectId", "")
    ).strip()

    course_id = str(
        data.get("courseId", "")
    ).strip()

    section_id = str(
        data.get("sectionId", "")
    ).strip()

    academic_year_id = str(
        data.get("academicYearId", "")
    ).strip()

    semester_id = str(
        data.get("semesterId", "")
    ).strip()

    required_fields = {
        "teacherId": teacher_id,
        "subjectId": subject_id,
        "courseId": course_id,
        "sectionId": section_id,
        "academicYearId": academic_year_id,
        "semesterId": semester_id
    }

    missing = [
        field
        for field, value in required_fields.items()
        if not value
    ]

    if missing:
        return {
            "success": False,
            "message": "Required fields are missing",
            "fields": missing
        }, 400

    try:
        # --------------------------------------------------------
        # Validate teacher
        # --------------------------------------------------------

        teacher = get_item(
            f"TEACHER#{teacher_id}"
        )

        if not teacher:
            return {
                "success": False,
                "message": "Teacher not found"
            }, 404

        # --------------------------------------------------------
        # Validate subject
        # --------------------------------------------------------

        subject = get_item(
            f"SUBJECT#{subject_id}"
        )

        if not subject:
            return {
                "success": False,
                "message": "Subject not found"
            }, 404

        # --------------------------------------------------------
        # Validate course
        # --------------------------------------------------------

        course = get_item(
            f"COURSE#{course_id}"
        )

        if not course:
            return {
                "success": False,
                "message": "Course not found"
            }, 404

        # --------------------------------------------------------
        # Validate section
        # --------------------------------------------------------

        section = get_item(
            f"SECTION#{section_id}"
        )

        if not section:
            return {
                "success": False,
                "message": "Section not found"
            }, 404

        # --------------------------------------------------------
        # Validate academic year
        # --------------------------------------------------------

        academic_year = get_item(
            f"ACADEMIC_YEAR#{academic_year_id}"
        )

        if not academic_year:
            return {
                "success": False,
                "message": "Academic Year not found"
            }, 404

        # --------------------------------------------------------
        # Validate semester
        # --------------------------------------------------------

        semester = get_item(
            f"SEMESTER#{semester_id}"
        )

        if not semester:
            return {
                "success": False,
                "message": "Semester not found"
            }, 404

        # --------------------------------------------------------
        # Active checks
        # --------------------------------------------------------

        if teacher.get("status") != "active":
            return {
                "success": False,
                "message": "Teacher is inactive"
            }, 400

        if subject.get("status") != "active":
            return {
                "success": False,
                "message": "Subject is inactive"
            }, 400

        # --------------------------------------------------------
        # Relationship validation
        # --------------------------------------------------------

        if course.get(
            "departmentId"
        ) != subject.get(
            "departmentId"
        ):
            return {
                "success": False,
                "message":
                    "Subject does not belong to the selected course department"
            }, 400

        if section.get(
            "courseId"
        ) != course_id:
            return {
                "success": False,
                "message":
                    "Section does not belong to the selected course"
            }, 400

        if section.get(
            "academicYearId"
        ) != academic_year_id:
            return {
                "success": False,
                "message":
                    "Section does not belong to the selected academic year"
            }, 400

        if section.get(
            "semesterId"
        ) != semester_id:
            return {
                "success": False,
                "message":
                    "Section does not belong to the selected semester"
            }, 400

        if semester.get(
            "academicYearId"
        ) != academic_year_id:
            return {
                "success": False,
                "message":
                    "Semester does not belong to the selected academic year"
            }, 400

        table = get_table(
            Config.PORTAL_TABLE
        )

        # --------------------------------------------------------
        # Duplicate assignment check
        # --------------------------------------------------------

        existing = table.scan(
            FilterExpression=(
                "entityType = :entityType AND "
                "teacherId = :teacherId AND "
                "subjectId = :subjectId AND "
                "sectionId = :sectionId AND "
                "academicYearId = :academicYearId AND "
                "semesterId = :semesterId"
            ),
            ExpressionAttributeValues={
                ":entityType":
                    "TEACHER_ASSIGNMENT",
                ":teacherId":
                    teacher_id,
                ":subjectId":
                    subject_id,
                ":sectionId":
                    section_id,
                ":academicYearId":
                    academic_year_id,
                ":semesterId":
                    semester_id
            }
        )

        if existing.get("Items"):
            return {
                "success": False,
                "message":
                    "This teacher is already assigned to this subject and section"
            }, 409

        # --------------------------------------------------------
        # Create assignment
        # --------------------------------------------------------

        assignment_id = str(
            uuid.uuid4()
        )

        now = datetime.now(
            timezone.utc
        ).isoformat()

        assignment = {
            "PK":
                f"ASSIGNMENT#{assignment_id}",

            "SK":
                "PROFILE",

            "entityType":
                "TEACHER_ASSIGNMENT",

            "assignmentId":
                assignment_id,

            "teacherId":
                teacher_id,

            "subjectId":
                subject_id,

            "courseId":
                course_id,

            "sectionId":
                section_id,

            "academicYearId":
                academic_year_id,

            "semesterId":
                semester_id,

            "status":
                "active",

            "createdAt":
                now,

            "updatedAt":
                now,

            "createdBy":
                request.user.get(
                    "user_id"
                ),

            "updatedBy":
                request.user.get(
                    "user_id"
                )
        }

        table.put_item(
            Item=assignment
        )

        return {
            "success": True,
            "message":
                "Teacher-subject assignment created successfully",
            "data":
                assignment
        }, 201

    except Exception as error:
        return {
            "success": False,
            "message":
                "Unable to create teacher-subject assignment",
            "error":
                str(error)
        }, 500


# ============================================================
# GET ALL ASSIGNMENTS
# ============================================================

@assignment_bp.get("/assignments")
@token_required(["admin"])
def get_assignments():
    try:
        table = get_table(
            Config.PORTAL_TABLE
        )

        response = table.scan(
            FilterExpression=
                "entityType = :entityType",
            ExpressionAttributeValues={
                ":entityType":
                    "TEACHER_ASSIGNMENT"
            }
        )

        return {
            "success": True,
            "data":
                response.get(
                    "Items",
                    []
                )
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message":
                "Unable to fetch assignments",
            "error":
                str(error)
        }, 500


# ============================================================
# GET SINGLE ASSIGNMENT
# ============================================================

@assignment_bp.get(
    "/assignments/<assignment_id>"
)
@token_required(["admin"])
def get_assignment(assignment_id):
    try:
        assignment = get_item(
            f"ASSIGNMENT#{assignment_id}"
        )

        if not assignment:
            return {
                "success": False,
                "message":
                    "Assignment not found"
            }, 404

        return {
            "success": True,
            "data":
                assignment
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message":
                "Unable to fetch assignment",
            "error":
                str(error)
        }, 500


# ============================================================
# UPDATE ASSIGNMENT
# ============================================================

@assignment_bp.put(
    "/assignments/<assignment_id>"
)
@token_required(["admin"])
def update_assignment(assignment_id):
    data = request.get_json(
        silent=True
    ) or {}

    allowed_fields = [
        "teacherId",
        "subjectId",
        "courseId",
        "sectionId",
        "academicYearId",
        "semesterId"
    ]

    updates = {
        field: data[field]
        for field in allowed_fields
        if field in data
    }

    if not updates:
        return {
            "success": False,
            "message":
                "No fields provided for update"
        }, 400

    try:
        table = get_table(
            Config.PORTAL_TABLE
        )

        existing = get_item(
            f"ASSIGNMENT#{assignment_id}"
        )

        if not existing:
            return {
                "success": False,
                "message":
                    "Assignment not found"
            }, 404

        now = datetime.now(
            timezone.utc
        ).isoformat()

        expression_parts = []

        expression_values = {
            ":updatedAt":
                now,

            ":updatedBy":
                request.user.get(
                    "user_id"
                )
        }

        expression_names = {}

        for index, (
            field,
            value
        ) in enumerate(
            updates.items()
        ):
            name_key = f"#f{index}"
            value_key = f":v{index}"

            expression_names[
                name_key
            ] = field

            expression_values[
                value_key
            ] = str(value).strip()

            expression_parts.append(
                f"{name_key} = {value_key}"
            )

        expression_parts.extend([
            "updatedAt = :updatedAt",
            "updatedBy = :updatedBy"
        ])

        response = table.update_item(
            Key={
                "PK":
                    f"ASSIGNMENT#{assignment_id}",
                "SK":
                    "PROFILE"
            },

            UpdateExpression=
                "SET " +
                ", ".join(
                    expression_parts
                ),

            ExpressionAttributeNames=
                expression_names,

            ExpressionAttributeValues=
                expression_values,

            ReturnValues=
                "ALL_NEW"
        )

        return {
            "success": True,
            "message":
                "Assignment updated successfully",
            "data":
                response.get(
                    "Attributes"
                )
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message":
                "Unable to update assignment",
            "error":
                str(error)
        }, 500


# ============================================================
# UPDATE ASSIGNMENT STATUS
# ============================================================

@assignment_bp.put(
    "/assignments/<assignment_id>/status"
)
@token_required(["admin"])
def update_assignment_status(
    assignment_id
):
    data = request.get_json(
        silent=True
    ) or {}

    status = str(
        data.get(
            "status",
            ""
        )
    ).strip().lower()

    if status not in [
        "active",
        "inactive"
    ]:
        return {
            "success": False,
            "message":
                "Status must be active or inactive"
        }, 400

    try:
        table = get_table(
            Config.PORTAL_TABLE
        )

        existing = get_item(
            f"ASSIGNMENT#{assignment_id}"
        )

        if not existing:
            return {
                "success": False,
                "message":
                    "Assignment not found"
            }, 404

        now = datetime.now(
            timezone.utc
        ).isoformat()

        response = table.update_item(
            Key={
                "PK":
                    f"ASSIGNMENT#{assignment_id}",

                "SK":
                    "PROFILE"
            },

            UpdateExpression=(
                "SET #status = :status, "
                "updatedAt = :updatedAt, "
                "updatedBy = :updatedBy"
            ),

            ExpressionAttributeNames={
                "#status":
                    "status"
            },

            ExpressionAttributeValues={
                ":status":
                    status,

                ":updatedAt":
                    now,

                ":updatedBy":
                    request.user.get(
                        "user_id"
                    )
            },

            ReturnValues=
                "ALL_NEW"
        )

        return {
            "success": True,
            "message":
                f"Assignment {status} successfully",
            "data":
                response.get(
                    "Attributes"
                )
        }, 200

    except Exception as error:
        return {
            "success": False,
            "message":
                "Unable to update assignment status",
            "error":
                str(error)
        }, 500