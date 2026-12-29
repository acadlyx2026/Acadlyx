from datetime import datetime, date

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


attendance_history_bp = Blueprint(
    "attendance_history",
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


def get_teacher_by_user_id(user_id):
    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=(
            "entityType = :entityType AND "
            "userId = :userId"
        ),
        ExpressionAttributeValues={
            ":entityType": "TEACHER",
            ":userId": user_id
        }
    )

    items = response.get("Items", [])

    return items[0] if items else None


def get_all_student_attendance(student_id):
    """
    Attendance records are stored using:

    PK = STUDENT#studentId
    SK = ATTENDANCE#date#sessionId
    """

    table = get_table(Config.ATTENDANCE_TABLE)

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


def calculate_statistics(records):
    total = len(records)

    present = sum(
        1 for record in records
        if record.get("status") == "present"
    )

    absent = sum(
        1 for record in records
        if record.get("status") == "absent"
    )

    late = sum(
        1 for record in records
        if record.get("status") == "late"
    )

    excused = sum(
        1 for record in records
        if record.get("status") == "excused"
    )

    # Present + Late are treated as attended.
    attended = present + late

    percentage = (
        round((attended / total) * 100, 2)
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


def filter_records(
    records,
    from_date=None,
    to_date=None,
    subject_id=None
):
    filtered = records

    if from_date:
        filtered = [
            record for record in filtered
            if record.get("date", "") >= from_date
        ]

    if to_date:
        filtered = [
            record for record in filtered
            if record.get("date", "") <= to_date
        ]

    if subject_id:
        filtered = [
            record for record in filtered
            if record.get("subjectId") == subject_id
        ]

    return filtered


# =========================================================
# STUDENT - MY ATTENDANCE
# =========================================================

@attendance_history_bp.get(
    "/student/attendance"
)
@token_required(["student"])
def student_attendance():

    try:
        user_id = request.user.get("user_id")

        student = get_student_by_user_id(user_id)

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

        records = get_all_student_attendance(
            student.get("studentId")
        )

        from_date = request.args.get("fromDate")
        to_date = request.args.get("toDate")
        subject_id = request.args.get("subjectId")

        records = filter_records(
            records,
            from_date,
            to_date,
            subject_id
        )

        statistics = calculate_statistics(records)

        records.sort(
            key=lambda record: record.get("date", ""),
            reverse=True
        )

        return {
            "success": True,
            "student": {
                "studentId": student.get("studentId"),
                "name": student.get("name"),
                "admissionNumber": student.get(
                    "admissionNumber"
                )
            },
            "statistics": statistics,
            "records": records
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to get attendance",
            "error": str(error)
        }, 500


# =========================================================
# STUDENT - SUBJECT-WISE ATTENDANCE
# =========================================================

@attendance_history_bp.get(
    "/student/attendance/subjects"
)
@token_required(["student"])
def student_subject_attendance():

    try:
        user_id = request.user.get("user_id")

        student = get_student_by_user_id(user_id)

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        records = get_all_student_attendance(
            student.get("studentId")
        )

        grouped = {}

        for record in records:

            subject_id = record.get("subjectId")

            if not subject_id:
                continue

            if subject_id not in grouped:
                grouped[subject_id] = []

            grouped[subject_id].append(record)

        subjects = []

        for subject_id, subject_records in grouped.items():

            statistics = calculate_statistics(
                subject_records
            )

            subject = get_portal_item(
                f"SUBJECT#{subject_id}"
            )

            subjects.append({
                "subjectId": subject_id,
                "subjectCode": (
                    subject.get("code")
                    if subject
                    else ""
                ),
                "subjectName": (
                    subject.get("name")
                    if subject
                    else ""
                ),
                **statistics
            })

        return {
            "success": True,
            "subjects": subjects
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to calculate subject "
                "attendance"
            ),
            "error": str(error)
        }, 500


# =========================================================
# STUDENT - ATTENDANCE HISTORY
# =========================================================

@attendance_history_bp.get(
    "/student/attendance/history"
)
@token_required(["student"])
def student_attendance_history():

    try:
        user_id = request.user.get("user_id")

        student = get_student_by_user_id(user_id)

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        records = get_all_student_attendance(
            student.get("studentId")
        )

        from_date = request.args.get("fromDate")
        to_date = request.args.get("toDate")
        subject_id = request.args.get("subjectId")

        records = filter_records(
            records,
            from_date,
            to_date,
            subject_id
        )

        records.sort(
            key=lambda record: (
                record.get("date", ""),
                record.get("createdAt", "")
            ),
            reverse=True
        )

        return {
            "success": True,
            "count": len(records),
            "records": records
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to get attendance history",
            "error": str(error)
        }, 500


# =========================================================
# TEACHER - STUDENT ATTENDANCE
# =========================================================

@attendance_history_bp.get(
    "/teacher/student-attendance/<student_id>"
)
@token_required(["teacher"])
def teacher_student_attendance(student_id):

    try:

        user_id = request.user.get("user_id")

        teacher = get_teacher_by_user_id(user_id)

        if not teacher:
            return {
                "success": False,
                "message": "Teacher profile not found"
            }, 404

        student = get_portal_item(
            f"STUDENT#{student_id}"
        )

        if not student:
            return {
                "success": False,
                "message": "Student not found"
            }, 404

        records = get_all_student_attendance(
            student_id
        )

        from_date = request.args.get("fromDate")
        to_date = request.args.get("toDate")
        subject_id = request.args.get("subjectId")

        records = filter_records(
            records,
            from_date,
            to_date,
            subject_id
        )

        statistics = calculate_statistics(records)

        records.sort(
            key=lambda record: record.get("date", ""),
            reverse=True
        )

        return {
            "success": True,
            "student": {
                "studentId": student_id,
                "name": student.get("name"),
                "admissionNumber": student.get(
                    "admissionNumber"
                ),
                "sectionId": student.get("sectionId")
            },
            "statistics": statistics,
            "records": records
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": (
                "Unable to get student attendance"
            ),
            "error": str(error)
        }, 500
        
# =========================================================
# ADMIN - ATTENDANCE RECORDS
# =========================================================

@attendance_history_bp.get("/admin/attendance")
@token_required(["admin", "super_admin"])
def admin_attendance():

    try:
        table = get_table(Config.ATTENDANCE_TABLE)

        # -------------------------------------------------
        # Get all attendance records
        # -------------------------------------------------

        response = table.scan()

        records = response.get("Items", [])

        # -------------------------------------------------
        # Handle DynamoDB pagination
        # -------------------------------------------------

        while response.get("LastEvaluatedKey"):

            response = table.scan(
                ExclusiveStartKey=response["LastEvaluatedKey"]
            )

            records.extend(
                response.get("Items", [])
            )

        # -------------------------------------------------
        # Only attendance records
        # -------------------------------------------------

        records = [
            record
            for record in records
            if record.get("entityType") == "ATTENDANCE"
        ]

        # -------------------------------------------------
        # Filters
        # -------------------------------------------------

        search = (
            request.args.get("search", "")
            .strip()
            .lower()
        )

        date_filter = request.args.get("date")
        status_filter = request.args.get("status")
        section_filter = request.args.get("sectionId")
        subject_filter = request.args.get("subjectId")

        # -------------------------------------------------
        # Enrich records
        # -------------------------------------------------

        enriched_records = []

        for record in records:

            student_id = record.get("studentId")
            subject_id = record.get("subjectId")
            section_id = record.get("sectionId")

            # Student
            student = None

            if student_id:
                student = get_portal_item(
                    f"STUDENT#{student_id}"
                )

            # Subject
            subject = None

            if subject_id:
                subject = get_portal_item(
                    f"SUBJECT#{subject_id}"
                )

            # Section
            section = None

            if section_id:
                section = get_portal_item(
                    f"SECTION#{section_id}"
                )

            student_name = (
                student.get("name")
                if student
                else ""
            )

            admission_number = (
                student.get("admissionNumber")
                if student
                else ""
            )

            subject_name = (
                subject.get("name")
                if subject
                else ""
            )

            subject_code = (
                subject.get("code")
                if subject
                else ""
            )

            section_name = (
                section.get("name")
                if section
                else ""
            )

            # -------------------------------------------------
            # Search filter
            # -------------------------------------------------

            if search:

                searchable_text = " ".join([
                    str(student_name),
                    str(admission_number),
                    str(subject_name),
                    str(subject_code),
                    str(section_name),
                ]).lower()

                if search not in searchable_text:
                    continue

            # -------------------------------------------------
            # Date filter
            # -------------------------------------------------

            if date_filter:
                if record.get("date") != date_filter:
                    continue

            # -------------------------------------------------
            # Status filter
            # -------------------------------------------------

            if status_filter:
                if record.get("status") != status_filter:
                    continue

            # -------------------------------------------------
            # Section filter
            # -------------------------------------------------

            if section_filter:

                if str(section_id) != str(
                    section_filter
                ):
                    continue

            # -------------------------------------------------
            # Subject filter
            # -------------------------------------------------

            if subject_filter:

                if str(subject_id) != str(
                    subject_filter
                ):
                    continue

            # -------------------------------------------------
            # Build Admin attendance record
            # -------------------------------------------------

            enriched_records.append({
                "attendanceId": record.get(
                    "attendanceId"
                ),

                "studentId": student_id,

                "studentName": student_name,

                "admissionNumber": admission_number,

                "subjectId": subject_id,

                "subjectCode": subject_code,

                "subjectName": subject_name,

                "sectionId": section_id,

                "sectionName": section_name,

                "sessionId": record.get(
                    "sessionId"
                ),

                "date": record.get(
                    "date"
                ),

                "status": record.get(
                    "status"
                ),

                "source": record.get(
                    "source"
                ),

                "createdAt": record.get(
                    "createdAt"
                ),

                "updatedAt": record.get(
                    "updatedAt"
                ),
            })

        # -------------------------------------------------
        # Sort newest first
        # -------------------------------------------------

        enriched_records.sort(
            key=lambda record: (
                record.get("date") or "",
                record.get("createdAt") or ""
            ),
            reverse=True
        )

        # -------------------------------------------------
        # Statistics
        # -------------------------------------------------

        total = len(enriched_records)

        present = sum(
            1
            for record in enriched_records
            if record.get("status") == "present"
        )

        absent = sum(
            1
            for record in enriched_records
            if record.get("status") == "absent"
        )

        late = sum(
            1
            for record in enriched_records
            if record.get("status") == "late"
        )

        excused = sum(
            1
            for record in enriched_records
            if record.get("status") == "excused"
        )

        return {
            "success": True,

            "count": total,

            "statistics": {
                "total": total,
                "present": present,
                "absent": absent,
                "late": late,
                "excused": excused,
            },

            "records": enriched_records,

            "data": enriched_records,
        }, 200

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to get attendance records",
            "error": str(error)
        }, 500
        
# =========================================================
# ADMIN - ATTENDANCE EXPORT
# =========================================================

@attendance_history_bp.get("/admin/attendance/export")
@token_required(["admin", "super_admin"])
def admin_attendance_export():

    try:
        from io import BytesIO
        from openpyxl import Workbook
        from flask import send_file

        table = get_table(Config.ATTENDANCE_TABLE)

        # -------------------------------------------------
        # Get all attendance records
        # -------------------------------------------------

        response = table.scan()

        records = response.get("Items", [])

        while response.get("LastEvaluatedKey"):

            response = table.scan(
                ExclusiveStartKey=response["LastEvaluatedKey"]
            )

            records.extend(
                response.get("Items", [])
            )

        # -------------------------------------------------
        # Only attendance records
        # -------------------------------------------------

        records = [
            record
            for record in records
            if record.get("entityType") == "ATTENDANCE"
        ]

        # -------------------------------------------------
        # Filters
        # -------------------------------------------------

        search = (
            request.args.get("search", "")
            .strip()
            .lower()
        )

        date_filter = request.args.get("date")
        status_filter = request.args.get("status")
        section_filter = request.args.get("sectionId")
        subject_filter = request.args.get("subjectId")

        export_records = []

        # -------------------------------------------------
        # Enrich records
        # -------------------------------------------------

        for record in records:

            student_id = record.get("studentId")
            subject_id = record.get("subjectId")
            section_id = record.get("sectionId")

            student = (
                get_portal_item(
                    f"STUDENT#{student_id}"
                )
                if student_id
                else None
            )

            subject = (
                get_portal_item(
                    f"SUBJECT#{subject_id}"
                )
                if subject_id
                else None
            )

            section = (
                get_portal_item(
                    f"SECTION#{section_id}"
                )
                if section_id
                else None
            )

            student_name = (
                student.get("name")
                if student
                else ""
            )

            admission_number = (
                student.get("admissionNumber")
                if student
                else ""
            )

            subject_name = (
                subject.get("name")
                if subject
                else ""
            )

            subject_code = (
                subject.get("code")
                if subject
                else ""
            )

            section_name = (
                section.get("name")
                if section
                else ""
            )

            # -------------------------------------------------
            # Search
            # -------------------------------------------------

            if search:

                searchable_text = " ".join([
                    str(student_name),
                    str(admission_number),
                    str(subject_name),
                    str(subject_code),
                    str(section_name),
                ]).lower()

                if search not in searchable_text:
                    continue

            # -------------------------------------------------
            # Date
            # -------------------------------------------------

            if date_filter:
                if record.get("date") != date_filter:
                    continue

            # -------------------------------------------------
            # Status
            # -------------------------------------------------

            if status_filter:
                if record.get("status") != status_filter:
                    continue

            # -------------------------------------------------
            # Section
            # -------------------------------------------------

            if section_filter:

                if str(section_id) != str(
                    section_filter
                ):
                    continue

            # -------------------------------------------------
            # Subject
            # -------------------------------------------------

            if subject_filter:

                if str(subject_id) != str(
                    subject_filter
                ):
                    continue

            export_records.append({
                "attendanceId": record.get(
                    "attendanceId"
                ),
                "studentName": student_name,
                "admissionNumber": admission_number,
                "subjectCode": subject_code,
                "subjectName": subject_name,
                "sectionName": section_name,
                "date": record.get("date"),
                "status": record.get("status"),
                "source": record.get("source"),
            })

        # -------------------------------------------------
        # Create Excel workbook
        # -------------------------------------------------

        workbook = Workbook()

        worksheet = workbook.active
        worksheet.title = "Attendance"

        headers = [
            "Attendance ID",
            "Student Name",
            "Admission Number",
            "Subject Code",
            "Subject",
            "Section",
            "Date",
            "Status",
            "Source",
        ]

        worksheet.append(headers)

        # -------------------------------------------------
        # Add records
        # -------------------------------------------------

        for record in export_records:

            worksheet.append([
                record["attendanceId"],
                record["studentName"],
                record["admissionNumber"],
                record["subjectCode"],
                record["subjectName"],
                record["sectionName"],
                record["date"],
                record["status"],
                record["source"],
            ])

        # -------------------------------------------------
        # Column widths
        # -------------------------------------------------

        widths = {
            "A": 38,
            "B": 25,
            "C": 20,
            "D": 16,
            "E": 35,
            "F": 20,
            "G": 15,
            "H": 15,
            "I": 15,
        }

        for column, width in widths.items():
            worksheet.column_dimensions[
                column
            ].width = width

        # -------------------------------------------------
        # Save to memory
        # -------------------------------------------------

        output = BytesIO()

        workbook.save(output)

        output.seek(0)

        # -------------------------------------------------
        # Download
        # -------------------------------------------------

        return send_file(
            output,
            as_attachment=True,
            download_name=(
                "attendance-report.xlsx"
            ),
            mimetype=(
                "application/vnd.openxmlformats-"
                "officedocument.spreadsheetml.sheet"
            ),
        )

    except Exception as error:

        return {
            "success": False,
            "message": "Unable to export attendance",
            "error": str(error)
        }, 500