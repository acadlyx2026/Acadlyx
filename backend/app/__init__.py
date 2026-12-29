import inspect

from flask import Flask
from flask_cors import CORS

from app.extensions import mail, socketio


# Import Blueprints
from app.routes.auth import auth_bp
from app.routes.superadmin import superadmin_bp
from app.routes.admin import admin_bp
from app.routes.classrooms import classroom_bp
from app.routes.teachers import teacher_bp
from app.routes.students import student_bp
from app.routes.subjects import subject_bp
from app.routes.assignments import assignment_bp
from app.routes.timetable import timetable_bp
from app.routes.subject_registration import subject_registration_bp
from app.routes.attendance_sessions import attendance_session_bp
from app.routes.qr_attendance import qr_attendance_bp
from app.routes.manual_attendance import manual_attendance_bp
from app.routes.attendance_history import attendance_history_bp
from app.routes.corrections import correction_bp
from app.routes.shortage import shortage_bp
from app.routes.notifications import notifications_bp
from app.routes.activity_logs import activity_logs_bp
from app.routes.reports import reports_bp
from app.routes.admin_dashboard import admin_dashboard_bp
from app.routes.teacher_dashboard import teacher_dashboard_bp
from app.routes.student_dashboard import student_dashboard_bp
from app.routes.profile import profile_bp
from app.routes.roll_number_rules import roll_number_bp
from app.routes.bulk_students import bulk_students_bp
from app.routes.aws_routes import aws_bp
from app.routes.academic_calendar import academic_calendar_bp
from app.routes.leave import leave_bp
from app.routes.feedback import feedback_bp

from app.routes.additional_subject_registration import (
    additional_subject_registration_bp,
)

from app.routes.practical_batches import practical_batch_bp
from app.routes.student_timetable import student_timetable_bp
from app.routes.default_subjects import default_subjects_bp


def create_app():

    # --------------------------------------------------
    # CREATE FLASK APPLICATION
    # --------------------------------------------------

    app = Flask(__name__)

    # --------------------------------------------------
    # ALLOWED FRONTEND ORIGINS
    # --------------------------------------------------

    allowed_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://l2kxq8q2-5173.inc1.devtunnels.ms",
        "https://acadlyx.pages.dev",
    ]

    # --------------------------------------------------
    # FLASK CORS CONFIGURATION
    # --------------------------------------------------

    CORS(
        app,
        resources={
            r"/*": {
                "origins": allowed_origins,
                "methods": [
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "OPTIONS",
                ],
                "allow_headers": [
                    "Content-Type",
                    "Authorization",
                ],
            }
        },
        supports_credentials=True,
    )

    # --------------------------------------------------
    # APPLICATION CONFIGURATION
    # --------------------------------------------------

    app.config.from_object("app.config.Config")

    # --------------------------------------------------
    # FLASK MAIL
    # --------------------------------------------------

    mail.init_app(app)

    # --------------------------------------------------
    # FLASK SOCKET.IO
    # --------------------------------------------------

    socketio.init_app(
        app,
        cors_allowed_origins=allowed_origins,
        async_mode="threading",
    )

    # Register Socket.IO event handlers
    from app import socket_events

    # --------------------------------------------------
    # REGISTER BLUEPRINTS
    # --------------------------------------------------

    app.register_blueprint(auth_bp)
    app.register_blueprint(superadmin_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(classroom_bp)
    app.register_blueprint(teacher_bp)
    app.register_blueprint(student_bp)
    app.register_blueprint(subject_bp)
    app.register_blueprint(assignment_bp)
    app.register_blueprint(timetable_bp)
    app.register_blueprint(subject_registration_bp)
    app.register_blueprint(attendance_session_bp)
    app.register_blueprint(qr_attendance_bp)
    app.register_blueprint(manual_attendance_bp)
    app.register_blueprint(attendance_history_bp)
    app.register_blueprint(correction_bp)
    app.register_blueprint(shortage_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(activity_logs_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(admin_dashboard_bp)
    app.register_blueprint(teacher_dashboard_bp)
    app.register_blueprint(student_dashboard_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(roll_number_bp)
    app.register_blueprint(bulk_students_bp)
    app.register_blueprint(aws_bp)
    app.register_blueprint(academic_calendar_bp)
    app.register_blueprint(leave_bp)
    app.register_blueprint(feedback_bp)
    app.register_blueprint(practical_batch_bp)
    app.register_blueprint(additional_subject_registration_bp)
    app.register_blueprint(student_timetable_bp)
    app.register_blueprint(default_subjects_bp)

    # --------------------------------------------------
    # HOME ROUTE
    # --------------------------------------------------

    @app.get("/")
    def home():
        return {
            "success": True,
            "message": "Acadlyx API is running",
        }

    # --------------------------------------------------
    # HEALTH CHECK ROUTE
    # --------------------------------------------------

    @app.get("/health")
    def health():
        return {
            "success": True,
            "message": "Backend is running",
        }

    # --------------------------------------------------
    # SUBJECT ROUTE DIAGNOSTICS
    # --------------------------------------------------

    print("\n========== SUBJECT ROUTE DIAGNOSTICS ==========")

    for rule in app.url_map.iter_rules():

        if rule.rule == "/superadmin/subjects/<subject_id>":

            view_function = app.view_functions[rule.endpoint]

            print("URL:", rule.rule)
            print("Endpoint:", rule.endpoint)
            print("Methods:", sorted(rule.methods))
            print("Function:", view_function.__name__)
            print("Module:", view_function.__module__)

            try:
                print("Source file:", inspect.getfile(view_function))
                print("Source code:")
                print(inspect.getsource(view_function))

            except Exception as error:
                print("Inspection error:", error)

    print("================================================\n")

    return app
