from app.extensions import socketio


def notify_user(user_id, event_type, data=None):
    """
    Send a real-time event to one authenticated user.
    """

    if not user_id:
        return False

    payload = {
        "event": event_type,
        "data": data or {}
    }

    room = f"user:{user_id}"

    try:
        # General real-time update
        socketio.emit(
            "data_updated",
            payload,
            room=room
        )

        # Dedicated notification event
        if event_type == "notification":
            socketio.emit(
                "notification",
                payload["data"],
                room=room
            )

        return True

    except Exception as error:
        print(f"Socket notification error: {error}")
        return False


def notify_users(user_ids, event_type, data=None):
    """
    Send a real-time event to multiple authenticated users.
    """

    if not user_ids:
        return

    unique_user_ids = set(filter(None, user_ids))

    for user_id in unique_user_ids:
        notify_user(user_id, event_type, data)


def notify_role(role, event_type, data=None):
    """
    Send a real-time event to all connected users with a specific role.

    Role-based room management can be implemented when required.
    """

    if not role:
        return False

    # Role-based rooms are not currently implemented.
    return False