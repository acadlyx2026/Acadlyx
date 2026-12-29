import boto3
from app.config import Config


def get_dynamodb_resource():
    kwargs = {
        "region_name": Config.AWS_REGION
    }

    if Config.AWS_ACCESS_KEY_ID and Config.AWS_SECRET_ACCESS_KEY:
        kwargs["aws_access_key_id"] = Config.AWS_ACCESS_KEY_ID
        kwargs["aws_secret_access_key"] = Config.AWS_SECRET_ACCESS_KEY

    if Config.DYNAMODB_ENDPOINT_URL:
        kwargs["endpoint_url"] = Config.DYNAMODB_ENDPOINT_URL

    return boto3.resource("dynamodb", **kwargs)


dynamodb = get_dynamodb_resource()


def get_table(table_name):
    return dynamodb.Table(table_name)


def list_tables():
    response = dynamodb.meta.client.list_tables(
        Limit=100
    )

    return response.get("TableNames", [])

def diagnose_dynamodb():
    client = dynamodb.meta.client

    print("\n========== ACADLYX DYNAMODB DIAGNOSTICS ==========")
    print("Configured region:", Config.AWS_REGION)
    print("Configured endpoint:", Config.DYNAMODB_ENDPOINT_URL)
    print("Configured reset table:", Config.PASSWORD_RESET_TABLE)

    try:
        identity = boto3.client(
            "sts",
            region_name=Config.AWS_REGION,
            aws_access_key_id=Config.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=Config.AWS_SECRET_ACCESS_KEY
        ).get_caller_identity()

        print("AWS Account:", identity["Account"])
        print("IAM ARN:", identity["Arn"])

    except Exception as e:
        print("STS identity check:", str(e))

    try:
        tables = client.list_tables()["TableNames"]
        print("Available tables:", tables)

    except Exception as e:
        print("List tables error:", str(e))

    try:
        response = client.describe_table(
            TableName=Config.PASSWORD_RESET_TABLE
        )

        print("Reset table status:", response["Table"]["TableStatus"])

    except Exception as e:
        print("Reset table error:", str(e))

    print("==================================================\n")