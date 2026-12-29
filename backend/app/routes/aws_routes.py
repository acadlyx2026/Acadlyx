from flask import Blueprint, jsonify

from app.aws.dynamodb import check_dynamodb_connection

aws_bp = Blueprint(
    "aws",
    __name__,
    url_prefix="/api/aws"
)


@aws_bp.route("/health", methods=["GET"])
def aws_health():

    result = check_dynamodb_connection()

    if result["connected"]:

        return jsonify({
            "status": "success",
            "message": "DynamoDB connection successful",
            "tables": result["tables"]
        }), 200

    return jsonify({
        "status": "error",
        "message": "DynamoDB connection failed",
        "error": result.get("error")
    }), 500