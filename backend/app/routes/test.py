from flask import Blueprint

from app.services.dynamodb_service import list_tables


test_bp = Blueprint(
    "test",
    __name__
)


@test_bp.get("/test/dynamodb")
def test_dynamodb():
    try:
        tables = list_tables()

        return {
            "success": True,
            "tables": tables
        }

    except Exception as error:
        return {
            "success": False,
            "message": str(error)
        }, 500