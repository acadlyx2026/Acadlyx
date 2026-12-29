from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


admin_dashboard_bp = Blueprint(
    "admin_dashboard",
    __name__,
    url_prefix="/admin",
)


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------

def scan_all(table, **kwargs):
    """
    Scan the complete DynamoDB table, handling pagination.
    """
    items = []

    response = table.scan(**kwargs)
    items.extend(response.get("Items", []))

    while "LastEvaluatedKey" in response:
        response = table.scan(
            ExclusiveStartKey=response["LastEvaluatedKey"],
            **kwargs,
        )
        items.extend(response.get("Items", []))

    return items


def get_portal_items():
    table = get_table(Config.PORTAL_TABLE)
    return scan_all(table)


def get_attendance_items():
    table = get_table(Config.ATTENDANCE_TABLE)
    return scan_all(table)


def get_notification_items():
    table = get_table(Config.NOTIFICATIONS_TABLE)
    return scan_all(table)


def get_activity_items():
    table = get_table(Config.ACTIVITY_LOGS_TABLE)
    return scan_all(table)


def normalize_date(value):
    if not value:
        return ""

    return str(value)[:10]


def today_string():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


# ---------------------------------------------------------
# ADMIN DASHBOARD
# ---------------------------------------------------------

@admin_dashboard_bp.get("/dashboard")
@token_required(["admin", "super_admin"])
def admin_dashboard():
    try:
        portal_items = get_portal_items()
        attendance_items = get_attendance_items()
        notification_items = get_notification_items()
        activity_items = get_activity_items()

        today = today_string()

        # -------------------------------------------------
        # Super Admin master data
        # -------------------------------------------------

        students = [
            item
            for item in portal_items
            if item.get("entityType") == "STUDENT"
            and item.get("status", "active") == "active"
        ]

        teachers = [
            item
            for item in portal_items
            if item.get("entityType") == "TEACHER"
            and item.get("status", "active") == "active"
        ]

        subjects = [
            item
            for item in portal_items
            if item.get("entityType") == "SUBJECT"
            and item.get("status", "active") == "active"
        ]

        courses = [
            item
            for item in portal_items
            if item.get("entityType") == "COURSE"
            and item.get("status", "active") == "active"
        ]

        timetables = [
            item
            for item in portal_items
            if item.get("entityType") == "TIMETABLE"
            and item.get("status", "active") == "active"
        ]

        # -------------------------------------------------
        # Today's timetable/classes
        # -------------------------------------------------

        today_name = datetime.now(timezone.utc).strftime("%A")

        todays_classes = [
            item
            for item in timetables
            if str(item.get("day", "")).lower()
            == today_name.lower()
        ]

        # -------------------------------------------------
        # Today's attendance
        # -------------------------------------------------

        todays_attendance = [
            item
            for item in attendance_items
            if normalize_date(item.get("date")) == today
            and item.get("entityType") == "ATTENDANCE"
        ]

        # -------------------------------------------------
        # Attendance statistics
        # -------------------------------------------------

        total_attendance_records = len(todays_attendance)

        present_count = len(
            [
                item
                for item in todays_attendance
                if str(item.get("status", "")).lower()
                == "present"
            ]
        )

        late_count = len(
            [
                item
                for item in todays_attendance
                if str(item.get("status", "")).lower()
                == "late"
            ]
        )

        absent_count = len(
            [
                item
                for item in todays_attendance
                if str(item.get("status", "")).lower()
                == "absent"
            ]
        )

        excused_count = len(
            [
                item
                for item in todays_attendance
                if str(item.get("status", "")).lower()
                == "excused"
            ]
        )

        if total_attendance_records > 0:
            attendance_percentage = round(
                (
                    (present_count + late_count)
                    / total_attendance_records
                )
                * 100,
                2,
            )
        else:
            attendance_percentage = 0

        attendance_overview = [
            {
                "status": "Present",
                "count": present_count,
                "percentage": round(
                    (present_count / total_attendance_records) * 100,
                    2,
                )
                if total_attendance_records
                else 0,
            },
            {
                "status": "Late",
                "count": late_count,
                "percentage": round(
                    (late_count / total_attendance_records) * 100,
                    2,
                )
                if total_attendance_records
                else 0,
            },
            {
                "status": "Absent",
                "count": absent_count,
                "percentage": round(
                    (absent_count / total_attendance_records) * 100,
                    2,
                )
                if total_attendance_records
                else 0,
            },
            {
                "status": "Excused",
                "count": excused_count,
                "percentage": round(
                    (excused_count / total_attendance_records) * 100,
                    2,
                )
                if total_attendance_records
                else 0,
            },
        ]

        # -------------------------------------------------
        # Attendance rules created by Super Admin
        # -------------------------------------------------

        attendance_rule = next(
            (
                item
                for item in portal_items
                if item.get("PK") == "SYSTEM#SETTINGS"
                and item.get("SK") == "ATTENDANCE_RULES"
            ),
            None,
        )

        minimum_percentage = float(
            attendance_rule.get(
                "minimumAttendancePercentage",
                75,
            )
            if attendance_rule
            else 75
        )

        # -------------------------------------------------
        # Student attendance calculation
        # -------------------------------------------------

        student_attendance = {}

        for record in attendance_items:

            if record.get("entityType") != "ATTENDANCE":
                continue

            student_id = record.get("studentId")

            if not student_id:
                continue

            if student_id not in student_attendance:
                student_attendance[student_id] = {
                    "total": 0,
                    "present": 0,
                    "late": 0,
                    "absent": 0,
                    "excused": 0,
                }

            stats = student_attendance[student_id]

            stats["total"] += 1

            status = str(
                record.get("status", "")
            ).lower()

            if status == "present":
                stats["present"] += 1

            elif status == "late":
                stats["late"] += 1

            elif status == "absent":
                stats["absent"] += 1

            elif status == "excused":
                stats["excused"] += 1

        # -------------------------------------------------
        # Shortage students
        # -------------------------------------------------

        shortage_overview = []

        student_map = {
            student.get("studentId"): student
            for student in students
        }

        for student_id, stats in student_attendance.items():

            total = stats["total"]

            if total == 0:
                continue

            counted_attendance = (
                stats["present"] + stats["late"]
            )

            percentage = round(
                (counted_attendance / total) * 100,
                2,
            )

            if percentage < minimum_percentage:

                student = student_map.get(
                    student_id,
                    {},
                )

                shortage_overview.append(
                    {
                        "studentId": student_id,
                        "name": student.get(
                            "name",
                            "Unknown Student",
                        ),
                        "admissionNumber": student.get(
                            "admissionNumber",
                            "",
                        ),
                        "percentage": percentage,
                        "requiredPercentage": minimum_percentage,
                    }
                )

        shortage_overview.sort(
            key=lambda item: item["percentage"]
        )

        # -------------------------------------------------
        # Notifications
        # -------------------------------------------------

        unread_notifications = [
            notification
            for notification in notification_items
            if notification.get("isRead") is False
        ]

        # -------------------------------------------------
        # Recent activity
        # -------------------------------------------------

        recent_activity = sorted(
            activity_items,
            key=lambda item: str(
                item.get("createdAt", "")
            ),
            reverse=True,
        )[:10]

        # -------------------------------------------------
        # Response
        # -------------------------------------------------

        return {
            "success": True,

            "dashboard": {
                # Master data from Super Admin
                "totalStudents": len(students),
                "totalTeachers": len(teachers),
                "totalSubjects": len(subjects),
                "totalCourses": len(courses),

                # Timetable from Super Admin
                "todaysClasses": len(todays_classes),

                # Attendance
                "attendancePercentage": attendance_percentage,

                # Shortage
                "shortageStudents": len(
                    shortage_overview
                ),

                # Notifications
                "unreadNotifications": len(
                    unread_notifications
                ),

                # Detailed sections
                "attendanceOverview": attendance_overview,

                "shortageOverview": shortage_overview[:10],

                "recentActivity": recent_activity,

                # Useful additional information
                "minimumAttendancePercentage": minimum_percentage,

                "todaysClassesData": todays_classes,
            },
        }, 200

    except Exception as error:

        print(
            "ADMIN DASHBOARD ERROR:",
            repr(error),
        )

        return {
            "success": False,
            "message": "Failed to load admin dashboard",
            "error": str(error),
        }, 500