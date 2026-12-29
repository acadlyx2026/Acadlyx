import os
from dotenv import load_dotenv

load_dotenv()


class Config:

    # ============================================================
    # AWS CONFIGURATION
    # ============================================================

    AWS_REGION = os.getenv("AWS_REGION", "ap-south-2")

    AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID")

    AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY")

    DYNAMODB_ENDPOINT_URL = os.getenv("DYNAMODB_ENDPOINT_URL")

    # ============================================================
    # JWT CONFIGURATION
    # ============================================================

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")

    JWT_EXPIRATION_HOURS = int(os.getenv("JWT_EXPIRATION_HOURS", "8"))

    # ============================================================
    # DYNAMODB TABLES
    # ============================================================

    PORTAL_TABLE = os.getenv("PORTAL_TABLE", "PortalData")

    ATTENDANCE_TABLE = os.getenv("ATTENDANCE_TABLE", "AttendanceData")

    NOTIFICATIONS_TABLE = os.getenv("NOTIFICATIONS_TABLE", "Notifications")

    ACTIVITY_LOGS_TABLE = os.getenv("ACTIVITY_LOGS_TABLE", "ActivityLogs")

    # Existing AWS table name — do not change without creating
    # and migrating to a new DynamoDB table.
    PASSWORD_RESET_TABLE = os.getenv("PASSWORD_RESET_TABLE", "AttendlyPasswordResets")

    ACADEMIC_CALENDAR_TABLE = os.getenv(
        "ACADEMIC_CALENDAR_TABLE", "AcadlyxAcademicCalendar"
    )

    LEAVE_TABLE = os.getenv("LEAVE_TABLE", "AcadlyxLeaveApplications")

    FEEDBACK_TABLE = os.getenv("FEEDBACK_TABLE", "AcadlyxFeedback")

    # ============================================================
    # EMAIL CONFIGURATION
    # ============================================================

    MAIL_SERVER = os.getenv("MAIL_SERVER", "smtp.gmail.com")

    MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))

    MAIL_USE_TLS = os.getenv("MAIL_USE_TLS", "True").lower() == "true"

    MAIL_USE_SSL = os.getenv("MAIL_USE_SSL", "False").lower() == "true"

    MAIL_USERNAME = os.getenv("MAIL_USERNAME")

    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD")

    MAIL_DEFAULT_SENDER = os.getenv("MAIL_DEFAULT_SENDER", os.getenv("MAIL_USERNAME"))

    # ============================================================
    # FRONTEND CONFIGURATION
    # ============================================================

    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
