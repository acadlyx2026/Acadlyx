import csv
import io
import os
import uuid

from flask import Blueprint, request, send_file

from openpyxl import Workbook

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

from app.config import Config
from app.services.report_service import (
    build_attendance_report,
    calculate_summary,
    build_subject_summary,
)
from app.utils.auth import token_required

reports_bp = Blueprint("reports", __name__, url_prefix="/reports")


def get_filters():
    return {
        "student_id": request.args.get("studentId"),
        "subject_id": request.args.get("subjectId"),
        "section_id": request.args.get("sectionId"),
        "teacher_id": request.args.get("teacherId"),
        "department_id": request.args.get("departmentId"),
        "from_date": request.args.get("fromDate"),
        "to_date": request.args.get("toDate"),
        "status": request.args.get("status"),
    }


def validate_date_filters(filters):
    from_date = filters.get("from_date")
    to_date = filters.get("to_date")

    if from_date:
        try:
            from datetime import datetime

            datetime.strptime(from_date, "%Y-%m-%d")
        except ValueError:
            return "fromDate must use YYYY-MM-DD format"

    if to_date:
        try:
            from datetime import datetime

            datetime.strptime(to_date, "%Y-%m-%d")
        except ValueError:
            return "toDate must use YYYY-MM-DD format"

    if from_date and to_date and from_date > to_date:
        return "fromDate cannot be greater than toDate"

    return None


def check_report_access(filters):
    role = request.user.get("role")
    user_id = request.user.get("user_id")

    # Students can only see their own reports.
    if role == "student":
        filters["student_id"] = get_student_id_from_user(user_id)

        if not filters["student_id"]:
            return False, "Student profile not found"

    # Teachers can only access their own classes.
    if role == "teacher":
        filters["teacher_id"] = get_teacher_id_from_user(user_id)

        if not filters["teacher_id"]:
            return False, "Teacher profile not found"

    return True, None


def get_student_id_from_user(user_id):
    from app.config import Config
    from app.services.dynamodb_service import get_table

    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=("entityType = :entityType AND " "userId = :userId"),
        ExpressionAttributeValues={":entityType": "STUDENT", ":userId": user_id},
    )

    items = response.get("Items", [])

    return items[0].get("studentId") if items else None


def get_teacher_id_from_user(user_id):
    from app.config import Config
    from app.services.dynamodb_service import get_table

    table = get_table(Config.PORTAL_TABLE)

    response = table.scan(
        FilterExpression=("entityType = :entityType AND " "userId = :userId"),
        ExpressionAttributeValues={":entityType": "TEACHER", ":userId": user_id},
    )

    items = response.get("Items", [])

    return items[0].get("teacherId") if items else None


@reports_bp.get("/attendance")
@token_required(["super_admin", "admin", "teacher", "student"])
def attendance_report():

    filters = get_filters()

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = build_attendance_report(**filters)

    summary = calculate_summary(rows)

    return {"success": True, "summary": summary, "count": len(rows), "rows": rows}, 200


@reports_bp.get("/student/<student_id>")
@token_required(["super_admin", "admin", "teacher", "student"])
def student_report(student_id):

    role = request.user.get("role")

    if role == "student":
        own_student_id = get_student_id_from_user(request.user.get("user_id"))

        if own_student_id != student_id:
            return {"success": False, "message": "Access denied"}, 403

    filters = get_filters()
    filters["student_id"] = student_id

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    rows = build_attendance_report(**filters)
    summary = calculate_summary(rows)

    return {
        "success": True,
        "studentId": student_id,
        "summary": summary,
        "rows": rows,
    }, 200


@reports_bp.get("/subject/<subject_id>")
@token_required(["super_admin", "admin", "teacher"])
def subject_report(subject_id):

    filters = get_filters()
    filters["subject_id"] = subject_id

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = build_attendance_report(**filters)
    summary = calculate_summary(rows)

    return {
        "success": True,
        "subjectId": subject_id,
        "summary": summary,
        "rows": rows,
    }, 200


@reports_bp.get("/section/<section_id>")
@token_required(["super_admin", "admin", "teacher"])
def section_report(section_id):

    filters = get_filters()
    filters["section_id"] = section_id

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = build_attendance_report(**filters)

    summary = calculate_summary(rows)

    return {
        "success": True,
        "sectionId": section_id,
        "summary": summary,
        "rows": rows,
    }, 200


@reports_bp.get("/teacher/<teacher_id>")
@token_required(["super_admin", "admin", "teacher"])
def teacher_report(teacher_id):

    role = request.user.get("role")

    if role == "teacher":
        own_teacher_id = get_teacher_id_from_user(request.user.get("user_id"))

        if own_teacher_id != teacher_id:
            return {"success": False, "message": "Access denied"}, 403

    filters = get_filters()
    filters["teacher_id"] = teacher_id

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    rows = build_attendance_report(**filters)
    summary = calculate_summary(rows)

    return {
        "success": True,
        "teacherId": teacher_id,
        "summary": summary,
        "rows": rows,
    }, 200


@reports_bp.get("/department/<department_id>")
@token_required(["super_admin", "admin"])
def department_report(department_id):

    filters = get_filters()
    filters["department_id"] = department_id

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    rows = build_attendance_report(**filters)
    summary = calculate_summary(rows)

    return {
        "success": True,
        "departmentId": department_id,
        "summary": summary,
        "rows": rows,
    }, 200


@reports_bp.get("/shortage")
@token_required(["super_admin", "admin", "teacher", "student"])
def shortage_report():

    filters = get_filters()

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = build_attendance_report(**filters)

    minimum_percentage = 75

    table = get_settings_table()

    if table:
        response = table.get_item(
            Key={"PK": "SYSTEM#SETTINGS", "SK": "ATTENDANCE_RULES"}
        )

        settings = response.get("Item", {})

        try:
            minimum_percentage = float(settings.get("minimumAttendancePercentage", 75))
        except (TypeError, ValueError):
            minimum_percentage = 75

    students = {}

    for row in rows:
        student_id = row["studentId"]

        if student_id not in students:
            students[student_id] = []

        students[student_id].append(row)

    shortage = []

    for student_id, student_rows in students.items():

        summary = calculate_summary(student_rows)

        if summary["percentage"] < minimum_percentage:
            first = student_rows[0]

            shortage.append(
                {
                    "studentId": student_id,
                    "studentName": first.get("studentName", ""),
                    "admissionNumber": first.get("admissionNumber", ""),
                    "total": summary["total"],
                    "present": summary["present"],
                    "absent": summary["absent"],
                    "late": summary["late"],
                    "percentage": summary["percentage"],
                    "minimumPercentage": minimum_percentage,
                    "shortagePercentage": round(
                        minimum_percentage - summary["percentage"], 2
                    ),
                }
            )

    return {
        "success": True,
        "minimumPercentage": minimum_percentage,
        "count": len(shortage),
        "rows": shortage,
    }, 200


def get_settings_table():
    from app.services.dynamodb_service import get_table

    try:
        return get_table(Config.PORTAL_TABLE)
    except Exception:
        return None


def create_report_rows(filters):

    error = validate_date_filters(filters)

    if error:
        raise ValueError(error)

    rows = build_attendance_report(**filters)

    return rows


def generate_csv(rows):

    output = io.StringIO()

    fields = [
        "attendanceId",
        "studentId",
        "studentName",
        "admissionNumber",
        "subjectCode",
        "subjectName",
        "sectionId",
        "teacherId",
        "date",
        "status",
        "source",
    ]

    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")

    writer.writeheader()
    writer.writerows(rows)

    output.seek(0)

    return output


def generate_excel(rows):

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Attendance Report"

    headers = [
        "Attendance ID",
        "Student ID",
        "Student Name",
        "Admission Number",
        "Subject Code",
        "Subject Name",
        "Section",
        "Teacher",
        "Date",
        "Status",
        "Source",
    ]

    sheet.append(headers)

    for row in rows:
        sheet.append(
            [
                row.get("attendanceId", ""),
                row.get("studentId", ""),
                row.get("studentName", ""),
                row.get("admissionNumber", ""),
                row.get("subjectCode", ""),
                row.get("subjectName", ""),
                row.get("sectionId", ""),
                row.get("teacherId", ""),
                row.get("date", ""),
                row.get("status", ""),
                row.get("source", ""),
            ]
        )

    for column in sheet.columns:
        max_length = 0
        column_letter = column[0].column_letter

        for cell in column:
            value = str(cell.value or "")
            max_length = max(max_length, len(value))

        sheet.column_dimensions[column_letter].width = min(max_length + 2, 40)

    output = io.BytesIO()
    workbook.save(output)
    output.seek(0)

    return output


def generate_pdf(rows):

    output = io.BytesIO()

    document = SimpleDocTemplate(
        output,
        pagesize=landscape(A4),
        rightMargin=10 * mm,
        leftMargin=10 * mm,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
    )

    styles = getSampleStyleSheet()

    elements = []

    elements.append(Paragraph("Acadlyx - Attendance Report", styles["Title"]))

    elements.append(Spacer(1, 8))

    summary = calculate_summary(rows)

    summary_text = (
        f"Total: {summary['total']} | "
        f"Present: {summary['present']} | "
        f"Absent: {summary['absent']} | "
        f"Late: {summary['late']} | "
        f"Excused: {summary['excused']} | "
        f"Attendance: {summary['percentage']}%"
    )

    elements.append(Paragraph(summary_text, styles["Normal"]))

    elements.append(Spacer(1, 12))

    data = [["Student", "Admission No.", "Subject", "Date", "Status", "Source"]]

    for row in rows:
        data.append(
            [
                row.get("studentName", ""),
                row.get("admissionNumber", ""),
                row.get("subjectName", ""),
                row.get("date", ""),
                row.get("status", ""),
                row.get("source", ""),
            ]
        )

    table = Table(
        data,
        repeatRows=1,
        colWidths=[40 * mm, 30 * mm, 55 * mm, 25 * mm, 25 * mm, 20 * mm],
    )

    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.black),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )

    elements.append(table)

    document.build(elements)

    output.seek(0)

    return output


@reports_bp.get("/export/csv")
@token_required(["super_admin", "admin", "teacher", "student"])
def export_csv():

    filters = get_filters()

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = create_report_rows(filters)

    output = generate_csv(rows)

    return send_file(
        output,
        mimetype="text/csv",
        as_attachment=True,
        download_name="attendance_report.csv",
    )


@reports_bp.get("/export/excel")
@token_required(["super_admin", "admin", "teacher", "student"])
def export_excel():

    filters = get_filters()

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = create_report_rows(filters)

    output = generate_excel(rows)

    return send_file(
        output,
        mimetype=(
            "application/vnd.openxmlformats-officedocument." "spreadsheetml.sheet"
        ),
        as_attachment=True,
        download_name="attendance_report.xlsx",
    )


@reports_bp.get("/export/pdf")
@token_required(["super_admin", "admin", "teacher", "student"])
def export_pdf():

    filters = get_filters()

    error = validate_date_filters(filters)

    if error:
        return {"success": False, "message": error}, 400

    allowed, message = check_report_access(filters)

    if not allowed:
        return {"success": False, "message": message}, 403

    rows = create_report_rows(filters)

    output = generate_pdf(rows)

    return send_file(
        output,
        mimetype="application/pdf",
        as_attachment=True,
        download_name="attendance_report.pdf",
    )
