"""Email briefing, summary, weekly report, preview, and delivery history endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models import EmailLog, User
from app.schemas.domain import EmailLogOut
from app.services import email_service

router = APIRouter(prefix="/emails", tags=["Emails"])


@router.post("/send-daily-briefing", response_model=EmailLogOut)
def send_daily_briefing(
    force: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return email_service.send_daily_briefing_for_user(db, current_user, force=force)


@router.post("/send-evening-summary", response_model=EmailLogOut)
def send_evening_summary(
    force: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return email_service.send_evening_summary_for_user(db, current_user, force=force)


@router.post("/send-weekly-report", response_model=EmailLogOut)
def send_weekly_report(
    force: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return email_service.send_weekly_report_for_user(db, current_user, force=force)


@router.post("/send-test", response_model=EmailLogOut)
def send_test_email(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return email_service.send_daily_briefing_for_user(db, current_user, force=True)


@router.get("/history", response_model=list[EmailLogOut])
def email_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(EmailLog)
            .where(EmailLog.user_id == current_user.id)
            .order_by(EmailLog.created_at.desc())
            .limit(50)
        ).all()
    )


@router.get("/preview")
def preview_email(
    email_type: str = Query(default="daily_briefing"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if email_type == "evening_summary":
        subject, html_body = email_service.render_evening_summary(db, current_user)
        return {"email_type": email_type, "subject": subject, "html_body": html_body, "text_body": ""}
    if email_type == "weekly_report":
        subject, html_body = email_service.render_weekly_report(db, current_user)
        return {"email_type": email_type, "subject": subject, "html_body": html_body, "text_body": ""}
    subject, html_body, text_body = email_service.render_daily_briefing(db, current_user)
    return {
        "email_type": "daily_briefing",
        "subject": subject,
        "html_body": html_body,
        "text_body": text_body,
    }


@router.post("/{email_id}/retry", response_model=EmailLogOut)
def retry_failed_email(
    email_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = db.scalar(
        select(EmailLog).where(EmailLog.id == email_id, EmailLog.user_id == current_user.id)
    )
    if not log:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Email log not found")
    return email_service.send_authorized_email(
        db=db,
        user=current_user,
        email_type=log.email_type,
        subject=log.subject,
        html_body=log.html_body or "<p>Retry</p>",
        force=True,
    )
