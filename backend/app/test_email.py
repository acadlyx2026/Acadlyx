from flask import Flask
from flask_mail import Message
from app.extensions import mail
from app.config import Config

app = Flask(__name__)
app.config.from_object(Config)

mail.init_app(app)


@app.route("/")
def test_email():
    try:
        msg = Message(
            subject="Acadlyx SMTP Test",
            recipients=["rajananikhil19@gmail.com"],
            body="This is a test email from Acadlyx.",
        )

        mail.send(msg)

        return "Email sent successfully!"

    except Exception as e:
        return f"Email failed: {str(e)}"


if __name__ == "__main__":
    app.run(debug=True)
