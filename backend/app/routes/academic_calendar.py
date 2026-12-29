import uuid
from datetime import datetime, date, timezone

from flask import Blueprint, request, jsonify

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


academic_calendar_bp = Blueprint(
    "academic_calendar",
    __name__,
    url_prefix="/api/academic-calendar"
)


# ============================================================
# CONSTANTS
# ============================================================

ALLOWED_EVENT_TYPES = {
    "HOLIDAY",
    "ACADEMIC_EVENT",
    "EXAMINATION",
    "WORKING_DAY",
    "COLLEGE_EVENT",
    "OTHER"
}

ALLOWED_ROLES = [
    "superadmin",
    "admin",
    "teacher",
    "student"
]


# ============================================================
# HELPERS
# ============================================================

def get_current_user():
    return getattr(request, "user", {}) or {}


def get_user_id():
    return get_current_user().get("user_id")


def get_user_role():
    return get_current_user().get("role")


def get_institution_id():
    """
    Resolve institution ID from the user's profile.

    Supports the current PortalData structure.
    """

    user_id = get_user_id()

    if not user_id:
        return None

    table = get_table(Config.PORTAL_TABLE)

    # Direct USER profile lookup
    response = table.get_item(
        Key={
            "PK": f"USER#{user_id}",
            "SK": "PROFILE"
        }
    )

    user_profile = response.get("Item")

    if user_profile:
        institution_id = (
            user_profile.get("institutionId")
            or user_profile.get("institution_id")
        )

        if institution_id:
            return institution_id

    # Fallback lookup for student/teacher profile
    response = table.scan(
        FilterExpression="userId = :userId",
        ExpressionAttributeValues={
            ":userId": user_id
        }
    )

    items = response.get("Items", [])

    for item in items:

        institution_id = (
            item.get("institutionId")
            or item.get("institution_id")
        )

        if institution_id:
            return institution_id

    return "DEFAULT"


def get_calendar_table():
    return get_table(
        Config.ACADEMIC_CALENDAR_TABLE
    )


def utc_now():
    return datetime.now(
        timezone.utc
    ).isoformat()


def parse_date(value):

    try:
        return date.fromisoformat(value)

    except (TypeError, ValueError):
        return None


def validate_event_data(data, partial=False):

    required_fields = [
        "title",
        "eventType",
        "startDate",
        "endDate"
    ]

    if not partial:

        for field in required_fields:

            if not data.get(field):
                return f"{field} is required"

    if "title" in data:

        if not isinstance(data["title"], str):
            return "Title must be a string"

        if not data["title"].strip():
            return "Title cannot be empty"

        if len(data["title"]) > 200:
            return "Title cannot exceed 200 characters"

    if "eventType" in data:

        if data["eventType"] not in ALLOWED_EVENT_TYPES:
            return (
                "Invalid eventType. Allowed types: "
                + ", ".join(ALLOWED_EVENT_TYPES)
            )

    start_date = None
    end_date = None

    if "startDate" in data:

        start_date = parse_date(
            data["startDate"]
        )

        if not start_date:
            return "startDate must use YYYY-MM-DD format"

    if "endDate" in data:

        end_date = parse_date(
            data["endDate"]
        )

        if not end_date:
            return "endDate must use YYYY-MM-DD format"

    if start_date and end_date:

        if end_date < start_date:
            return "endDate cannot be before startDate"

    return None


def event_to_response(item):

    return {
        "eventId": item.get("eventId"),
        "title": item.get("title"),
        "description": item.get("description", ""),
        "eventType": item.get("eventType"),
        "startDate": item.get("startDate"),
        "endDate": item.get("endDate"),
        "isHoliday": item.get("isHoliday", False),
        "isAllDay": item.get("isAllDay", True),
        "location": item.get("location"),
        "createdBy": item.get("createdBy"),
        "createdAt": item.get("createdAt"),
        "updatedAt": item.get("updatedAt")
    }


def get_event(event_id, institution_id):

    table = get_calendar_table()

    response = table.scan(
        FilterExpression=(
            "institutionId = :institutionId "
            "AND eventId = :eventId"
        ),
        ExpressionAttributeValues={
            ":institutionId": institution_id,
            ":eventId": event_id
        }
    )

    items = response.get("Items", [])

    if not items:
        return None

    return items[0]


# ============================================================
# CREATE EVENT
# ============================================================

@academic_calendar_bp.post("/")
@token_required(["superadmin", "admin"])
def create_event():

    data = request.get_json(silent=True) or {}

    error = validate_event_data(data)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    institution_id = get_institution_id()

    if not institution_id:
        return jsonify({
            "success": False,
            "message": "Institution not found"
        }), 403

    table = get_calendar_table()

    event_id = str(uuid.uuid4())

    start_date = data["startDate"]
    end_date = data["endDate"]

    now = utc_now()

    event = {
        "PK": f"CALENDAR#{institution_id}",
        "SK": f"EVENT#{start_date}#{event_id}",

        "entityType": "ACADEMIC_CALENDAR_EVENT",

        "institutionId": institution_id,
        "eventId": event_id,

        "title": data["title"].strip(),
        "description": data.get("description", ""),
        "eventType": data["eventType"],

        "startDate": start_date,
        "endDate": end_date,

        "isHoliday": data.get(
            "isHoliday",
            data["eventType"] == "HOLIDAY"
        ),

        "isAllDay": data.get("isAllDay", True),

        "location": data.get("location"),

        "createdBy": get_user_id(),

        "createdAt": now,
        "updatedAt": now
    }

    table.put_item(
        Item=event
    )

    return jsonify({
        "success": True,
        "message": "Calendar event created successfully",
        "event": event_to_response(event)
    }), 201


# ============================================================
# GET CALENDAR EVENTS
# ============================================================

@academic_calendar_bp.get("/")
@token_required(ALLOWED_ROLES)
def get_events():

    institution_id = get_institution_id()

    if not institution_id:
        return jsonify({
            "success": False,
            "message": "Institution not found"
        }), 403

    start_date = request.args.get("startDate")
    end_date = request.args.get("endDate")
    event_type = request.args.get("eventType")

    if start_date and not parse_date(start_date):

        return jsonify({
            "success": False,
            "message": "Invalid startDate format"
        }), 400

    if end_date and not parse_date(end_date):

        return jsonify({
            "success": False,
            "message": "Invalid endDate format"
        }), 400

    table = get_calendar_table()

    response = table.scan(
        FilterExpression=(
            "PK = :pk "
            "AND entityType = :entityType"
        ),
        ExpressionAttributeValues={
            ":pk": f"CALENDAR#{institution_id}",
            ":entityType": "ACADEMIC_CALENDAR_EVENT"
        }
    )

    items = response.get("Items", [])

    # Date filtering
    filtered_events = []

    for event in items:

        event_start = event.get("startDate")
        event_end = event.get("endDate")

        if start_date and event_end < start_date:
            continue

        if end_date and event_start > end_date:
            continue

        if event_type and event.get("eventType") != event_type:
            continue

        filtered_events.append(event)

    filtered_events.sort(
        key=lambda item: item.get("startDate", "")
    )

    return jsonify({
        "success": True,
        "count": len(filtered_events),
        "events": [
            event_to_response(event)
            for event in filtered_events
        ]
    }), 200


# ============================================================
# GET SINGLE EVENT
# ============================================================

@academic_calendar_bp.get("/<event_id>")
@token_required(ALLOWED_ROLES)
def get_single_event(event_id):

    institution_id = get_institution_id()

    event = get_event(
        event_id,
        institution_id
    )

    if not event:

        return jsonify({
            "success": False,
            "message": "Event not found"
        }), 404

    return jsonify({
        "success": True,
        "event": event_to_response(event)
    }), 200


# ============================================================
# UPDATE EVENT
# ============================================================

@academic_calendar_bp.put("/<event_id>")
@token_required(["superadmin", "admin"])
def update_event(event_id):

    data = request.get_json(silent=True) or {}

    error = validate_event_data(
        data,
        partial=True
    )

    if error:

        return jsonify({
            "success": False,
            "message": error
        }), 400

    institution_id = get_institution_id()

    event = get_event(
        event_id,
        institution_id
    )

    if not event:

        return jsonify({
            "success": False,
            "message": "Event not found"
        }), 404

    updated_event = event.copy()

    allowed_fields = [
        "title",
        "description",
        "eventType",
        "startDate",
        "endDate",
        "isHoliday",
        "isAllDay",
        "location"
    ]

    for field in allowed_fields:

        if field in data:
            updated_event[field] = data[field]

    validation_data = {
        "title": updated_event.get("title"),
        "eventType": updated_event.get("eventType"),
        "startDate": updated_event.get("startDate"),
        "endDate": updated_event.get("endDate")
    }

    error = validate_event_data(
        validation_data
    )

    if error:

        return jsonify({
            "success": False,
            "message": error
        }), 400

    updated_event["updatedAt"] = utc_now()

    table = get_calendar_table()

    table.put_item(
        Item=updated_event
    )

    return jsonify({
        "success": True,
        "message": "Calendar event updated successfully",
        "event": event_to_response(updated_event)
    }), 200


# ============================================================
# DELETE EVENT
# ============================================================

@academic_calendar_bp.delete("/<event_id>")
@token_required(["superadmin", "admin"])
def delete_event(event_id):

    institution_id = get_institution_id()

    event = get_event(
        event_id,
        institution_id
    )

    if not event:

        return jsonify({
            "success": False,
            "message": "Event not found"
        }), 404

    table = get_calendar_table()

    table.delete_item(
        Key={
            "PK": event["PK"],
            "SK": event["SK"]
        }
    )

    return jsonify({
        "success": True,
        "message": "Calendar event deleted successfully"
    }), 200


# ============================================================
# GET HOLIDAYS
# ============================================================

@academic_calendar_bp.get("/holidays")
@token_required(ALLOWED_ROLES)
def get_holidays():

    institution_id = get_institution_id()

    table = get_calendar_table()

    response = table.scan(
        FilterExpression=(
            "PK = :pk "
            "AND isHoliday = :holiday"
        ),
        ExpressionAttributeValues={
            ":pk": f"CALENDAR#{institution_id}",
            ":holiday": True
        }
    )

    holidays = response.get("Items", [])

    holidays.sort(
        key=lambda item: item.get("startDate", "")
    )

    return jsonify({
        "success": True,
        "count": len(holidays),
        "holidays": [
            event_to_response(event)
            for event in holidays
        ]
    }), 200