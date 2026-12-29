import jwt
from datetime import datetime, timezone

from app.config import Config


def create_qr_token(session_id, expires_at):
    """
    Create a signed QR token for an attendance session.
    """

    if not session_id:
        raise ValueError("Session ID is required.")

    now = datetime.now(timezone.utc)

    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(
            expires_at.replace("Z", "+00:00")
        )

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        raise ValueError("Attendance session has expired.")

    payload = {
        "type": "attendance_qr",
        "session_id": session_id,
        "iat": now,
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        Config.JWT_SECRET_KEY,
        algorithm="HS256"
    )


def decode_qr_token(token):
    """
    Validate and decode an attendance QR token.
    """

    if not token:
        return None

    try:
        payload = jwt.decode(
            token,
            Config.JWT_SECRET_KEY,
            algorithms=["HS256"],
            options={
                "require": ["exp", "iat", "session_id", "type"]
            }
        )

        if payload.get("type") != "attendance_qr":
            return None

        if not payload.get("session_id"):
            return None

        return payload

    except (
        jwt.ExpiredSignatureError,
        jwt.InvalidTokenError,
        TypeError,
        ValueError
    ):
        return None