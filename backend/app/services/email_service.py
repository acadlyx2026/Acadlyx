from flask_mail import Message
from app.extensions import mail
from app.config import Config
import traceback


# ============================================================
# COMMON EMAIL SENDER
# ============================================================

def send_email(msg):

    try:
        if not Config.MAIL_USERNAME:
            raise ValueError("MAIL_USERNAME is not configured")

        if not Config.MAIL_PASSWORD:
            raise ValueError("MAIL_PASSWORD is not configured")

        if not Config.MAIL_DEFAULT_SENDER:
            raise ValueError("MAIL_DEFAULT_SENDER is not configured")

        msg.sender = Config.MAIL_DEFAULT_SENDER

        mail.send(msg)

        print(f"Email sent successfully to: {msg.recipients}")

        return True

    except Exception as error:

        print("EMAIL SENDING FAILED:")
        print(str(error))
        traceback.print_exc()

        return False


# ============================================================
# STUDENT CREDENTIAL EMAIL
# ============================================================

def send_student_credentials(
    email,
    student_name,
    temporary_password,
    admission_number=None,
    roll_number=None
):

    msg = Message(
        subject="Welcome to Acadlyx - Your Student Login Credentials",
        recipients=[email]
    )

    msg.body = f"""
Dear {student_name},

Welcome to Acadlyx!

Your student account has been successfully created.

Your login credentials:

Email: {email}
Temporary Password: {temporary_password}
Admission Number: {admission_number or 'Not assigned'}
Roll Number: {roll_number or 'Not assigned'}

Please log in and change your password after your first login.

Regards,
Acadlyx Administration
"""

    return send_email(msg)


# ============================================================
# PASSWORD RESET EMAIL
# ============================================================

def send_password_reset_email(email, reset_link):

    msg = Message(
        subject="Acadlyx - Password Reset Request",
        recipients=[email]
    )

    msg.body = f"""
Hello,

We received a request to reset your Acadlyx account password.

Use the following link to reset your password:

{reset_link}

This link expires in 15 minutes.

If you did not request this password reset, please ignore this email.

Regards,
Acadlyx Administration
"""

    msg.html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <title>Acadlyx Password Reset</title>
    </head>

    <body style="
        margin:0;
        padding:30px;
        background-color:#f4f6f9;
        font-family:Arial,Helvetica,sans-serif;
    ">

        <div style="
            max-width:520px;
            margin:auto;
            background:#ffffff;
            padding:35px;
            border-radius:14px;
        ">

            <h1 style="color:#4f46e5;">Acadlyx</h1>

            <h2 style="color:#222;">
                Password Reset Request
            </h2>

            <p style="color:#555;line-height:1.7;">
                We received a request to reset your Acadlyx account password.
            </p>

            <p style="text-align:center;margin:30px 0;">

                <a href="{reset_link}" style="
                    display:inline-block;
                    padding:15px 28px;
                    background:#4f46e5;
                    color:#ffffff;
                    text-decoration:none;
                    border-radius:8px;
                    font-weight:bold;
                ">
                    Reset My Password
                </a>

            </p>

            <p style="color:#555;line-height:1.7;">
                This password reset link expires in
                <strong>15 minutes</strong>.
            </p>

            <p style="color:#555;line-height:1.7;">
                If you did not request this password reset,
                you can safely ignore this email.
            </p>

            <hr style="
                border:none;
                border-top:1px solid #eeeeee;
                margin:25px 0;
            ">

            <p style="
                color:#888;
                font-size:12px;
                text-align:center;
            ">
                Acadlyx Attendance Management System
            </p>

        </div>

    </body>
    </html>
    """

    return send_email(msg)
