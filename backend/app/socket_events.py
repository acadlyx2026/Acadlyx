import jwt

from flask import request
from flask_socketio import join_room

from app.extensions import socketio
from app.config import Config


@socketio.on("connect")
def handle_connect(auth=None):

    # Validate authentication payload.
    if not auth or not isinstance(auth, dict):
        print("Socket connection rejected: Missing authentication")
        return False

    token = auth.get("token")

    if not token or not isinstance(token, str):
        print("Socket connection rejected: Missing JWT token")
        return False

    # Support raw JWT and Bearer token.
    if token.lower().startswith("bearer "):
        token = token.split(" ", 1)[1].strip()

    try:
        # Decode JWT.
        payload = jwt.decode(
            token,
            Config.JWT_SECRET_KEY,
            algorithms=["HS256"]
        )

        user_id = payload.get("user_id")
        role = payload.get("role")

        if not user_id or not role:
            print("Socket connection rejected: Invalid user information")
            return False

        # Store identity in the current connection context.
        request.user_id = user_id
        request.user_role = role

        # Join private user room.
        join_room(f"user:{user_id}")

        print(
            f"Socket connected: User={user_id}, Role={role}"
        )

        return True

    except jwt.ExpiredSignatureError:
        print("Socket connection rejected: Token expired")
        return False

    except jwt.InvalidTokenError as error:
        print(
            f"Socket connection rejected: Invalid token - {error}"
        )
        return False

    except Exception as error:
        print(f"Socket connection error: {error}")
        return False


@socketio.on("disconnect")
def handle_disconnect(reason=None):

    print(
        f"Socket client disconnected: {reason}"
    )
