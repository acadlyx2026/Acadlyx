import uuid
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify
from boto3.dynamodb.conditions import Attr

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


additional_subject_registration_bp = Blueprint(
    "additional_subject_registration_bp",
    __name__,
    url_prefix="/additional-subjects"
)


# =========================================================
# HELPERS
# =========================================================

def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def scan_all(table, filter_expression=None):
    items = []
    scan_kwargs = {}

    if filter_expression is not None:
        scan_kwargs["FilterExpression"] = filter_expression

    while True:
        response = table.scan(**scan_kwargs)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    return items


def get_profile(table, entity_type, entity_id):
    response = table.get_item(
        Key={
            "PK": f"{entity_type}#{entity_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


def find_student_by_user_id(table, user_id):
    students = scan_all(
        table,
        Attr("entityType").eq("STUDENT")
    )

    for student in students:
        if student.get("userId") == user_id:
            return student

    return None


def find_registration(table, student_id, subject_id):
    registrations = scan_all(
        table,
        Attr("entityType").eq("SUBJECT_REGISTRATION")
    )

    for registration in registrations:

        if (
            registration.get("studentId") == student_id
            and registration.get("subjectId") == subject_id
            and registration.get("registrationStatus") == "registered"
        ):
            return registration

    return None


def validate_subject_context(student, subject):

    for field in ["academicYearId", "semesterId"]:

        if student.get(field) != subject.get(field):

            return False, (
                f"Student and subject {field} do not match."
            )

    return True, None


def create_registration(
    table,
    student,
    subject,
    subject_type,
    created_by
):

    registration_id = str(uuid.uuid4())

    timestamp = now_iso()

    registration = {
        "PK": f"SUBJECT_REGISTRATION#{registration_id}",
        "SK": "PROFILE",

        "entityType": "SUBJECT_REGISTRATION",

        "registrationId": registration_id,

        "studentId": student.get("studentId"),
        "userId": student.get("userId"),

        "studentName": student.get("name"),
        "rollNumber": student.get("rollNumber"),

        "subjectId": subject.get("subjectId"),
        "subjectCode": subject.get("code"),
        "subjectName": subject.get("name"),

        "courseId": student.get("courseId"),
        "departmentId": student.get("departmentId"),
        "sectionId": student.get("sectionId"),

        "academicYearId": student.get("academicYearId"),
        "semesterId": student.get("semesterId"),

        "subjectType": subject_type,

        "registrationStatus": "registered",

        "registeredAt": timestamp,
        "createdAt": timestamp,
        "updatedAt": timestamp,

        "createdBy": created_by
    }

    table.put_item(
        Item=registration
    )

    return registration


def get_request_profile(table, request_id):

    response = table.get_item(
        Key={
            "PK": f"ADDITIONAL_SUBJECT_REQUEST#{request_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item")


# =========================================================
# STUDENT: AVAILABLE SUBJECTS
# =========================================================

@additional_subject_registration_bp.route(
    "/available",
    methods=["GET"]
)
@token_required(["student"])
def get_available_additional_subjects():

    table = get_portal_table()

    user_id = request.user.get("user_id")

    student = find_student_by_user_id(
        table,
        user_id
    )

    if not student:

        return jsonify({
            "success": False,
            "message": "Student profile not found."
        }), 404

    if student.get("status") != "active":

        return jsonify({
            "success": False,
            "message": "Student account is inactive."
        }), 403

    # Get all active subjects
    subjects = scan_all(
        table,
        Attr("entityType").eq("SUBJECT")
    )

    subjects = [
        subject
        for subject in subjects
        if subject.get("status") == "active"
        and subject.get("academicYearId")
            == student.get("academicYearId")
        and subject.get("semesterId")
            == student.get("semesterId")
    ]

    # Get current registrations
    registrations = scan_all(
        table,
        Attr("entityType").eq("SUBJECT_REGISTRATION")
    )

    registered_subject_ids = {
        registration.get("subjectId")
        for registration in registrations
        if registration.get("studentId")
            == student.get("studentId")
        and registration.get("registrationStatus")
            == "registered"
    }

    # Get student's previous requests
    requests = scan_all(
        table,
        Attr("entityType").eq(
            "ADDITIONAL_SUBJECT_REQUEST"
        )
    )

    student_requests = [
        r
        for r in requests
        if r.get("studentId")
            == student.get("studentId")
    ]

    requested_subject_ids = {
        r.get("subjectId")
        for r in student_requests
        if r.get("status") == "pending"
    }

    # Remove already registered and pending subjects
    available_subjects = []

    for subject in subjects:

        subject_id = subject.get("subjectId")

        if subject_id in registered_subject_ids:
            continue

        if subject_id in requested_subject_ids:
            continue

        available_subjects.append(subject)

    return jsonify({
        "success": True,
        "subjects": available_subjects,
        "total": len(available_subjects)
    }), 200


# =========================================================
# STUDENT: SUBMIT ADDITIONAL SUBJECT REQUEST
# =========================================================

@additional_subject_registration_bp.route(
    "/request",
    methods=["POST"]
)
@token_required(["student"])
def submit_additional_subject_request():

    data = request.get_json() or {}

    subject_id = data.get("subjectId")
    reason = data.get("reason", "").strip()

    if not subject_id:

        return jsonify({
            "success": False,
            "message": "subjectId is required."
        }), 400

    if not reason:

        return jsonify({
            "success": False,
            "message": "Please provide a reason for your request."
        }), 400

    if len(reason) > 1000:

        return jsonify({
            "success": False,
            "message": "Reason cannot exceed 1000 characters."
        }), 400

    table = get_portal_table()

    user_id = request.user.get("user_id")

    student = find_student_by_user_id(
        table,
        user_id
    )

    if not student:

        return jsonify({
            "success": False,
            "message": "Student profile not found."
        }), 404

    if student.get("status") != "active":

        return jsonify({
            "success": False,
            "message": "Your student account is inactive."
        }), 403

    subject = get_profile(
        table,
        "SUBJECT",
        subject_id
    )

    if not subject:

        return jsonify({
            "success": False,
            "message": "Subject not found."
        }), 404

    if subject.get("status") != "active":

        return jsonify({
            "success": False,
        "message": "Subject is inactive."
        }), 400

    # Validate academic context
    valid, error = validate_subject_context(
        student,
        subject
    )

    if not valid:

        return jsonify({
            "success": False,
            "message": error
        }), 400

    # Prevent duplicate registration
    existing_registration = find_registration(
        table,
        student.get("studentId"),
        subject_id
    )

    if existing_registration:

        return jsonify({
            "success": False,
            "message": "You are already registered for this subject."
        }), 409

    # Check existing requests
    existing_requests = scan_all(
        table,
        Attr("entityType").eq(
            "ADDITIONAL_SUBJECT_REQUEST"
        )
    )

    for existing_request in existing_requests:

        if (
            existing_request.get("studentId")
                == student.get("studentId")
            and existing_request.get("subjectId")
                == subject_id
            and existing_request.get("status")
                == "pending"
        ):

            return jsonify({
                "success": False,
                "message": "You already have a pending request for this subject."
            }), 409

    request_id = str(uuid.uuid4())

    timestamp = now_iso()

    request_item = {
        "PK": f"ADDITIONAL_SUBJECT_REQUEST#{request_id}",
        "SK": "PROFILE",

        "entityType": "ADDITIONAL_SUBJECT_REQUEST",

        "requestId": request_id,

        "studentId": student.get("studentId"),
        "userId": student.get("userId"),

        "studentName": student.get("name"),
        "rollNumber": student.get("rollNumber"),

        "subjectId": subject.get("subjectId"),
        "subjectCode": subject.get("code"),
        "subjectName": subject.get("name"),

        "courseId": student.get("courseId"),
        "departmentId": student.get("departmentId"),
        "sectionId": student.get("sectionId"),

        "academicYearId": student.get("academicYearId"),
        "semesterId": student.get("semesterId"),

        "reason": reason,

        "status": "pending",

        "requestedAt": timestamp,

        "createdAt": timestamp,
        "updatedAt": timestamp
    }

    table.put_item(
        Item=request_item
    )

    return jsonify({
        "success": True,
        "message": "Additional subject request submitted successfully.",
        "request": request_item
    }), 201


# =========================================================
# STUDENT: MY REQUESTS
# =========================================================

@additional_subject_registration_bp.route(
    "/my-requests",
    methods=["GET"]
)
@token_required(["student"])
def get_my_additional_subject_requests():

    table = get_portal_table()

    user_id = request.user.get("user_id")

    student = find_student_by_user_id(
        table,
        user_id
    )

    if not student:

        return jsonify({
            "success": False,
            "message": "Student profile not found."
        }), 404

    requests = scan_all(
        table,
        Attr("entityType").eq(
            "ADDITIONAL_SUBJECT_REQUEST"
        )
    )

    my_requests = [
        r
        for r in requests
        if r.get("studentId")
            == student.get("studentId")
    ]

    my_requests.sort(
        key=lambda r: r.get("requestedAt", ""),
        reverse=True
    )

    return jsonify({
        "success": True,
        "requests": my_requests,
        "total": len(my_requests)
    }), 200


# =========================================================
# ADMIN: VIEW ADDITIONAL SUBJECT REQUESTS
# =========================================================

@additional_subject_registration_bp.route(
    "/requests",
    methods=["GET"]
)
@token_required(["super_admin", "admin"])
def get_additional_subject_requests():

    table = get_portal_table()

    status = request.args.get("status")

    requests = scan_all(
        table,
        Attr("entityType").eq(
            "ADDITIONAL_SUBJECT_REQUEST"
        )
    )

    if status:

        requests = [
            r
            for r in requests
            if r.get("status") == status
        ]

    requests.sort(
        key=lambda r: r.get("requestedAt", ""),
        reverse=True
    )

    return jsonify({
        "success": True,
        "requests": requests,
        "total": len(requests)
    }), 200


# =========================================================
# ADMIN: APPROVE ADDITIONAL SUBJECT REQUEST
# =========================================================

@additional_subject_registration_bp.route(
    "/requests/<request_id>/approve",
    methods=["PUT"]
)
@token_required(["super_admin", "admin"])
def approve_additional_subject_request(request_id):

    table = get_portal_table()

    request_item = get_request_profile(
        table,
        request_id
    )

    if not request_item:

        return jsonify({
            "success": False,
            "message": "Request not found."
        }), 404

    if request_item.get("status") != "pending":

        return jsonify({
            "success": False,
            "message": "This request has already been processed."
        }), 400

    student = get_profile(
        table,
        "STUDENT",
        request_item.get("studentId")
    )

    subject = get_profile(
        table,
        "SUBJECT",
        request_item.get("subjectId")
    )

    if not student:

        return jsonify({
            "success": False,
            "message": "Student profile not found."
        }), 404

    if not subject:

        return jsonify({
            "success": False,
            "message": "Subject not found."
        }), 404

    if student.get("status") != "active":

        return jsonify({
            "success": False,
            "message": "Student account is inactive."
        }), 400

    if subject.get("status") != "active":

        return jsonify({
            "success": False,
            "message": "Subject is inactive."
        }), 400

    # Validate academic context again
    valid, error = validate_subject_context(
        student,
        subject
    )

    if not valid:

        return jsonify({
            "success": False,
            "message": error
        }), 400

    # Check duplicate registration
    existing = find_registration(
        table,
        student.get("studentId"),
        subject.get("subjectId")
    )

    if existing:

        return jsonify({
            "success": False,
            "message": "Student is already registered for this subject."
        }), 409

    # Create actual subject registration
    registration = create_registration(
        table,
        student,
        subject,
        "additional",
        request.user.get("user_id")
    )

    # Update request status
    timestamp = now_iso()

    request_item["status"] = "approved"
    request_item["approvedAt"] = timestamp
    request_item["approvedBy"] = request.user.get("user_id")
    request_item["updatedAt"] = timestamp
    request_item["registrationId"] = registration.get(
        "registrationId"
    )

    table.put_item(
        Item=request_item
    )

    return jsonify({
        "success": True,
        "message": "Additional subject request approved successfully.",
        "request": request_item,
        "registration": registration
    }), 200


# =========================================================
# ADMIN: REJECT ADDITIONAL SUBJECT REQUEST
# =========================================================

@additional_subject_registration_bp.route(
    "/requests/<request_id>/reject",
    methods=["PUT"]
)
@token_required(["super_admin", "admin"])
def reject_additional_subject_request(request_id):

    data = request.get_json() or {}

    rejection_reason = data.get(
        "reason",
        ""
    ).strip()

    if not rejection_reason:

        return jsonify({
            "success": False,
            "message": "Rejection reason is required."
        }), 400

    table = get_portal_table()

    request_item = get_request_profile(
        table,
        request_id
    )

    if not request_item:

        return jsonify({
            "success": False,
            "message": "Request not found."
        }), 404

    if request_item.get("status") != "pending":

        return jsonify({
            "success": False,
            "message": "This request has already been processed."
        }), 400

    timestamp = now_iso()

    request_item["status"] = "rejected"
    request_item["rejectionReason"] = rejection_reason
    request_item["rejectedAt"] = timestamp
    request_item["rejectedBy"] = request.user.get("user_id")
    request_item["updatedAt"] = timestamp

    table.put_item(
        Item=request_item
    )

    return jsonify({
        "success": True,
        "message": "Additional subject request rejected.",
        "request": request_item
    }), 200