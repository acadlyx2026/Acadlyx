from dotenv import load_dotenv

load_dotenv()

from app import create_app
from app.extensions import socketio

from app.services.dynamodb_service import diagnose_dynamodb

diagnose_dynamodb()

app = create_app()

print("\n========== ACADLYX ACTIVE ROUTE CHECK ==========")

for rule in app.url_map.iter_rules():
    if "bulk-generate" in rule.rule:
        print("Endpoint:", rule.endpoint)
        print("URL:", rule.rule)
        print("Methods:", sorted(rule.methods))

print("================================================\n")

if __name__ == "__main__":
    socketio.run(
        app,
        host="0.0.0.0",
        port=5000,
        debug=True
    )