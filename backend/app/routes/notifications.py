from flask import Blueprint, jsonify, request

from app.utils.auth import token_required

from app.services.notification_service import (
    get_user_notifications,
    get_unread_notifications,
    get_unread_count,
    mark_notification_read,
    mark_all_notifications_read,
    delete_notification
)

notifications_bp = Blueprint(
    "notifications",
    __name__,
    url_prefix="/api/notifications"
)


# =====================================
# GET ALL NOTIFICATIONS
# =====================================

@notifications_bp.route("/", methods=["GET"])
@token_required()
def get_notifications():

    user_id = request.user.get("user_id")

    notifications = get_user_notifications(user_id)

    return jsonify({
        "success": True,
        "count": len(notifications),
        "notifications": notifications
    }), 200


# =====================================
# GET UNREAD NOTIFICATIONS
# =====================================

@notifications_bp.route("/unread", methods=["GET"])
@token_required()
def unread_notifications():

    user_id = request.user.get("user_id")

    notifications = get_unread_notifications(user_id)

    return jsonify({
        "success": True,
        "count": len(notifications),
        "notifications": notifications
    }), 200


# =====================================
# GET UNREAD COUNT
# =====================================

@notifications_bp.route("/unread-count", methods=["GET"])
@token_required()
def unread_notification_count():

    user_id = request.user.get("user_id")

    count = get_unread_count(user_id)

    return jsonify({
        "success": True,
        "unreadCount": count
    }), 200


# =====================================
# MARK ONE AS READ
# =====================================

@notifications_bp.route("/<notification_id>/read", methods=["PUT"])
@token_required()
def mark_read(notification_id):

    user_id = request.user.get("user_id")

    notification = mark_notification_read(
        user_id,
        notification_id
    )

    if not notification:
        return jsonify({
            "success": False,
            "message": "Notification not found."
        }), 404

    return jsonify({
        "success": True,
        "message": "Notification marked as read.",
        "notification": notification
    }), 200


# =====================================
# MARK ALL AS READ
# =====================================

@notifications_bp.route("/read-all", methods=["PUT"])
@token_required()
def read_all():

    user_id = request.user.get("user_id")

    count = mark_all_notifications_read(user_id)

    return jsonify({
        "success": True,
        "message": "All notifications marked as read.",
        "updatedCount": count
    }), 200


# =====================================
# DELETE NOTIFICATION
# =====================================

@notifications_bp.route("/<notification_id>", methods=["DELETE"])
@token_required()
def remove_notification(notification_id):

    user_id = request.user.get("user_id")

    deleted = delete_notification(
        user_id,
        notification_id
    )

    if not deleted:
        return jsonify({
            "success": False,
            "message": "Notification not found."
        }), 404

    return jsonify({
        "success": True,
        "message": "Notification deleted successfully."
    }), 200