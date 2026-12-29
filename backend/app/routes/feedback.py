from flask import Blueprint, request, jsonify

from app.utils.auth import token_required
from app.services.feedback_service import (
    create_feedback,
    get_user_feedback,
    get_all_feedback,
    get_feedback_by_id,
    update_feedback_status,
)

feedback_bp = Blueprint(
    "feedback",
    __name__,
    url_prefix="/api/feedback"
)


ALLOWED_CATEGORIES = [
    "SUGGESTION",
    "COMPLAINT",
    "BUG_REPORT",
    "GENERAL"
]

ALLOWED_STATUSES = [
    "OPEN",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED"
]

ALLOWED_PRIORITIES = [
    "LOW",
    "MEDIUM",
    "HIGH"
]


# ==========================================================
# SUBMIT FEEDBACK
# ==========================================================

@feedback_bp.route("/submit", methods=["POST"])
@token_required(["student", "teacher"])
def submit_feedback():

    data = request.get_json(silent=True) or {}

    category = data.get("category", "")
    subject = data.get("subject", "")
    message = data.get("message", "")

    # ------------------------------------------------------
    # INPUT TYPE VALIDATION
    # ------------------------------------------------------

    if not isinstance(category, str):
        return jsonify({
            "success": False,
            "message": "Invalid feedback category."
        }), 400

    if not isinstance(subject, str):
        return jsonify({
            "success": False,
            "message": "Subject must be text."
        }), 400

    if not isinstance(message, str):
        return jsonify({
            "success": False,
            "message": "Message must be text."
        }), 400

    # ------------------------------------------------------
    # NORMALIZE INPUT
    # ------------------------------------------------------

    category = category.strip().upper()
    subject = subject.strip()
    message = message.strip()

    # ------------------------------------------------------
    # CATEGORY VALIDATION
    # ------------------------------------------------------

    if category not in ALLOWED_CATEGORIES:

        return jsonify({
            "success": False,
            "message": "Invalid feedback category."
        }), 400

    # ------------------------------------------------------
    # SUBJECT VALIDATION
    # ------------------------------------------------------

    if not subject:

        return jsonify({
            "success": False,
            "message": "Subject is required."
        }), 400

    if len(subject) > 150:

        return jsonify({
            "success": False,
            "message": "Subject cannot exceed 150 characters."
        }), 400

    # ------------------------------------------------------
    # MESSAGE VALIDATION
    # ------------------------------------------------------

    if not message:

        return jsonify({
            "success": False,
            "message": "Feedback message is required."
        }), 400

    if len(message) > 3000:

        return jsonify({
            "success": False,
            "message": "Message cannot exceed 3000 characters."
        }), 400

    # ------------------------------------------------------
    # GET AUTHENTICATED USER
    # ------------------------------------------------------

    user = request.user

    user_id = user.get("user_id")
    user_role = user.get("role")

    # ------------------------------------------------------
    # CREATE FEEDBACK
    # ------------------------------------------------------

    feedback = create_feedback(
        user_id=user_id,
        user_role=user_role,
        data={
            "category": category,
            "subject": subject,
            "message": message
        }
    )

    return jsonify({
        "success": True,
        "message": "Feedback submitted successfully.",
        "feedback": feedback
    }), 201


# ==========================================================
# MY FEEDBACK
# ==========================================================

@feedback_bp.route("/my", methods=["GET"])
@token_required()
def my_feedback():

    user_id = request.user.get("user_id")

    feedback = get_user_feedback(user_id)

    return jsonify({
        "success": True,
        "count": len(feedback),
        "feedback": feedback
    }), 200


# ==========================================================
# ADMIN - GET ALL FEEDBACK
# ==========================================================

@feedback_bp.route("/all", methods=["GET"])
@token_required(["admin", "superadmin"])
def all_feedback():

    feedback = get_all_feedback()

    return jsonify({
        "success": True,
        "count": len(feedback),
        "feedback": feedback
    }), 200


# ==========================================================
# GET FEEDBACK DETAILS
# ==========================================================

@feedback_bp.route("/<feedback_id>", methods=["GET"])
@token_required()
def feedback_details(feedback_id):

    feedback = get_feedback_by_id(feedback_id)

    # ------------------------------------------------------
    # CHECK FEEDBACK EXISTS
    # ------------------------------------------------------

    if not feedback:

        return jsonify({
            "success": False,
            "message": "Feedback not found."
        }), 404

    user_id = request.user.get("user_id")
    role = request.user.get("role")

    # ------------------------------------------------------
    # OWNERSHIP CHECK
    # ------------------------------------------------------

    if role not in ["admin", "superadmin"]:

        if feedback.get("userId") != user_id:

            return jsonify({
                "success": False,
                "message": "Unauthorized access."
            }), 403

    return jsonify({
        "success": True,
        "feedback": feedback
    }), 200


# ==========================================================
# ADMIN - UPDATE FEEDBACK
# ==========================================================

@feedback_bp.route("/<feedback_id>/update", methods=["PUT"])
@token_required(["admin", "superadmin"])
def update_feedback(feedback_id):

    data = request.get_json(silent=True) or {}

    status = data.get("status", "")
    priority = data.get("priority")
    admin_response = data.get("adminResponse")

    # ------------------------------------------------------
    # STATUS VALIDATION
    # ------------------------------------------------------

    if not isinstance(status, str):

        return jsonify({
            "success": False,
            "message": "Invalid feedback status."
        }), 400

    status = status.strip().upper()

    if status not in ALLOWED_STATUSES:

        return jsonify({
            "success": False,
            "message": "Invalid feedback status."
        }), 400

    # ------------------------------------------------------
    # PRIORITY VALIDATION
    # ------------------------------------------------------

    if priority is not None:

        if not isinstance(priority, str):

            return jsonify({
                "success": False,
                "message": "Priority must be text."
            }), 400

        priority = priority.strip().upper()

        if priority not in ALLOWED_PRIORITIES:

            return jsonify({
                "success": False,
                "message": "Invalid priority."
            }), 400

    # ------------------------------------------------------
    # ADMIN RESPONSE VALIDATION
    # ------------------------------------------------------

    if admin_response is not None:

        if not isinstance(admin_response, str):

            return jsonify({
                "success": False,
                "message": "Admin response must be text."
            }), 400

        admin_response = admin_response.strip()

        if len(admin_response) > 3000:

            return jsonify({
                "success": False,
                "message": "Admin response cannot exceed 3000 characters."
            }), 400

    # ------------------------------------------------------
    # UPDATE FEEDBACK
    # ------------------------------------------------------

    feedback = update_feedback_status(
        feedback_id=feedback_id,
        status=status,
        priority=priority,
        admin_response=admin_response
    )

    if not feedback:

        return jsonify({
            "success": False,
            "message": "Feedback not found."
        }), 404

    return jsonify({
        "success": True,
        "message": "Feedback updated successfully.",
        "feedback": feedback
    }), 200