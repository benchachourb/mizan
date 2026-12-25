"""A forgotten password: a code goes to the person's email, and the code lets them choose a new one.

People who sign in with a phone number can keep an email here for this purpose only.
"""
import re
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import DateTime, ForeignKey, String, delete, or_, select, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from . import config
from .models import Base, LoginSession, User, now
from .schemas import ForgotIn, RecoveryIn, ResetIn
from .security import check_password, current_user, get_db, hash_password
from .services import audit, fail

router = APIRouter(prefix="/api", tags=["recovery"])
LIFE, TRIES = timedelta(minutes=15), 5
ADDRESS = re.compile(r"[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")  # one plain address, never a list


class Recovery(Base):
    __tablename__ = "recovery"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    email: Mapped[str] = mapped_column(String(200), default="", index=True)  # empty: the sign-in email is used
    code: Mapped[str] = mapped_column(String(200), default="")  # hashed
    expires: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    tries: Mapped[int] = mapped_column(default=0)


def send_mail(to: str, subject: str, text: str) -> None:
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = config.MAIL_FROM, to, subject
    message.set_content(text)
    with smtplib.SMTP_SSL(config.SMTP_HOST, config.SMTP_PORT, timeout=15,
                          context=ssl.create_default_context()) as server:
        server.login(config.SMTP_USER, config.SMTP_PASSWORD)
        server.send_message(message, to_addrs=[to])


def people(db: Session, login: str) -> list[tuple[User, Recovery | None]]:
    """Accounts that this phone number or email can recover. A family may share one email."""
    found = db.execute(select(User, Recovery).outerjoin(Recovery, Recovery.user_id == User.id)
                       .where(or_(User.email == login, Recovery.email == login), User.active).limit(3))
    return [(user, row) for user, row in found]


def keep_email(db: Session, user: User, email: str) -> None:
    row = db.get(Recovery, user.id) or Recovery(user_id=user.id)
    row.email, row.code, row.expires = email, "", None
    db.add(row)


@router.post("/forgot", status_code=202)
def forgot(data: ForgotIn, request: Request, db: Session = Depends(get_db)):
    """The answer is the same whether or not the account exists."""
    if not config.CAN_MAIL:
        fail("no_mail", 503)
    limits = request.app.state.mails, request.app.state.forgotten
    for limit, key in zip(limits, ("all", data.email), strict=True):
        limit.check(db, key)
        limit.record(db, key)
    letters = []
    for user, row in people(db, data.email):
        to = row.email if row and row.email else user.email
        if not ADDRESS.fullmatch(to):
            continue
        code = f"{secrets.randbelow(10**6):06}"
        row = row or Recovery(user_id=user.id)
        row.code, row.expires, row.tries = hash_password(code), now() + LIFE, 0
        db.add(row)
        # Nothing else that people typed goes into the letter: strangers could use it to send their own words.
        phone = "" if "@" in user.email else f" ({user.email})"
        letters.append((to, f"{code} · Mizan ميزان", (
            f"رمز تغيير كلمة السر{phone}: {code}\n"
            "صالح 15 دقيقة. إن لم تطلبه فتجاهل هذه الرسالة ولا تعط الرمز لأحد.\n\n"
            f"Code pour changer le mot de passe{phone} : {code}\n"
            "Valable 15 minutes. Si vous n'avez rien demandé, ignorez ce message.\n")))
    db.commit()
    try:
        for letter in letters:
            send_mail(*letter)
    except (OSError, smtplib.SMTPException) as error:
        print("mail:", type(error).__name__, getattr(error, "smtp_code", ""))  # never the address or the code
        raise HTTPException(503, "mail_failed") from None
    return {"ok": True}


@router.post("/reset")
def reset(data: ResetIn, request: Request, response: Response, db: Session = Depends(get_db)):
    from .routers.account import sign_in
    request.app.state.resets.check(db, data.email)
    for user, row in people(db, data.email):
        if not row or not row.code or not row.expires:
            continue
        expires = row.expires if row.expires.tzinfo else row.expires.replace(tzinfo=UTC)
        # Counted before the code is compared, so many requests at once do not get more tries.
        counted = db.execute(update(Recovery).where(Recovery.user_id == user.id, Recovery.tries < TRIES)
                             .values(tries=Recovery.tries + 1).execution_options(synchronize_session=False))
        db.commit()
        if counted.rowcount and expires > now() and check_password(data.code, row.code):
            user.password, row.code, row.expires = hash_password(data.password), "", None
            db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
            request.app.state.limiter.clear(db, user.email)
            audit(db, user, "password_reset", user.name)
            return sign_in(db, user, response)
    request.app.state.resets.record(db, data.email)
    fail("wrong_code", 400)


@router.get("/recovery")
def show(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(Recovery, user.id)
    return {"email": row.email if row and row.email else user.email if "@" in user.email else ""}


@router.put("/recovery")
def edit(data: RecoveryIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Asks for the password, so that a till left open is not enough to take the account."""
    limiter = request.app.state.limiter
    limiter.check(db, user.email)
    if not check_password(data.password, user.password):
        limiter.record(db, user.email)
        fail("wrong_password", 403)
    keep_email(db, user, data.email)
    audit(db, user, "recovery_edited", user.name)
    db.commit()
    return {"email": data.email}
