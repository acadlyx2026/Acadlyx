from boto3.dynamodb.conditions import Attr

from app.config import Config
from app.services.dynamodb_service import get_table


ATTENDANCE_THRESHOLD = 75


# =========================================================
# DYNAMODB HELPERS
# =========================================================

def scan_all_items(table, filter_expression):
    """
    Scan all matching DynamoDB records.
    Handles DynamoDB pagination.
    """

    response = table.scan(
        FilterExpression=filter_expression
    )

    items = response.get("Items", [])

    while response.get("LastEvaluatedKey"):
        response = table.scan(
            FilterExpression=filter_expression,
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        items.extend(response.get("Items", []))

    return items


def get_all_attendance():
    table = get_table(Config.ATTENDANCE_TABLE)

    return scan_all_items(
        table,
        Attr("entityType").eq("ATTENDANCE")
    )


def get_all_sessions():
    table = get_table(Config.ATTENDANCE_TABLE)

    return scan_all_items(
        table,
        Attr("entityType").eq("ATTENDANCE_SESSION")
    )


def get_all_students():
    table = get_table(Config.PORTAL_TABLE)

    return scan_all_items(
        table,
        Attr("entityType").eq("STUDENT")
    )


def get_all_subjects():
    table = get_table(Config.PORTAL_TABLE)

    return scan_all_items(
        table,
        Attr("entityType").eq("SUBJECT")
    )


# =========================================================
# ATTENDANCE REPORT
# =========================================================

def build_attendance_report(
    student_id=None,
    subject_id=None,
    section_id=None,
    teacher_id=None,
    department_id=None,
    from_date=None,
    to_date=None,
    status=None
):
    attendance = get_all_attendance()
    sessions = get_all_sessions()
    students = get_all_students()
    subjects = get_all_subjects()

    # -----------------------------------------------------
    # LOOKUP MAPS
    # -----------------------------------------------------

    session_map = {
        item.get("sessionId"): item
        for item in sessions
        if item.get("sessionId")
    }

    student_map = {
        item.get("studentId"): item
        for item in students
        if item.get("studentId")
    }

    subject_map = {
        item.get("subjectId"): item
        for item in subjects
        if item.get("subjectId")
    }

    rows = []

    # -----------------------------------------------------
    # PROCESS ATTENDANCE
    # -----------------------------------------------------

    for record in attendance:

        record_student_id = record.get("studentId")
        record_subject_id = record.get("subjectId")
        record_section_id = record.get("sectionId")
        record_date = record.get("date", "")

        session = session_map.get(
            record.get("sessionId"),
            {}
        )

        student = student_map.get(
            record_student_id,
            {}
        )

        subject = subject_map.get(
            record_subject_id,
            {}
        )

        record_teacher_id = (
            session.get("teacherId")
            or record.get("markedBy")
            or ""
        )

        record_department_id = student.get(
            "departmentId",
            ""
        )

        record_status = str(
            record.get("status", "")
        ).strip().lower()

        # -------------------------------------------------
        # FILTERS
        # -------------------------------------------------

        if student_id and record_student_id != student_id:
            continue

        if subject_id and record_subject_id != subject_id:
            continue

        if section_id and record_section_id != section_id:
            continue

        if teacher_id and record_teacher_id != teacher_id:
            continue

        if department_id and record_department_id != department_id:
            continue

        if status and record_status != str(status).lower():
            continue

        if from_date and record_date < from_date:
            continue

        if to_date and record_date > to_date:
            continue

        # -------------------------------------------------
        # REPORT ROW
        # -------------------------------------------------

        rows.append({

            "attendanceId": record.get(
                "attendanceId", ""
            ),

            "studentId": record_student_id or "",

            "studentName": student.get(
                "name", ""
            ),

            "admissionNumber": student.get(
                "admissionNumber", ""
            ),

            "subjectId": record_subject_id or "",

            "subjectCode": (
                subject.get("code")
                or subject.get("subjectCode")
                or ""
            ),

            "subjectName": (
                subject.get("name")
                or subject.get("subjectName")
                or ""
            ),

            "sectionId": record_section_id or "",

            "teacherId": record_teacher_id,

            "date": record_date,

            "status": record_status,

            "source": record.get(
                "source", ""
            ),

            "createdAt": record.get(
                "createdAt", ""
            )
        })

    # -----------------------------------------------------
    # SORT
    # -----------------------------------------------------

    rows.sort(
        key=lambda item: (
            item.get("date", ""),
            item.get("studentName", ""),
            item.get("subjectName", "")
        ),
        reverse=True
    )

    return rows


# =========================================================
# ATTENDANCE SUMMARY
# =========================================================

def calculate_summary(rows):

    total = len(rows)

    present = sum(
        1 for row in rows
        if str(row.get("status", "")).lower() == "present"
    )

    absent = sum(
        1 for row in rows
        if str(row.get("status", "")).lower() == "absent"
    )

    late = sum(
        1 for row in rows
        if str(row.get("status", "")).lower() == "late"
    )

    excused = sum(
        1 for row in rows
        if str(row.get("status", "")).lower() == "excused"
    )

    # Present and Late count as attended.
    attended = present + late

    percentage = (
        round((attended / total) * 100, 2)
        if total > 0
        else 0
    )

    shortage = percentage < ATTENDANCE_THRESHOLD

    return {

        # Existing compatibility
        "total": total,
        "percentage": percentage,

        # Dashboard fields
        "totalClasses": total,
        "attendancePercentage": percentage,

        # Attendance counts
        "present": present,
        "absent": absent,
        "late": late,
        "excused": excused,
        "attended": attended,

        # Attendance shortage
        "shortage": shortage
    }


# =========================================================
# STUDENT SUMMARY
# =========================================================

def build_student_summary(student_id, rows):

    student_rows = [
        row for row in rows
        if row.get("studentId") == student_id
    ]

    return calculate_summary(student_rows)


# =========================================================
# SUBJECT SUMMARY
# =========================================================

def build_subject_summary(rows):
    """
    Calculate attendance separately for each subject.
    """

    subjects = {}

    for row in rows:

        subject_id = row.get("subjectId")

        if not subject_id:
            continue

        if subject_id not in subjects:

            subjects[subject_id] = {
                "subjectId": subject_id,

                "subjectCode": row.get(
                    "subjectCode", ""
                ),

                "subjectName": row.get(
                    "subjectName", ""
                ),

                "rows": []
            }

        subjects[subject_id]["rows"].append(row)

    result = []

    for subject in subjects.values():

        summary = calculate_summary(
            subject["rows"]
        )

        result.append({

            "subjectId": subject["subjectId"],

            "subjectCode": subject["subjectCode"],

            "subjectName": subject["subjectName"],

            **summary
        })

    result.sort(
        key=lambda item: item.get("subjectName", "").lower()
    )

    return result
