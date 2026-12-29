import boto3
import os

from dotenv import load_dotenv

load_dotenv()

AWS_REGION = os.getenv("AWS_REGION", "ap-south-2")

dynamodb = boto3.resource(
    "dynamodb",
    region_name=AWS_REGION
)

dynamodb_client = boto3.client(
    "dynamodb",
    region_name=AWS_REGION
)


def get_table(table_name):
    """
    Return a DynamoDB table resource.
    """
    return dynamodb.Table(table_name)


def check_dynamodb_connection():
    """
    Check whether AWS DynamoDB is accessible.
    """
    try:
        response = dynamodb_client.list_tables()

        return {
            "connected": True,
            "tables": response.get("TableNames", [])
        }

    except Exception as e:

        return {
            "connected": False,
            "error": str(e)
        }