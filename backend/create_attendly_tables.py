import boto3
import os
from dotenv import load_dotenv
from botocore.exceptions import ClientError

load_dotenv()

AWS_REGION = os.getenv("AWS_REGION", "ap-south-2")

dynamodb = boto3.client("dynamodb", region_name=AWS_REGION)


# =====================================================
# Acadlyx TABLE CONFIGURATION
# =====================================================

TABLES = {
    # ================================================
    # LEAVE MANAGEMENT
    # ================================================
    "AcadlyxLeaveApplications": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # ACADEMIC CALENDAR
    # ================================================
    "AcadlyxAcademicCalendar": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # FEEDBACK & SUPPORT
    # ================================================
    "AcadlyxFeedback": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # ASSIGNMENTS
    # ================================================
    "AcadlyxAssignments": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # EXAMINATIONS
    # ================================================
    "AcadlyxExaminations": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # FEES
    # ================================================
    "AcadlyxFees": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
    # ================================================
    # DIGITAL STUDENT ID
    # ================================================
    "AcadlyxStudentIDs": {"keys": [("PK", "HASH"), ("SK", "RANGE")]},
}


# =====================================================
# CREATE TABLE
# =====================================================


def create_table(table_name, configuration):

    key_schema = []
    attribute_definitions = []

    for key_name, key_type in configuration["keys"]:

        if key_type == "HASH":

            key_schema.append({"AttributeName": key_name, "KeyType": "HASH"})

        elif key_type == "RANGE":

            key_schema.append({"AttributeName": key_name, "KeyType": "RANGE"})

        attribute_definitions.append({"AttributeName": key_name, "AttributeType": "S"})

    try:

        existing_tables = dynamodb.list_tables().get("TableNames", [])

        if table_name in existing_tables:

            print(f"[EXISTS] {table_name}")
            return

        print(f"[CREATING] {table_name}")

        dynamodb.create_table(
            TableName=table_name,
            KeySchema=key_schema,
            AttributeDefinitions=attribute_definitions,
            BillingMode="PAY_PER_REQUEST",
        )

        print(f"[SUCCESS] Creation request submitted: {table_name}")

    except ClientError as error:

        print(f"[ERROR] {table_name}")

        print(error.response["Error"]["Message"])


# =====================================================
# MAIN SETUP
# =====================================================


def main():

    print("=" * 60)
    print("Acadlyx AWS DYNAMODB DATABASE SETUP")
    print("=" * 60)

    print(f"AWS Region: {AWS_REGION}")

    print()

    for table_name, configuration in TABLES.items():

        create_table(table_name, configuration)

    print()
    print("=" * 60)
    print("DATABASE SETUP COMPLETED")
    print("=" * 60)


if __name__ == "__main__":

    main()
