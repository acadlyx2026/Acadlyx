import os
import smtplib
from pathlib import Path
from dotenv import load_dotenv
from email.message import EmailMessage

# Explicitly locate the .env file in the backend directory
BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"

load_dotenv(dotenv_path=ENV_FILE, override=True)

EMAIL = os.getenv("MAIL_USERNAME")
PASSWORD = os.getenv("MAIL_PASSWORD")

print("Environment file:", ENV_FILE)
print("Environment file exists:", ENV_FILE.exists())
print("Email configured:", bool(EMAIL))
print("App password configured:", bool(PASSWORD))

if not EMAIL or not PASSWORD:
    print("ERROR: Gmail credentials were not loaded from .env")
    exit()

try:
    msg = EmailMessage()
    msg["Subject"] = "Acadlyx Email Test"
    msg["From"] = EMAIL
    msg["To"] = EMAIL
    msg.set_content("Gmail SMTP is working successfully for Acadlyx.")

    print("Connecting to Gmail SMTP...")

    with smtplib.SMTP("smtp.gmail.com", 587, timeout=30) as server:
        server.set_debuglevel(1)
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(EMAIL, PASSWORD)
        server.send_message(msg)

    print("\nSUCCESS: Test email sent successfully!")

except Exception as e:
    print("\nEMAIL ERROR:", repr(e))
