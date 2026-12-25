import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, Request
from sqlalchemy import DateTime, String, delete, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from .models import Base, LoginSession, User, now

COOKIE = "mizan_session"
LIFETIME = timedelta(days=7)
LEVEL = {"cashier": 0, "manager": 1, "owner": 2}


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def check_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


NOBODY = hash_password(secrets.token_hex(16))  # checked for unknown emails, so timing reveals nothing


class Attempt(Base):
    """Failed sign-ins and new shops, to slow down guessing."""
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(220), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Limit:
    """At most `most` events per key in `seconds`. Kept in the database, so it holds across servers."""

    def __init__(self, name: str, most: int, seconds: int):
        self.name, self.most, self.seconds = name, most, seconds

    def check(self, db: Session, key: str) -> None:
        since = now() - timedelta(seconds=self.seconds)
        recent = select(func.count()).where(Attempt.key == f"{self.name}:{key}", Attempt.at > since)
        if db.scalar(recent) >= self.most:
            raise HTTPException(429, "too_many_attempts")

    def record(self, db: Session, key: str) -> None:
        db.execute(delete(Attempt).where(Attempt.at < now() - timedelta(days=1)))
        db.add(Attempt(key=f"{self.name}:{key}"))
        db.commit()

    def clear(self, db: Session, key: str) -> None:
        db.execute(delete(Attempt).where(Attempt.key == f"{self.name}:{key}"))


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def open_session(db: Session, user: User) -> str:
    db.execute(delete(LoginSession).where(LoginSession.expires < now()))
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=_digest(token), user_id=user.id, expires=now() + LIFETIME))
    return token


def close_session(db: Session, token: str) -> None:
    db.execute(delete(LoginSession).where(LoginSession.token_hash == _digest(token)))


def get_db(request: Request):
    with request.app.state.sessions() as db:
        yield db


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    session = db.get(LoginSession, _digest(request.cookies.get(COOKIE, "")))
    if session:
        expires = session.expires if session.expires.tzinfo else session.expires.replace(tzinfo=UTC)
        if expires > now() and session.user.active:
            return session.user
    raise HTTPException(401, "not_signed_in")


def require(role: str):
    def check(user: User = Depends(current_user)) -> User:
        if LEVEL[user.role] < LEVEL[role]:
            raise HTTPException(403, "forbidden")
        return user
    return check
