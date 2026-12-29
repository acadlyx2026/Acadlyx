import os
import smtplib
from dotenv import load_dotenv

load_dotenv()

SMTP_SERVER = os.getenv("MAIL_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("MAIL_PORT", "587"))

EMAIL = os.getenv("MAIL_USERNAME")
PASSWORD = os.getenv("MAIL_PASSWORD")

print("SMTP SERVER:", SMTP_SERVER)
print("SMTP PORT:", SMTP_PORT)
print("EMAIL CONFIGURED:", bool(EMAIL))
print("PASSWORD CONFIGURED:", bool(PASSWORD))

try:
    print("\nConnecting to Gmail SMTP...")

    server = smtplib.SMTP(
        SMTP_SERVER,
        SMTP_PORT,
        timeout=30
    )

    server.set_debuglevel(1)

    print("\nSending EHLO...")
    server.ehlo()

    print("\nStarting TLS...")
    server.starttls()

    print("\nSending EHLO after TLS...")
    server.ehlo()

    print("\nAuthenticating with Gmail...")
    server.login(EMAIL, PASSWORD)

    print("\nSUCCESS: Gmail SMTP authentication successful!")

    server.quit()

except Exception as error:
    print("\nSMTP TEST FAILED:")
    print(type(error).__name__)
    print(str(error))