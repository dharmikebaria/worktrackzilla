from django.core.mail import send_mail
from django.conf import settings
from django.urls import reverse
from django.utils import timezone
import uuid

def send_login_link_email(user):
    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:3000")
    login_url = f"{frontend_url}/login"
    subject = "Your account is ready"
    message = f"""
    Hi {user.first_name or user.email},
    
    Your account has been created. You can sign in using your email and the password you provided.
    
    Login here:
    {login_url}
    
    Best regards,
    The Team
    """
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .button {{ display: inline-block; padding: 10px 20px; background-color: #3366CC; color: #ffffff; text-decoration: none; border-radius: 5px; }}
            .footer {{ margin-top: 20px; font-size: 0.8em; color: #777; }}
        </style>
    </head>
    <body>
        <div class="container">
            <h2>Account Created</h2>
            <p>Hi {user.first_name or user.email},</p>
            <p>Your account has been created. You can sign in using your email and the password you provided.</p>
            <p><a href="{login_url}" class="button">Go to Login</a></p>
            <p>Or copy and paste this link into your browser:</p>
            <p>{login_url}</p>
            <div class="footer">
                <p>Best regards,<br>The Team</p>
            </div>
        </div>
    </body>
    </html>
    """
    send_mail(
        subject,
        message,
        settings.DEFAULT_FROM_EMAIL,
        [user.email],
        fail_silently=False,
        html_message=html_message
    )

def send_invitation_email(user, request=None):
    """
    Generates an invitation token and sends an email to the user.
    """
    token = uuid.uuid4().hex
    user.invitation_token = token
    user.invitation_expiry = timezone.now() + timezone.timedelta(days=7)
    user.invitation_sent = True
    user.save(update_fields=["invitation_token", "invitation_expiry", "invitation_sent"])

    # Construct invitation URL
    frontend_url = settings.FRONTEND_URL
    invite_url = f"{frontend_url}/accept-invite?token={token}"

    subject = "Welcome to Work Manager - Complete your setup"
    message = f"""
    Hi {user.first_name},

    You have been invited to join Work Manager.
    Please click the link below to set your password and activate your account:

    {invite_url}

    This link will expire in 7 days.

    Best regards,
    The Team
    """

    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .button {{ display: inline-block; padding: 10px 20px; background-color: #007bff; color: #ffffff; text-decoration: none; border-radius: 5px; }}
            .footer {{ margin-top: 20px; font-size: 0.8em; color: #777; }}
        </style>
    </head>
    <body>
        <div class="container">
            <h2>Welcome to Work Manager!</h2>
            <p>Hi {user.first_name},</p>
            <p>You have been invited to join Work Manager. We're excited to have you on board!</p>
            <p>Please click the button below to set your password and activate your account:</p>
            <p><a href="{invite_url}" class="button">Accept Invitation</a></p>
            <p>Or copy and paste this link into your browser:</p>
            <p>{invite_url}</p>
            <p>This link will expire in 7 days.</p>
            <div class="footer">
                <p>Best regards,<br>The Work Manager Team</p>
            </div>
        </div>
    </body>
    </html>
    """
    
    send_mail(
        subject,
        message,
        settings.DEFAULT_FROM_EMAIL,
        [user.email],
        fail_silently=False,
        html_message=html_message
    )
