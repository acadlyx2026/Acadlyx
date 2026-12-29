from flask import Blueprint, request, jsonify
from datetime import datetime

from app.extensions import db
from app.models.leave import LeaveApplication

leave_bp = Blueprint(
    "leave",
    __name__,
    url_prefix="/api/leave"
)


# ==========================================
# APPLY FOR LEAVE
# ==========================================

@leave_bp.route("/", methods=["POST"])
def apply_leave():

    data = request.get_json()

    if not data:
        return jsonify({
            "message": "Invalid request"
        }), 400

    required_fields = [
        "student_id",
        "leave_type",
        "start_date",
        "end_date",
        "reason"
    ]

    for field in required_fields:

        if field not in data:
            return jsonify({
                "message": f"{field} is required"
            }), 400

    try:

        start_date = datetime.strptime(
            data["start_date"],
            "%Y-%m-%d"
        ).date()

        end_date = datetime.strptime(
            data["end_date"],
            "%Y-%m-%d"
        ).date()

    except ValueError:

        return jsonify({
            "message": "Invalid date format. Use YYYY-MM-DD."
        }), 400

    if end_date < start_date:

        return jsonify({
            "message": "End date cannot be before start date"
        }), 400

    leave_application = LeaveApplication(
        student_id=data["student_id"],
        leave_type=data["leave_type"],
        start_date=start_date,
        end_date=end_date,
        reason=data["reason"],
        status="Pending"
    )

    db.session.add(leave_application)
    db.session.commit()

    return jsonify({
        "message": "Leave application submitted successfully",
        "leave": leave_application.to_dict()
    }), 201


# ==========================================
# GET STUDENT LEAVE APPLICATIONS
# ==========================================

@leave_bp.route("/student/<int:student_id>", methods=["GET"])
def get_student_leaves(student_id):

    applications = LeaveApplication.query.filter_by(
        student_id=student_id
    ).order_by(
        LeaveApplication.created_at.desc()
    ).all()

    return jsonify({
        "applications": [
            application.to_dict()
            for application in applications
        ]
    }), 200


# ==========================================
# GET ALL LEAVE APPLICATIONS
# ==========================================

@leave_bp.route("/all", methods=["GET"])
def get_all_leaves():

    applications = LeaveApplication.query.order_by(
        LeaveApplication.created_at.desc()
    ).all()

    return jsonify({
        "applications": [
            application.to_dict()
            for application in applications
        ]
    }), 200


# ==========================================
# APPROVE OR REJECT LEAVE
# ==========================================

@leave_bp.route("/<int:leave_id>/review", methods=["PUT"])
def review_leave(leave_id):

    data = request.get_json()

    application = LeaveApplication.query.get(
        leave_id
    )

    if not application:

        return jsonify({
            "message": "Leave application not found"
        }), 404

    status = data.get("status")

    if status not in ["Approved", "Rejected"]:

        return jsonify({
            "message": "Status must be Approved or Rejected"
        }), 400

    application.status = status

    application.admin_remarks = data.get(
        "admin_remarks"
    )

    application.reviewed_by = data.get(
        "reviewed_by"
    )

    application.reviewed_at = datetime.utcnow()

    db.session.commit()

    return jsonify({
        "message": f"Leave application {status.lower()}",
        "leave": application.to_dict()
    }), 200


# ==========================================
# CANCEL PENDING LEAVE
# ==========================================

@leave_bp.route("/<int:leave_id>/cancel", methods=["PUT"])
def cancel_leave(leave_id):

    application = LeaveApplication.query.get(
        leave_id
    )

    if not application:

        return jsonify({
            "message": "Leave application not found"
        }), 404

    if application.status != "Pending":

        return jsonify({
            "message": "Only pending applications can be cancelled"
        }), 400

    application.status = "Cancelled"

    db.session.commit()

    return jsonify({
        "message": "Leave application cancelled successfully"
    }), 200