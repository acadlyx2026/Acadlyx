import bcrypt
import jwt

from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import request

from app.config import Config


# ============================================================
# PASSWORD HASHING
# ============================================================

def hash_password(password):
    password_bytes = password.encode("utf-8")

    salt = bcrypt.gensalt()

    hashed = bcrypt.hashpw(
        password_bytes,
        salt
    )

    return hashed.decode("utf-8")


# ============================================================
# PASSWORD VERIFICATION
# ============================================================

def verify_password(password, hashed_password):
    password_bytes = password.encode("utf-8")
    hashed_bytes = hashed_password.encode("utf-8")

    return bcrypt.checkpw(
        password_bytes,
        hashed_bytes
    )


# ============================================================
# CREATE JWT ACCESS TOKEN
# ============================================================

def create_access_token(user_id, role):
    now = datetime.now(timezone.utc)

    payload = {
        "user_id": user_id,
        "role": role,
        "iat": now,
        "exp": now + timedelta(
            hours=Config.JWT_EXPIRATION_HOURS
        )
    }

    return jwt.encode(
        payload,
        Config.JWT_SECRET_KEY,
        algorithm="HS256"
    )


# ============================================================
# DECODE JWT ACCESS TOKEN
# ============================================================

def decode_access_token(token):
    return jwt.decode(
        token,
        Config.JWT_SECRET_KEY,
        algorithms=["HS256"]
    )


# ============================================================
# JWT AUTHENTICATION MIDDLEWARE
# ============================================================

def token_required(allowed_roles=None):
    allowed_roles = allowed_roles or []

    def decorator(function):

        @wraps(function)
        def wrapper(*args, **kwargs):

            authorization = request.headers.get(
                "Authorization",
                ""
            )

            if not authorization:
                return {
                    "success": False,
                    "message": "Authorization token is required"
                }, 401

            parts = authorization.split(" ", 1)

            if (
                len(parts) != 2
                or parts[0].lower() != "bearer"
            ):
                return {
                    "success": False,
                    "message": "Invalid authorization format"
                }, 401

            token = parts[1].strip()

            if not token:
                return {
                    "success": False,
                    "message": "Authorization token is required"
                }, 401

            try:
                payload = decode_access_token(token)

            except jwt.ExpiredSignatureError:
                return {
                    "success": False,
                    "message": "Token has expired"
                }, 401

            except jwt.InvalidTokenError:
                return {
                    "success": False,
                    "message": "Invalid token"
                }, 401

            # ==================================================
            # ROLE AUTHORIZATION
            # ==================================================

            if (
                allowed_roles
                and payload.get("role") not in allowed_roles
            ):
                return {
                    "success": False,
                    "message": "Access denied"
                }, 403

            request.user = payload

            return function(
                *args,
                **kwargs
            )

        return wrapper

    return decorator