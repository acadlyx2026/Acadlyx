import uuid
from datetime import datetime, timezone

from app.config import Config
from app.services.dynamodb_service import get_table
from app.utils.auth import hash_password


def find_user_by_email(table, email):
    response = table.scan(
        FilterExpression="email = :email",
        ExpressionAttributeValues={":email": email.lower()},
    )

    items = response.get("Items", [])

    return items[0] if items else None


def create_user(table, name, email, password, role):
    existing = find_user_by_email(table, email)

    if existing:
        print(f"Already exists: {email}")
        return existing

    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    user = {
        "PK": f"USER#{user_id}",
        "SK": "PROFILE",
        "entityType": "USER",
        "userId": user_id,
        "name": name,
        "email": email.lower(),
        "passwordHash": hash_password(password),
        "role": role,
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
    }

    table.put_item(Item=user)

    print(f"Created: {email}")

    return user


def create_teacher(table, user):
    existing = table.scan(
        FilterExpression="entityType = :entityType AND userId = :userId",
        ExpressionAttributeValues={
            ":entityType": "TEACHER",
            ":userId": user["userId"],
        },
    )

    if existing.get("Items"):
        print("Teacher profile already exists.")
        return

    teacher_id = "TCH001"
    now = datetime.now(timezone.utc).isoformat()

    teacher = {
        "PK": f"TEACHER#{teacher_id}",
        "SK": "PROFILE",
        "entityType": "TEACHER",
        "teacherId": teacher_id,
        "userId": user["userId"],
        "employeeId": "EMP001",
        "name": user["name"],
        "email": user["email"],
        "phone": "",
        "departmentId": "",
        "designation": "Teacher",
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
    }

    table.put_item(Item=teacher)

    print("Created teacher profile: TCH001")


def create_student(table, user):
    existing = table.scan(
        FilterExpression="entityType = :entityType AND userId = :userId",
        ExpressionAttributeValues={
            ":entityType": "STUDENT",
            ":userId": user["userId"],
        },
    )

    if existing.get("Items"):
        print("Student profile already exists.")
        return

    student_id = "STU001"
    now = datetime.now(timezone.utc).isoformat()

    student = {
        "PK": f"STUDENT#{student_id}",
        "SK": "PROFILE",
        "entityType": "STUDENT",
        "studentId": student_id,
        "userId": user["userId"],
        "admissionNumber": "ADM001",
        "name": user["name"],
        "email": user["email"],
        "phone": "",
        "departmentId": "",
        "courseId": "",
        "sectionId": "",
        "academicYearId": "",
        "semesterId": "",
        "status": "active",
        "createdAt": now,
        "updatedAt": now,
    }

    table.put_item(Item=student)

    print("Created student profile: STU001")


def main():
    table = get_table(Config.PORTAL_TABLE)

    print("\n========================================")
    print(" Acadlyx")
    print(" TEST USER SETUP")
    print("========================================\n")

    # -------------------------------------------------
    # SUPER ADMIN
    # -------------------------------------------------

    super_admin = create_user(
        table,
        "System Administrator",
        "superadmin@smartattendance.com",
        "SuperAdmin@2026",
        "super_admin",
    )

    # -------------------------------------------------
    # ADMIN
    # -------------------------------------------------

    admin = create_user(
        table,
        "College Administrator",
        "admin@smartattendance.com",
        "Admin@2026",
        "admin",
    )

    # -------------------------------------------------
    # TEACHER
    # -------------------------------------------------

    teacher = create_user(
        table,
        "Test Teacher",
        "teacher@smartattendance.com",
        "Teacher@2026",
        "teacher",
    )

    create_teacher(table, teacher)

    # -------------------------------------------------
    # STUDENT
    # -------------------------------------------------

    student = create_user(
        table,
        "Test Student",
        "student@smartattendance.com",
        "Student@2026",
        "student",
    )

    create_student(table, student)

    # -------------------------------------------------
    # COMPLETE
    # -------------------------------------------------

    print("\n========================================")
    print(" TEST CREDENTIALS")
    print("========================================")

    print("\nSUPER ADMIN")
    print("Email    : superadmin@smartattendance.com")
    print("Password : SuperAdmin@2026")

    print("\nADMIN")
    print("Email    : admin@smartattendance.com")
    print("Password : Admin@2026")

    print("\nTEACHER")
    print("Email    : teacher@smartattendance.com")
    print("Password : Teacher@2026")

    print("\nSTUDENT")
    print("Email    : student@smartattendance.com")
    print("Password : Student@2026")

    print("\n========================================")
    print(" SETUP COMPLETED")
    print("========================================\n")


if __name__ == "__main__":
    main()
