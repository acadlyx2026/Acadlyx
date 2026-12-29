from pprint import pprint
from app.services.auth_service import get_user_by_email

email = "rajananikhil9@gmail.com"

user = get_user_by_email(email)

if user:
    print("\nUSER RECORD:")
    safe_user = {
        key: value
        for key, value in user.items()
        if key not in ("passwordHash", "password")
    }
    pprint(safe_user)

    print("\nROLE EXISTS:", "role" in user)
    print("USER ID:", user.get("userId"))
else:
    print("USER NOT FOUND")