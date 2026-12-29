from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


shortage_bp = Blueprint(
    "shortage",
    __name__
)


# =========================================================
# HELPERS
# =========================================================

def get_portal_item(pk, sk="PROFILE"):
    table = get_table(Config.PORTAL_TABLE)

    response = table.get_item(
        Key={
            "PK": pk,
            "SK": sk
        }
    )

    return response.get("Item")


def get_student_by_user_id(user_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "userId = :userId"
        ),
        ExpressionAttributeValues={
            ":entityType": "STUDENT",
            ":userId": user_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def get_all_students():
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType"
        ),
        ExpressionAttributeValues={
            ":entityType": "STUDENT"
        }
    )

    return response.get("Items", [])


def get_student_attendance(student_id):
    table = get_table(
        Config.ATTENDANCE_TABLE
    )

    response = table.query(
        KeyConditionExpression=(
            "PK = :pk AND "
            "begins_with(SK, :prefix)"
        ),
        ExpressionAttributeValues={
            ":pk": f"STUDENT#{student_id}",
            ":prefix": "ATTENDANCE#"
        }
    )

    return response.get("Items", [])


def get_minimum_attendance():
    table = get_table(
        Config.PORTAL_TABLE
    )

    response = table.get_item(
        Key={
            "PK": "SYSTEM#SETTINGS",
            "SK": "ATTENDANCE_RULES"
        }
    )

    settings = response.get("Item")

    if not settings:
        return 75

    value = settings.get(
        "minimumAttendancePercentage",
        75
    )

    try:
        return float(value)
    except (TypeError, ValueError):
        return 75


def calculate_statistics(records):

    total = len(records)

    present = sum(
        1
        for record in records
        if record.get("status") == "present"
    )

    late = sum(
        1
        for record in records
        if record.get("status") == "late"
    )

    absent = sum(
        1
        for record in records
        if record.get("status") == "absent"
    )

    excused = sum(
        1
        for record in records
        if record.get("status") == "excused"
    )

    attended = present + late

    percentage = (
        round(
            (attended / total) * 100,
            2
        )
        if total > 0
        else 0
    )

    return {
        "totalClasses": total,
        "present": present,
        "absent": absent,
        "late": late,
        "excused": excused,
        "attended": attended,
        "attendancePercentage": percentage
    }


def calculate_shortage(
    statistics,
    minimum_percentage
):

    percentage = statistics[
        "attendancePercentage"
    ]

    is_shortage = (
        statistics["totalClasses"] > 0
        and percentage < minimum_percentage
    )

    shortage_percentage = max(
        round(
            minimum_percentage - percentage,
            2
        ),
        0
    )

    return {
        "isShortage": is_shortage,
        "shortagePercentage": shortage_percentage,
        "minimumRequired": minimum_percentage
    }


# =========================================================
# STUDENT - MY SHORTAGE
# =========================================================

@shortage_bp.get(
    "/student/shortage"
)
@token_required(["student"])
def student_shortage():

    try:

        user_id = request.user.get(
            "user_id"
        )

        student = get_student_by_user_id(
            user_id
        )

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        if student.get("status") != "active":
            return {
                "success": False,
                "message": "Student account is inactive"
            }, 403

        student_id = student.get(
            "studentId"
        )

        minimum = get_minimum_attendance()

        records = get_student_attendance(
            student_id
        )

        overall_statistics = calculate_statistics(
            records
        )

        shortage = calculate_shortage(
            overall_statistics,
            minimum
        )

        # ---------------------------------------------
        # Subject-wise shortage
        # ---------------------------------------------

        grouped = {}

        for record in records:

            subject_id = record.get(
                "subjectId"
            )

            if not subject_id:
                continue

            grouped.setdefault(
                subject_id,
                []
            ).append(record)

        subjects = []

        for subject_id, subject_records in grouped.items():

            statistics = calculate_statistics(
                subject_records
            )

            shortage_data = calculate_shortage(
                statistics,
                minimum
            )

            subject = get_portal_item(
                f"SUBJECT#{subject_id}"
            )

            subjects.append({
                "subjectId": subject_id,
                "subjectCode": (
                    subject.get("code", "")
                    if subject
                    else ""
                ),
                "subjectName": (
                    subject.get("name", "")
                    if subject
                    else ""
                ),
                **statistics,
                **shortage_data
            })

        shortage_subjects = [
            subject
            for subject in subjects
            if subject["isShortage"]
        ]

        return {
            "success": True,
            "minimumAttendancePercentage": minimum,
            "student": {
                "studentId": student_id,
                "name": student.get("name", ""),
                "admissionNumber": student.get(
                    "admissionNumber",
                    ""
                )
            },
            "overall": {
                **overall_statistics,
                **shortage
            },
            "subjects": subjects,
            "shortageSubjects": shortage_subjects,
            "shortageCount": len(
                shortage_subjects
            )
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to calculate shortage",
            "error": str(error)
        }, 500


# =========================================================
# ADMIN / SUPER ADMIN - SHORTAGE LIST
# =========================================================

@shortage_bp.get(
    "/admin/shortage"
)
@token_required(["admin", "super_admin"])
def admin_shortage():

    try:

        minimum = get_minimum_attendance()

        students = get_all_students()

        shortage_students = []

        for student in students:

            if student.get("status") != "active":
                continue

            student_id = student.get(
                "studentId"
            )

            records = get_student_attendance(
                student_id
            )

            statistics = calculate_statistics(
                records
            )

            shortage = calculate_shortage(
                statistics,
                minimum
            )

            if shortage["isShortage"]:

                shortage_students.append({
                    "studentId": student_id,
                    "name": student.get(
                        "name",
                        ""
                    ),
                    "admissionNumber": student.get(
                        "admissionNumber",
                        ""
                    ),
                    "departmentId": student.get(
                        "departmentId",
                        ""
                    ),
                    "courseId": student.get(
                        "courseId",
                        ""
                    ),
                    "sectionId": student.get(
                        "sectionId",
                        ""
                    ),
                    **statistics,
                    **shortage
                })

        shortage_students.sort(
            key=lambda item: item[
                "attendancePercentage"
            ]
        )

        return {
            "success": True,
            "minimumAttendancePercentage": minimum,
            "shortageCount": len(
                shortage_students
            ),
            "students": shortage_students
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get shortage list"
            ),
            "error": str(error)
        }, 500