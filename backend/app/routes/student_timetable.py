import traceback

from flask import Blueprint, request

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import token_required


student_timetable_bp = Blueprint(
    "student_timetable",
    __name__,
    url_prefix="/student"
)


# =========================================================
# COMMON HELPERS
# =========================================================

def get_portal_table():
    return get_table(Config.PORTAL_TABLE)


def scan_all(
    table,
    filter_expression=None,
    expression_values=None,
    expression_names=None
):

    params = {}

    if filter_expression is not None:
        params["FilterExpression"] = filter_expression

    if expression_values:
        params["ExpressionAttributeValues"] = expression_values

    if expression_names:
        params["ExpressionAttributeNames"] = expression_names

    items = []

    while True:

        response = table.scan(**params)

        items.extend(response.get("Items", []))

        last_key = response.get("LastEvaluatedKey")

        if not last_key:
            break

        params["ExclusiveStartKey"] = last_key

    return items


def get_entity(table, entity_type, entity_id):

    if not entity_id:
        return {}

    response = table.get_item(
        Key={
            "PK": f"{entity_type}#{entity_id}",
            "SK": "PROFILE"
        }
    )

    return response.get("Item", {})


def get_student_by_user_id(table, user_id):

    students = scan_all(
        table,

        filter_expression=(
            "#entity = :entity "
            "AND userId = :userId"
        ),

        expression_names={
            "#entity": "entityType"
        },

        expression_values={
            ":entity": "STUDENT",
            ":userId": user_id
        }
    )

    return students[0] if students else None


def get_display_name(item, *fields):

    for field in fields:

        value = item.get(field)

        if value:
            return value

    return ""


# =========================================================
# GET STUDENT TIMETABLE
# =========================================================

@student_timetable_bp.get("/timetable")
@token_required(["student"])
def get_student_timetable():

    try:

        # -------------------------------------------------
        # 1. GET AUTHENTICATED USER
        # -------------------------------------------------

        user_id = request.user.get("user_id")

        if not user_id:

            return {
                "success": False,
                "message": "Authentication information missing"
            }, 401

        table = get_portal_table()

        # -------------------------------------------------
        # 2. GET STUDENT PROFILE
        # -------------------------------------------------

        student = get_student_by_user_id(
            table,
            user_id
        )

        if not student:

            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        if student.get("status") == "inactive":

            return {
                "success": False,
                "message": "Student account is inactive"
            }, 403

        student_id = student.get("studentId")

        department_id = student.get("departmentId")

        section_id = student.get("sectionId")

        academic_year_id = student.get("academicYearId")

        semester_id = student.get("semesterId")

        # -------------------------------------------------
        # 3. VALIDATE ACADEMIC DETAILS
        # -------------------------------------------------

        if not all([
            department_id,
            section_id,
            academic_year_id,
            semester_id
        ]):

            return {
                "success": True,
                "count": 0,
                "student": {
                    "studentId": student_id,
                    "name": student.get("name", ""),
                    "departmentId": department_id,
                    "sectionId": section_id,
                    "academicYearId": academic_year_id,
                    "semesterId": semester_id
                },
                "data": [],
                "message": "Student academic details are incomplete"
            }, 200

        # -------------------------------------------------
        # 4. FETCH TIMETABLE RECORDS
        # -------------------------------------------------

        timetable_items = scan_all(
            table,

            filter_expression="#entity = :entity",

            expression_names={
                "#entity": "entityType"
            },

            expression_values={
                ":entity": "TIMETABLE"
            }
        )

        # -------------------------------------------------
        # 5. MATCH STUDENT ACADEMIC DETAILS
        # -------------------------------------------------

        matching_items = []

        course_cache = {}

        for item in timetable_items:

            # Only active and published timetable records.

            if item.get("status") != "active":
                continue

            if item.get("publicationStatus") != "published":
                continue

            # Match section.

            if str(item.get("sectionId")) != str(section_id):
                continue

            # Match academic year.

            if (
                str(item.get("academicYearId"))
                != str(academic_year_id)
            ):
                continue

            # Match semester.

            if str(item.get("semesterId")) != str(semester_id):
                continue

            # Get course information.

            course_id = item.get("courseId")

            if course_id not in course_cache:

                course_cache[course_id] = get_entity(
                    table,
                    "COURSE",
                    course_id
                )

            course = course_cache.get(course_id, {})

            # New records contain departmentId.
            # Older records can resolve it through COURSE.

            timetable_department = (
                item.get("departmentId")
                or course.get("departmentId")
            )

            if (
                str(timetable_department)
                != str(department_id)
            ):
                continue

            matching_items.append(item)

        # -------------------------------------------------
        # 6. PREPARE MASTER DATA CACHE
        # -------------------------------------------------

        subject_cache = {}

        teacher_cache = {}

        classroom_cache = {}

        section_cache = {}

        semester_cache = {}

        academic_year_cache = {}

        # -------------------------------------------------
        # 7. BUILD STUDENT TIMETABLE RESPONSE
        # -------------------------------------------------

        result = []

        for item in matching_items:

            subject_id = item.get("subjectId")

            teacher_id = item.get("teacherId")

            classroom_id = item.get("classroomId")

            course_id = item.get("courseId")

            section_id_value = item.get("sectionId")

            semester_id_value = item.get("semesterId")

            academic_year_id_value = item.get("academicYearId")

            # SUBJECT

            if subject_id not in subject_cache:

                subject_cache[subject_id] = get_entity(
                    table,
                    "SUBJECT",
                    subject_id
                )

            subject = subject_cache.get(subject_id, {})

            # TEACHER

            if teacher_id not in teacher_cache:

                teacher_cache[teacher_id] = get_entity(
                    table,
                    "TEACHER",
                    teacher_id
                )

            teacher = teacher_cache.get(teacher_id, {})

            # CLASSROOM

            if classroom_id not in classroom_cache:

                classroom_cache[classroom_id] = get_entity(
                    table,
                    "CLASSROOM",
                    classroom_id
                )

            classroom = classroom_cache.get(classroom_id, {})

            # SECTION

            if section_id_value not in section_cache:

                section_cache[section_id_value] = get_entity(
                    table,
                    "SECTION",
                    section_id_value
                )

            section = section_cache.get(section_id_value, {})

            # SEMESTER

            if semester_id_value not in semester_cache:

                semester_cache[semester_id_value] = get_entity(
                    table,
                    "SEMESTER",
                    semester_id_value
                )

            semester = semester_cache.get(semester_id_value, {})

            # ACADEMIC YEAR

            if academic_year_id_value not in academic_year_cache:

                academic_year_cache[academic_year_id_value] = get_entity(
                    table,
                    "ACADEMIC_YEAR",
                    academic_year_id_value
                )

            academic_year = academic_year_cache.get(
                academic_year_id_value,
                {}
            )

            # COURSE

            course = course_cache.get(course_id, {})

            # BUILD RESPONSE

            result.append({

                "id": item.get("timetableId"),

                "timetableId": item.get("timetableId"),

                "timetableVersionId": item.get(
                    "timetableVersionId"
                ),

                "day": str(
                    item.get("day", "")
                ).capitalize(),

                "period": item.get("period"),

                "startTime": item.get("startTime"),

                "endTime": item.get("endTime"),

                "durationMinutes": item.get(
                    "durationMinutes"
                ),

                # SUBJECT

                "subjectId": subject_id,

                "subjectName": get_display_name(
                    subject,
                    "name",
                    "subjectName"
                ) or "Unnamed Subject",

                "subjectCode": get_display_name(
                    subject,
                    "code",
                    "subjectCode"
                ),

                # TEACHER

                "teacherId": teacher_id,

                "teacherName": get_display_name(
                    teacher,
                    "name",
                    "fullName",
                    "teacherName"
                ) or "Not assigned",

                # CLASSROOM

                "classroomId": classroom_id,

                "classroomName": get_display_name(
                    classroom,
                    "name",
                    "classroomName",
                    "roomNumber"
                ) or "Not assigned",

                # COURSE

                "courseId": course_id,

                "courseName": get_display_name(
                    course,
                    "name",
                    "courseName"
                ),

                # SECTION

                "sectionId": section_id_value,

                "sectionName": get_display_name(
                    section,
                    "name",
                    "sectionName"
                ),

                # ACADEMIC YEAR

                "academicYearId": academic_year_id_value,

                "academicYearName": get_display_name(
                    academic_year,
                    "name",
                    "academicYear",
                    "yearName"
                ),

                # SEMESTER

                "semesterId": semester_id_value,

                "semesterName": get_display_name(
                    semester,
                    "name",
                    "semesterName"
                ),

                # SESSION TYPE

                "sessionType": item.get(
                    "sessionType",
                    "theory"
                ),

                "status": item.get("status")

            })

        # -------------------------------------------------
        # 8. SORT DAYS AND PERIODS
        # -------------------------------------------------

        day_order = {
            "Monday": 1,
            "Tuesday": 2,
            "Wednesday": 3,
            "Thursday": 4,
            "Friday": 5,
            "Saturday": 6,
            "Sunday": 7
        }

        result.sort(
            key=lambda item: (
                day_order.get(item.get("day"), 8),
                item.get("startTime", ""),
                int(item.get("period") or 0)
            )
        )

        # -------------------------------------------------
        # 9. RETURN RESPONSE
        # -------------------------------------------------

        return {

            "success": True,

            "count": len(result),

            "student": {

                "studentId": student_id,

                "name": student.get("name", ""),

                "admissionNumber": student.get(
                    "admissionNumber",
                    ""
                ),

                "rollNumber": student.get(
                    "rollNumber",
                    ""
                ),

                "departmentId": department_id,

                "sectionId": section_id,

                "academicYearId": academic_year_id,

                "semesterId": semester_id

            },

            "data": result

        }, 200

    except Exception:

        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to fetch student timetable"
        }, 500
        
# =========================================================
# GET STUDENT DIGITAL ID CARD
# =========================================================

@student_timetable_bp.get("/digital-id")
@token_required(["student"])
def get_student_digital_id():

    try:
        # 1. Authenticated user
        user_id = request.user.get("user_id")

        if not user_id:
            return {
                "success": False,
                "message": "Authentication information missing"
            }, 401

        # 2. Existing DynamoDB table
        table = get_portal_table()

        # 3. Find logged-in student
        student = get_student_by_user_id(
            table,
            user_id
        )

        if not student:
            return {
                "success": False,
                "message": "Student profile not found"
            }, 404

        if student.get("status") == "inactive":
            return {
                "success": False,
                "message": "Student account is inactive"
            }, 403

        # 4. Academic IDs
        course_id = student.get("courseId")
        department_id = student.get("departmentId")
        semester_id = student.get("semesterId")
        section_id = student.get("sectionId")
        academic_year_id = student.get("academicYearId")

        # 5. Fetch existing academic entities
        course = get_entity(table, "COURSE", course_id)
        department = get_entity(table, "DEPARTMENT", department_id)
        semester = get_entity(table, "SEMESTER", semester_id)
        section = get_entity(table, "SECTION", section_id)
        academic_year = get_entity(
            table,
            "ACADEMIC_YEAR",
            academic_year_id
        )

        # 6. Build response from actual student record
        student_data = {
            "studentId": student.get("studentId", ""),
            "name": get_display_name(
                student, "name", "fullName", "studentName"
            ),
            "admissionNumber": student.get("admissionNumber", ""),
            "rollNumber": student.get("rollNumber", ""),
            "dateOfBirth": student.get("dateOfBirth", ""),
            "gender": student.get("gender", ""),
            "bloodGroup": student.get("bloodGroup", ""),
            "phone": get_display_name(
                student, "phone", "phoneNumber", "mobile"
            ),
            "profilePhoto": get_display_name(
                student,
                "profilePhoto",
                "photoUrl",
                "photo",
                "profileImage"
            ),
            "courseName": get_display_name(
                course, "name", "courseName"
            ),
            "departmentName": get_display_name(
                department, "name", "departmentName"
            ),
            "semesterName": get_display_name(
                semester, "name", "semesterName"
            ),
            "sectionName": get_display_name(
                section, "name", "sectionName"
            ),
            "academicYearName": get_display_name(
                academic_year,
                "name",
                "academicYear",
                "yearName"
            )
        }

        return {
            "success": True,
            "message": "Digital ID fetched successfully",
            "data": student_data
        }, 200

    except Exception:
        traceback.print_exc()

        return {
            "success": False,
            "message": "Unable to fetch student digital ID"
        }, 500