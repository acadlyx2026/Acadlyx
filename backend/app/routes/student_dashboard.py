from datetime import datetime, timezone
import logging

from boto3.dynamodb.conditions import Key, Attr
from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.services.report_service import (
    calculate_summary,
    build_subject_summary,
    get_all_subjects
)
from app.utils.auth import token_required


logger = logging.getLogger(__name__)


student_dashboard_bp = Blueprint(
    "student_dashboard",
    __name__,
    url_prefix="/student/dashboard"
)


ATTENDANCE_THRESHOLD = 75


# =========================================================
# STUDENT HELPERS
# =========================================================

def get_student_by_user_id(user_id):
    """
    Find the student profile associated with the
    authenticated user.

    Supports DynamoDB pagination.
    """

    table = get_table(Config.PORTAL_TABLE)

    filter_expression = (
        Attr("entityType").eq("STUDENT") &
        Attr("userId").eq(user_id)
    )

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

    return items[0] if items else None


# =========================================================
# ATTENDANCE HELPERS
# =========================================================

def get_student_attendance(student_id):
    """
    Retrieve attendance records belonging to one student.

    Expected DynamoDB structure:

    PK = STUDENT#studentId
    SK = ATTENDANCE#date#sessionId

    Supports both manual and QR attendance.
    """

    table = get_table(Config.ATTENDANCE_TABLE)

    key_expression = (
        Key("PK").eq(f"STUDENT#{student_id}") &
        Key("SK").begins_with("ATTENDANCE#")
    )

    response = table.query(
        KeyConditionExpression=key_expression
    )

    records = response.get("Items", [])

    while response.get("LastEvaluatedKey"):

        response = table.query(
            KeyConditionExpression=key_expression,
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        records.extend(response.get("Items", []))

    return [
        record
        for record in records
        if record.get("entityType") == "ATTENDANCE"
    ]


# =========================================================
# SUBJECT HELPERS
# =========================================================

def build_student_subject_rows(records):
    """
    Attach subject information to attendance records.

    These rows are used for subject-wise attendance
    calculations.
    """

    subjects = get_all_subjects()

    subject_map = {
        subject.get("subjectId"): subject
        for subject in subjects
        if subject.get("subjectId")
    }

    rows = []

    for record in records:

        subject_id = record.get("subjectId")

        if not subject_id:
            continue

        subject = subject_map.get(subject_id, {})

        rows.append({

            "attendanceId": record.get(
                "attendanceId", ""
            ),

            "studentId": record.get(
                "studentId", ""
            ),

            "subjectId": subject_id,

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

            "date": record.get(
                "date", ""
            ),

            "status": str(
                record.get("status", "")
            ).strip().lower(),

            "source": record.get(
                "source", ""
            ),

            "createdAt": record.get(
                "createdAt", ""
            )
        })

    return rows


# =========================================================
# STUDENT DASHBOARD
# =========================================================

@student_dashboard_bp.get("")
@token_required(["student"])
def dashboard():

    try:

        # -------------------------------------------------
        # GET AUTHENTICATED USER
        # -------------------------------------------------

        user_id = request.user.get("user_id")

        if not user_id:

            return {
                "success": False,
                "message": "User authentication information is missing."
            }, 401

        # -------------------------------------------------
        # GET STUDENT PROFILE
        # -------------------------------------------------

        student = get_student_by_user_id(user_id)

        if not student:

            return {
                "success": False,
                "message": "Student profile not found."
            }, 404

        if str(student.get("status", "")).lower() != "active":

            return {
                "success": False,
                "message": "Student account is inactive."
            }, 403

        student_id = student.get("studentId")

        if not student_id:

            return {
                "success": False,
                "message": "Student ID is missing from the profile."
            }, 400

        # -------------------------------------------------
        # GET ATTENDANCE RECORDS
        # -------------------------------------------------

        records = get_student_attendance(student_id)

        # -------------------------------------------------
        # OVERALL ATTENDANCE SUMMARY
        # -------------------------------------------------

        summary = calculate_summary(records)

        # -------------------------------------------------
        # SUBJECT-WISE ATTENDANCE
        # -------------------------------------------------

        subject_rows = build_student_subject_rows(records)

        subject_summaries = build_subject_summary(
            subject_rows
        )

        # -------------------------------------------------
        # TODAY'S ATTENDANCE
        # -------------------------------------------------

        today = datetime.now(
            timezone.utc
        ).date().isoformat()

        today_records = [
            record
            for record in records
            if record.get("date") == today
        ]

        today_present = sum(
            1
            for record in today_records
            if str(record.get("status", "")).lower() == "present"
        )

        today_absent = sum(
            1
            for record in today_records
            if str(record.get("status", "")).lower() == "absent"
        )

        today_late = sum(
            1
            for record in today_records
            if str(record.get("status", "")).lower() == "late"
        )

        today_excused = sum(
            1
            for record in today_records
            if str(record.get("status", "")).lower() == "excused"
        )

        # -------------------------------------------------
        # ATTENDANCE SHORTAGE
        # -------------------------------------------------

        attendance_percentage = summary.get(
            "attendancePercentage", 0
        )

        shortage = (
            attendance_percentage < ATTENDANCE_THRESHOLD
        )

        # -------------------------------------------------
        # FINAL RESPONSE
        # -------------------------------------------------

        return {

            "success": True,

            "data": {

                # -----------------------------------------
                # STUDENT INFORMATION
                # -----------------------------------------

                "student": {

                    "studentId": student_id,

                    "name": student.get(
                        "name", ""
                    ),

                    "admissionNumber": student.get(
                        "admissionNumber", ""
                    )
                },

                # -----------------------------------------
                # ATTENDANCE SUMMARY
                # -----------------------------------------

                "attendance": {

                    **summary,

                    "shortage": shortage,

                    # Subject-wise attendance
                    "subjects": subject_summaries
                },

                # -----------------------------------------
                # TODAY'S CLASSES
                # -----------------------------------------

                "todayClasses": len(today_records),

                "todayAttendance": {

                    "total": len(today_records),

                    "present": today_present,

                    "absent": today_absent,

                    "late": today_late,

                    "excused": today_excused
                }

            }

        }, 200

    except Exception:

        logger.exception(
            "Student dashboard error"
        )

        return {

            "success": False,

            "message": "Unable to load student dashboard."

        }, 500
