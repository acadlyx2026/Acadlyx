from datetime import date

from flask import Blueprint, request, jsonify

from app.utils.auth import token_required

from app.services.leave_service import (
    create_leave_application,
    get_user_leave_applications,
    get_leave_application,
    update_leave_status
)

from app.services.auth_service import (
    get_admin_users
)

from app.services.notification_service import (
    create_notification
)

from app.config import Config
from app.services.dynamodb_service import get_table


leave_bp = Blueprint(
    "leave",
    __name__,
    url_prefix="/api/leave"
)


ALLOWED_LEAVE_TYPES = [
    "SICK",
    "CASUAL",
    "PERSONAL",
    "EMERGENCY",
    "OTHER"
]


# ==========================================================
# NOTIFY INSTITUTION ADMINS
# ==========================================================

def notify_institution_admins(
    institution_id,
    title,
    message,
    related_id=None
):
    if not institution_id:
        return

    admins = get_admin_users(institution_id)

    for admin in admins:
        admin_user_id = admin.get("userId")

        if not admin_user_id:
            continue

        create_notification(
            user_id=admin_user_id,
            title=title,
            message=message,
            notification_type="LEAVE",
            related_id=related_id
        )


# ==========================================================
# APPLY FOR LEAVE
# ==========================================================

@leave_bp.post("/apply")
@token_required(["student", "teacher"])
def apply_leave():

    data = request.get_json(silent=True) or {}

    user = request.user

    user_id = user.get("user_id")
    role = user.get("role")

    start_date = data.get("startDate")
    end_date = data.get("endDate")
    leave_type = data.get("leaveType")
    reason = data.get("reason")

    # REQUIRED FIELD VALIDATION

    if not all([
        start_date,
        end_date,
        leave_type,
        reason
    ]):
        return jsonify({
            "success": False,
            "message": "All required fields must be provided."
        }), 400

    # TYPE VALIDATION

    if not isinstance(start_date, str):
        return jsonify({
            "success": False,
            "message": "Invalid start date."
        }), 400

    if not isinstance(end_date, str):
        return jsonify({
            "success": False,
            "message": "Invalid end date."
        }), 400

    if not isinstance(leave_type, str):
        return jsonify({
            "success": False,
            "message": "Invalid leave type."
        }), 400

    if not isinstance(reason, str):
        return jsonify({
            "success": False,
            "message": "Reason must be text."
        }), 400

    # NORMALIZE INPUT

    leave_type = leave_type.strip().upper()
    reason = reason.strip()

    # LEAVE TYPE VALIDATION

    if leave_type not in ALLOWED_LEAVE_TYPES:
        return jsonify({
            "success": False,
            "message": "Invalid leave type."
        }), 400

    # REASON VALIDATION

    if len(reason) < 5:
        return jsonify({
            "success": False,
            "message": "Reason must contain at least 5 characters."
        }), 400

    if len(reason) > 1000:
        return jsonify({
            "success": False,
            "message": "Reason cannot exceed 1000 characters."
        }), 400

    # DATE VALIDATION

    try:
        start = date.fromisoformat(start_date)
        end = date.fromisoformat(end_date)

    except ValueError:
        return jsonify({
            "success": False,
            "message": "Dates must use YYYY-MM-DD format."
        }), 400

    # DATE RANGE VALIDATION

    if end < start:
        return jsonify({
            "success": False,
            "message": "End date cannot be before start date."
        }), 400

    if start < date.today():
        return jsonify({
            "success": False,
            "message": "Leave cannot start in the past."
        }), 400

    # GET INSTITUTION ID FROM AUTHENTICATED USER

    institution_id = user.get("institutionId")

    # SUBMIT APPLICATION

    leave = create_leave_application(
        user_id=user_id,
        applicant_role=role,
        student_id=data.get("studentId"),
        start_date=start_date,
        end_date=end_date,
        leave_type=leave_type,
        reason=reason,
        institution_id=institution_id
    )

    # NOTIFY ADMINS

    notify_institution_admins(
        institution_id=institution_id,
        title="New Leave Application",
        message=(
            f"A {role} has submitted a new leave application "
            f"from {start_date} to {end_date}. "
            "Please review the application."
        ),
        related_id=leave.get("leaveId")
    )

    return jsonify({
        "success": True,
        "message": "Leave application submitted successfully.",
        "leave": leave
    }), 201


# ==========================================================
# MY LEAVE APPLICATIONS
# ==========================================================

@leave_bp.get("/my")
@token_required(["student", "teacher"])
def my_leave_applications():

    user_id = request.user.get("user_id")

    applications = get_user_leave_applications(user_id)

    applications.sort(
        key=lambda item: item.get("createdAt", ""),
        reverse=True
    )

    return jsonify({
        "success": True,
        "count": len(applications),
        "applications": applications
    }), 200


# ==========================================================
# ADMIN - ALL LEAVE APPLICATIONS
# ==========================================================

@leave_bp.get("/all")
@token_required(["admin", "superadmin"])
def all_leave_applications():

    table = get_table(Config.LEAVE_TABLE)

    response = table.scan(
        FilterExpression="entityType = :entityType",
        ExpressionAttributeValues={
            ":entityType": "LEAVE_APPLICATION"
        }
    )

    applications = response.get("Items", [])

    # PAGINATION

    while "LastEvaluatedKey" in response:
        response = table.scan(
            FilterExpression="entityType = :entityType",
            ExpressionAttributeValues={
                ":entityType": "LEAVE_APPLICATION"
            },
            ExclusiveStartKey=response["LastEvaluatedKey"]
        )

        applications.extend(response.get("Items", []))

    # SORT APPLICATIONS

    applications.sort(
        key=lambda item: item.get("createdAt", ""),
        reverse=True
    )

    # FILTER BY STATUS

    status = request.args.get("status")

    if status:
        status = status.strip().upper()

        applications = [
            item for item in applications
            if item.get("status") == status
        ]

    return jsonify({
        "success": True,
        "count": len(applications),
        "applications": applications
    }), 200


# ==========================================================
# GET LEAVE APPLICATION DETAILS
# ==========================================================

@leave_bp.get("/<leave_id>")
@token_required([
    "student",
    "teacher",
    "admin",
    "superadmin"
])
def leave_details(leave_id):

    leave = get_leave_application(leave_id)

    if not leave:
        return jsonify({
            "success": False,
            "message": "Leave application not found."
        }), 404

    user_id = request.user.get("user_id")
    role = request.user.get("role")

    # OWNERSHIP CHECK

    if role in ["student", "teacher"]:
        if leave.get("userId") != user_id:
            return jsonify({
                "success": False,
                "message": "Unauthorized access."
            }), 403

    return jsonify({
        "success": True,
        "leave": leave
    }), 200


# ==========================================================
# ADMIN - APPROVE OR REJECT LEAVE
# ==========================================================

@leave_bp.put("/<leave_id>/review")
@token_required(["admin", "superadmin"])
def review_leave(leave_id):

    data = request.get_json(silent=True) or {}

    status = data.get("status", "")
    remarks = data.get("remarks", "")

    # VALIDATE STATUS TYPE

    if not isinstance(status, str):
        return jsonify({
            "success": False,
            "message": "Invalid status."
        }), 400

    status = status.strip().upper()

    # VALIDATE REMARKS

    if not isinstance(remarks, str):
        return jsonify({
            "success": False,
            "message": "Remarks must be text."
        }), 400

    remarks = remarks.strip()

    if len(remarks) > 1000:
        return jsonify({
            "success": False,
            "message": "Remarks cannot exceed 1000 characters."
        }), 400

    # STATUS VALIDATION

    if status not in ["APPROVED", "REJECTED"]:
        return jsonify({
            "success": False,
            "message": "Status must be APPROVED or REJECTED."
        }), 400

    # CHECK APPLICATION EXISTS

    leave = get_leave_application(leave_id)

    if not leave:
        return jsonify({
            "success": False,
            "message": "Leave application not found."
        }), 404

    # CHECK PENDING STATUS

    if leave.get("status") != "PENDING":
        return jsonify({
            "success": False,
            "message": "Only pending applications can be reviewed."
        }), 400

    # UPDATE APPLICATION

    updated_leave = update_leave_status(
        leave_id=leave_id,
        status=status,
        reviewed_by=request.user.get("user_id"),
        remarks=remarks
    )

    if not updated_leave:
        return jsonify({
            "success": False,
            "message": "Unable to update leave application."
        }), 500

    # NOTIFY APPLICANT

    applicant_user_id = leave.get("userId")

    if applicant_user_id:

        if status == "APPROVED":

            create_notification(
                user_id=applicant_user_id,
                title="Leave Application Approved",
                message="Your leave application has been approved.",
                notification_type="LEAVE",
                related_id=leave_id
            )

        elif status == "REJECTED":

            rejection_message = (
                "Your leave application has been rejected."
            )

            if remarks:
                rejection_message += f" Remarks: {remarks}"

            create_notification(
                user_id=applicant_user_id,
                title="Leave Application Rejected",
                message=rejection_message,
                notification_type="LEAVE",
                related_id=leave_id
            )

    return jsonify({
        "success": True,
        "message": f"Leave application {status.lower()} successfully.",
        "leave": updated_leave
    }), 200


# ==========================================================
# CANCEL PENDING LEAVE APPLICATION
# ==========================================================

@leave_bp.put("/<leave_id>/cancel")
@token_required(["student", "teacher"])
def cancel_leave(leave_id):

    user_id = request.user.get("user_id")

    # GET APPLICATION

    leave = get_leave_application(leave_id)

    if not leave:
        return jsonify({
            "success": False,
            "message": "Leave application not found."
        }), 404

    # OWNERSHIP CHECK

    if leave.get("userId") != user_id:
        return jsonify({
            "success": False,
            "message": "Unauthorized access."
        }), 403

    # STATUS CHECK

    if leave.get("status") != "PENDING":
        return jsonify({
            "success": False,
            "message": "Only pending applications can be cancelled."
        }), 400

    # CANCEL APPLICATION

    updated_leave = update_leave_status(
        leave_id=leave_id,
        status="CANCELLED",
        reviewed_by=user_id,
        remarks="Cancelled by applicant"
    )

    if not updated_leave:
        return jsonify({
            "success": False,
            "message": "Unable to cancel leave application."
        }), 500

    # NOTIFY APPLICANT

    create_notification(
        user_id=user_id,
        title="Leave Application Cancelled",
        message="Your leave application has been cancelled successfully.",
        notification_type="LEAVE",
        related_id=leave_id
    )

    return jsonify({
        "success": True,
        "message": "Leave application cancelled successfully.",
        "leave": updated_leave
    }), 200