from datetime import datetime, timezone

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import (
    token_required,
    verify_password,
    hash_password
)


profile_bp = Blueprint(
    "profile",
    __name__,
    url_prefix="/profile"
)


# ============================================================
# HELPERS
# ============================================================

def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def get_item(table, entity_type, item_id):
    """
    Get a master-data record from PortalData.

    PK = ENTITY_TYPE#ID
    SK = PROFILE
    """

    if not item_id:
        return None

    response = table.get_item(
        Key={
            "PK": f"{entity_type}#{item_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


def get_student_by_user_id(table, user_id):
    """
    Find the student record linked to the authenticated user.

    Existing schema does not use a userId GSI,
    so use paginated scanning.
    """

    scan_kwargs = {
        "FilterExpression": (
            "entityType = :entityType "
            "AND userId = :userId"
        ),
        "ExpressionAttributeValues": {
            ":entityType": "STUDENT",
            ":userId": user_id
        }
    }

    while True:

        response = table.scan(**scan_kwargs)

        items = response.get("Items", [])

        if items:
            return items[0]

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            return None

        scan_kwargs["ExclusiveStartKey"] = last_key


def clean_user(user):
    """
    Never expose password information.
    """

    safe_user = dict(user or {})

    safe_user.pop("passwordHash", None)
    safe_user.pop("password", None)

    return safe_user


def get_master_name(item, default="—"):

    if not item:
        return default

    return (
        item.get("name")
        or item.get("departmentName")
        or item.get("courseName")
        or item.get("semesterName")
        or item.get("sectionName")
        or default
    )


# ============================================================
# BUILD COMPLETE STUDENT PROFILE
# ============================================================

def build_student_profile(table, user, student):
    """
    Combine USER information, STUDENT information
    and academic master-data information.
    """

    department = get_item(
        table,
        "DEPARTMENT",
        student.get("departmentId")
    )

    course = get_item(
        table,
        "COURSE",
        student.get("courseId")
    )

    section = get_item(
        table,
        "SECTION",
        student.get("sectionId")
    )

    academic_year = get_item(
        table,
        "ACADEMIC_YEAR",
        student.get("academicYearId")
    )

    semester = get_item(
        table,
        "SEMESTER",
        student.get("semesterId")
    )

    profile = {

        # ----------------------------------------------------
        # IDENTIFICATION
        # ----------------------------------------------------

        "studentId": student.get("studentId", ""),
        "userId": student.get("userId", ""),

        "admissionNumber": student.get(
            "admissionNumber",
            ""
        ),

        "rollNumber": student.get(
            "rollNumber",
            ""
        ),

        # ----------------------------------------------------
        # BASIC INFORMATION
        # ----------------------------------------------------

        "name": (
            student.get("name")
            or user.get("name", "")
        ),

        "email": (
            student.get("email")
            or user.get("email", "")
        ),

        "phone": (
            student.get("phone")
            or user.get("phone", "")
        ),

        # ----------------------------------------------------
        # PERSONAL INFORMATION
        # ----------------------------------------------------

        "dateOfBirth": student.get(
            "dateOfBirth",
            ""
        ),

        "gender": student.get(
            "gender",
            ""
        ),

        "bloodGroup": student.get(
            "bloodGroup",
            ""
        ),

        # ----------------------------------------------------
        # ADDRESS INFORMATION
        # ----------------------------------------------------

        "addressLine1": student.get(
            "addressLine1",
            ""
        ),

        "addressLine2": student.get(
            "addressLine2",
            ""
        ),

        "city": student.get(
            "city",
            ""
        ),

        "state": student.get(
            "state",
            ""
        ),

        "pinCode": student.get(
            "pinCode",
            ""
        ),

        "country": student.get(
            "country",
            ""
        ),

        # ----------------------------------------------------
        # GUARDIAN INFORMATION
        # ----------------------------------------------------

        "guardianName": student.get(
            "guardianName",
            ""
        ),

        "guardianRelationship": student.get(
            "guardianRelationship",
            ""
        ),

        "guardianPhone": student.get(
            "guardianPhone",
            ""
        ),

        "guardianEmail": student.get(
            "guardianEmail",
            ""
        ),

        # ----------------------------------------------------
        # EMERGENCY INFORMATION
        # ----------------------------------------------------

        "emergencyContact": student.get(
            "emergencyContact",
            ""
        ),

        # ----------------------------------------------------
        # ADDITIONAL INFORMATION
        # ----------------------------------------------------

        "admissionDate": student.get(
            "admissionDate",
            ""
        ),

        "studentCategory": student.get(
            "studentCategory",
            ""
        ),

        "nationality": student.get(
            "nationality",
            ""
        ),

        "allergies": student.get(
            "allergies",
            ""
        ),

        "medicalInformation": student.get(
            "medicalInformation",
            ""
        ),

        "profilePhoto": student.get(
            "profilePhoto"
        ),

        # ----------------------------------------------------
        # STATUS
        # ----------------------------------------------------

        "status": student.get(
            "status",
            user.get("status", "active")
        ),

        # ----------------------------------------------------
        # ACADEMIC INFORMATION
        # ----------------------------------------------------

        "department": {
            "id": student.get("departmentId"),
            "name": get_master_name(department),
            "code": (
                department.get("code", "")
                if department
                else ""
            )
        },

        "course": {
            "id": student.get("courseId"),
            "name": get_master_name(course),
            "code": (
                course.get("code", "")
                if course
                else ""
            )
        },

        "section": {
            "id": student.get("sectionId"),
            "name": get_master_name(section),
            "code": (
                section.get("code", "")
                if section
                else ""
            )
        },

        "academicYear": {
            "id": student.get("academicYearId"),
            "name": get_master_name(academic_year)
        },

        "semester": {
            "id": student.get("semesterId"),
            "name": get_master_name(semester)
        }
    }

    return profile


# ============================================================
# GET PROFILE
# GET /profile
# ============================================================

@profile_bp.get("")
@token_required([
    "super_admin",
    "admin",
    "teacher",
    "student"
])
def get_profile():

    try:

        user_id = request.user.get("user_id")
        role = request.user.get("role")

        if not user_id:

            return {
                "success": False,
                "message": "Authentication information missing"
            }, 401

        table = get_portal_table()

        # ----------------------------------------------------
        # GET USER
        # ----------------------------------------------------

        response = table.get_item(
            Key={
                "PK": f"USER#{user_id}",
                "SK": "PROFILE"
            }
        )

        user = response.get("Item")

        if not user:

            return {
                "success": False,
                "message": "Profile not found"
            }, 404

        # ----------------------------------------------------
        # STUDENT PROFILE
        # ----------------------------------------------------

        if role == "student":

            student = get_student_by_user_id(
                table,
                user_id
            )

            if not student:

                return {
                    "success": False,
                    "message": "Student profile not found"
                }, 404

            profile = build_student_profile(
                table,
                user,
                student
            )

            return {
                "success": True,
                "user": profile
            }, 200

        # ----------------------------------------------------
        # OTHER ROLES
        # ----------------------------------------------------

        return {
            "success": True,
            "user": clean_user(user)
        }, 200

    except Exception as error:

        print(
            "GET PROFILE ERROR:",
            str(error)
        )

        return {
            "success": False,
            "message": "Unable to fetch profile"
        }, 500


# ============================================================
# UPDATE PROFILE
# PUT /profile
#
# STUDENTS CANNOT UPDATE THEIR PROFILES.
# OTHER ROLES CAN UPDATE NAME AND PHONE.
# ============================================================

@profile_bp.put("")
@token_required([
    "super_admin",
    "admin",
    "teacher",
    "student"
])
def update_profile():

    try:

        user_id = request.user.get("user_id")
        role = request.user.get("role")

        if not user_id:

            return {
                "success": False,
                "message": "Authentication information missing"
            }, 401

        # ----------------------------------------------------
        # STUDENT PROFILE IS READ-ONLY
        # ----------------------------------------------------

        if role == "student":

            return {
                "success": False,
                "message": (
                    "Students cannot update profile information. "
                    "Please contact the administrator."
                )
            }, 403

        data = request.get_json(silent=True) or {}

        if not isinstance(data, dict):

            return {
                "success": False,
                "message": "Invalid request data"
            }, 400

        name = data.get("name")
        phone = data.get("phone")

        if name is None and phone is None:

            return {
                "success": False,
                "message": "No fields to update"
            }, 400

        table = get_portal_table()

        timestamp = datetime.now(
            timezone.utc
        ).isoformat()

        update_parts = []
        expression_names = {}
        expression_values = {}

        if name is not None:

            name = str(name).strip()

            if not name:

                return {
                    "success": False,
                    "message": "Name cannot be empty"
                }, 400

            update_parts.append("#name = :name")

            expression_names["#name"] = "name"
            expression_values[":name"] = name

        if phone is not None:

            phone = str(phone).strip()

            update_parts.append("#phone = :phone")

            expression_names["#phone"] = "phone"
            expression_values[":phone"] = phone

        update_parts.append("#updatedAt = :updatedAt")

        expression_names["#updatedAt"] = "updatedAt"
        expression_values[":updatedAt"] = timestamp

        response = table.update_item(
            Key={
                "PK": f"USER#{user_id}",
                "SK": "PROFILE"
            },
            UpdateExpression=(
                "SET " + ", ".join(update_parts)
            ),
            ExpressionAttributeNames=expression_names,
            ExpressionAttributeValues=expression_values,
            ReturnValues="ALL_NEW"
        )

        updated_user = clean_user(
            response.get("Attributes", {})
        )

        return {
            "success": True,
            "message": "Profile updated successfully",
            "user": updated_user
        }, 200

    except Exception as error:

        print(
            "UPDATE PROFILE ERROR:",
            str(error)
        )

        return {
            "success": False,
            "message": "Unable to update profile"
        }, 500


# ============================================================
# CHANGE PASSWORD
# PUT /profile/password
# ============================================================

@profile_bp.put("/password")
@token_required([
    "super_admin",
    "admin",
    "teacher",
    "student"
])
def change_password():

    try:

        user_id = request.user.get("user_id")

        if not user_id:

            return {
                "success": False,
                "message": "Authentication information missing"
            }, 401

        data = request.get_json(silent=True) or {}

        if not isinstance(data, dict):

            return {
                "success": False,
                "message": "Invalid request data"
            }, 400

        current_password = data.get(
            "currentPassword",
            ""
        )

        new_password = data.get(
            "newPassword",
            ""
        )

        # ----------------------------------------------------
        # VALIDATION
        # ----------------------------------------------------

        if not current_password or not new_password:

            return {
                "success": False,
                "message": (
                    "Current and new password are required"
                )
            }, 400

        if len(new_password) < 8:

            return {
                "success": False,
                "message": (
                    "New password must contain "
                    "at least 8 characters"
                )
            }, 400

        table = get_portal_table()

        # ----------------------------------------------------
        # GET USER
        # ----------------------------------------------------

        response = table.get_item(
            Key={
                "PK": f"USER#{user_id}",
                "SK": "PROFILE"
            }
        )

        user = response.get("Item")

        if not user:

            return {
                "success": False,
                "message": "User not found"
            }, 404

        # ----------------------------------------------------
        # VERIFY CURRENT PASSWORD
        # ----------------------------------------------------

        if not verify_password(
            current_password,
            user.get("passwordHash", "")
        ):

            return {
                "success": False,
                "message": "Current password is incorrect"
            }, 401

        # ----------------------------------------------------
        # UPDATE PASSWORD
        # ----------------------------------------------------

        table.update_item(
            Key={
                "PK": f"USER#{user_id}",
                "SK": "PROFILE"
            },
            UpdateExpression=(
                "SET passwordHash = :passwordHash, "
                "updatedAt = :updatedAt, "
                "mustChangePassword = :mustChangePassword"
            ),
            ExpressionAttributeValues={
                ":passwordHash": hash_password(
                    new_password
                ),
                ":updatedAt": datetime.now(
                    timezone.utc
                ).isoformat(),
                ":mustChangePassword": False
            }
        )

        return {
            "success": True,
            "message": "Password changed successfully"
        }, 200

    except Exception as error:

        print(
            "CHANGE PASSWORD ERROR:",
            str(error)
        )

        return {
            "success": False,
            "message": "Unable to change password"
        }, 500