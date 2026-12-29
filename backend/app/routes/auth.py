import uuid
import hashlib
import time

from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config

from app.services.auth_service import (
    get_user_by_email,
    create_user,
    update_user,
)

from app.services.email_service import send_password_reset_email

from app.utils.auth import (
    verify_password,
    create_access_token,
    hash_password,
    token_required,
)

from app.services.dynamodb_service import get_table

from app.services.password_reset_service import (
    create_password_reset_token,
    save_password_reset,
    validate_reset_token,
    delete_password_reset,
)


auth_bp = Blueprint("auth", __name__, url_prefix="/auth")


# ============================================================
# PASSWORD RESET HELPERS
# ============================================================

def hash_reset_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def validate_new_password(password):

    if len(password) < 8:
        return False, "Password must contain at least 8 characters"

    if not any(char.isupper() for char in password):
        return False, "Password must contain an uppercase letter"

    if not any(char.islower() for char in password):
        return False, "Password must contain a lowercase letter"

    if not any(char.isdigit() for char in password):
        return False, "Password must contain a number"

    if not any(not char.isalnum() for char in password):
        return False, "Password must contain a special character"

    return True, "Password is valid"


# ============================================================
# LOGIN
# ============================================================

@auth_bp.post("/login")
def login():

    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return {
            "success": False,
            "message": "Email and password are required"
        }, 400

    try:

        # STEP 1: FIND USER

        user = get_user_by_email(email)

        if not user:
            return {
                "success": False,
                "message": "Invalid email or password"
            }, 401

        # STEP 2: CHECK USER STATUS

        if user.get("status") != "active":
            return {
                "success": False,
                "message": "Account is inactive"
            }, 403

        # STEP 3: GET PASSWORD HASH

        password_hash = user.get("passwordHash")

        if not password_hash:
            return {
                "success": False,
                "message": "User authentication is not configured"
            }, 500

        # STEP 4: VERIFY PASSWORD

        try:
            password_matches = verify_password(
                password,
                password_hash
            )

        except Exception:
            print("Password verification failed.")
            raise

        if not password_matches:
            return {
                "success": False,
                "message": "Invalid email or password"
            }, 401

        # STEP 5: TEACHER ACCOUNT VALIDATION

        if user.get("role") == "teacher":

            teacher_id = user.get("teacherId")

            if not teacher_id:
                return {
                    "success": False,
                    "message": "Teacher account information not found"
                }, 403

            table = get_table(Config.PORTAL_TABLE)

            teacher_response = table.get_item(
                Key={
                    "PK": f"TEACHER#{teacher_id}",
                    "SK": "PROFILE"
                }
            )

            teacher = teacher_response.get("Item")

            if not teacher:
                return {
                    "success": False,
                    "message": "Teacher account not found"
                }, 403

            if teacher.get("status") != "active":
                return {
                    "success": False,
                    "message": (
                        "Your teacher account has been deactivated. "
                        "Please contact your administrator."
                    )
                }, 403

        # STEP 6: GENERATE ACCESS TOKEN

        token = create_access_token(
            user_id=user["userId"],
            role=user["role"]
        )

        # STEP 7: RETURN SUCCESS

        return {
            "success": True,
            "message": "Login successful",
            "token": token,
            "user": {
                "userId": user["userId"],
                "name": user.get("name", ""),
                "email": user["email"],
                "role": user["role"],
                "status": user["status"]
            }
        }, 200

    except Exception as error:

        print("LOGIN ERROR:", str(error))

        return {
            "success": False,
            "message": "Login failed"
        }, 500


# ============================================================
# FORGOT PASSWORD
# ============================================================

@auth_bp.post("/forgot-password")
def forgot_password():

    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()

    if not email:
        return {
            "success": False,
            "message": "Email is required"
        }, 400

    generic_message = (
        "If the account exists, password reset instructions will be sent."
    )

    try:

        # STEP 1: FIND USER

        user = get_user_by_email(email)

        if not user:
            return {
                "success": True,
                "message": generic_message
            }, 200

        # STEP 2: GENERATE RESET TOKEN

        raw_token, token_hash, expires_at = create_password_reset_token()

        # STEP 3: SAVE TOKEN IN DYNAMODB

        save_password_reset(
            user=user,
            raw_token=raw_token,
            token_hash=token_hash,
            expires_at=expires_at
        )

        # STEP 4: CREATE RESET LINK

        reset_link = (
            f"{Config.FRONTEND_URL}/reset-password"
            f"?token={raw_token}"
        )

        # STEP 5: SEND EMAIL

        email_sent = send_password_reset_email(
            email=email,
            reset_link=reset_link
        )

        if not email_sent:
            return {
                "success": False,
                "message": "Unable to send reset email. Please try again."
            }, 500

        return {
            "success": True,
            "message": generic_message
        }, 200

    except Exception as error:

        print("PASSWORD RESET ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to process password reset request"
        }, 500


# ============================================================
# RESET PASSWORD
# ============================================================

@auth_bp.post("/reset-password")
def reset_password():

    data = request.get_json(silent=True) or {}

    token = data.get("token", "").strip()
    new_password = data.get("new_password", "")

    if not token or not new_password:
        return {
            "success": False,
            "message": "Token and new password are required"
        }, 400

    is_valid, message = validate_new_password(new_password)

    if not is_valid:
        return {
            "success": False,
            "message": message
        }, 400

    try:

        # STEP 1: HASH TOKEN

        hashed_token = hash_reset_token(token)

        # STEP 2: FIND AND VALIDATE RESET REQUEST

        reset_data = validate_reset_token(hashed_token)

        if not reset_data:
            return {
                "success": False,
                "message": "Invalid or expired reset token"
            }, 400

        # STEP 3: FIND USER

        user_id = reset_data.get("userId")

        user = get_user_by_email(
            reset_data.get("email", "")
        )

        if not user or user.get("userId") != user_id:
            return {
                "success": False,
                "message": "Unable to identify account"
            }, 400

        # STEP 4: UPDATE PASSWORD

        new_password_hash = hash_password(new_password)

        user["passwordHash"] = new_password_hash

        user["updatedAt"] = datetime.now(
            timezone.utc
        ).isoformat()

        update_user(user)

        # STEP 5: VERIFY SAVED PASSWORD

        verification = get_user_by_email(
            reset_data.get("email", "")
        )

        if (
            not verification
            or verification.get("userId") != user_id
            or not verification.get("passwordHash")
            or not verify_password(
                new_password,
                verification["passwordHash"]
            )
        ):
            raise Exception("Password update verification failed")

        # STEP 6: DELETE USED RESET TOKEN

        delete_password_reset(
            reset_data["resetId"]
        )

        return {
            "success": True,
            "message": "Password reset successfully. You can now log in."
        }, 200

    except Exception as error:

        print("RESET PASSWORD ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to reset password"
        }, 500


# ============================================================
# FIRST SUPER ADMIN SETUP
# ============================================================

@auth_bp.post("/setup-super-admin")
def setup_super_admin():

    data = request.get_json(silent=True) or {}

    name = data.get("name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not name or not email or not password:
        return {
            "success": False,
            "message": "Name, email and password are required"
        }, 400

    if len(password) < 8:
        return {
            "success": False,
            "message": "Password must contain at least 8 characters"
        }, 400

    try:

        # STEP 1: CHECK EXISTING USER

        existing_user = get_user_by_email(email)

        if existing_user:
            return {
                "success": False,
                "message": "A user with this email already exists"
            }, 409

        # STEP 2: CREATE USER ID

        user_id = str(uuid.uuid4())

        now = datetime.now(
            timezone.utc
        ).isoformat()

        # STEP 3: CREATE SUPER ADMIN RECORD

        user = {
            "PK": f"USER#{user_id}",
            "SK": "PROFILE",
            "entityType": "USER",
            "userId": user_id,
            "name": name,
            "email": email,
            "passwordHash": hash_password(password),
            "role": "super_admin",
            "status": "active",
            "createdAt": now,
            "updatedAt": now
        }

        create_user(user)

        # STEP 4: RETURN SUCCESS

        return {
            "success": True,
            "message": "Super Admin created successfully",
            "user": {
                "userId": user_id,
                "name": name,
                "email": email,
                "role": "super_admin",
                "status": "active"
            }
        }, 201

    except Exception as error:

        print("SUPER ADMIN SETUP ERROR:", str(error))

        return {
            "success": False,
            "message": "Unable to create Super Admin"
        }, 500


# ============================================================
# CURRENT USER
# ============================================================

@auth_bp.get("/me")
@token_required(["super_admin", "admin", "teacher", "student"])
def get_current_user():

    return {
        "success": True,
        "user": {
            "userId": request.user.get("user_id"),
            "role": request.user.get("role")
        }
    }, 200