"""Sign-up, sign-in, shop settings, team and audit log."""
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .. import config
from ..models import AuditLog, LoginSession, Shop, User
from ..schemas import LoginIn, RegisterIn, ShopIn, UserEdit, UserIn
from ..security import (
    COOKIE,
    LIFETIME,
    NOBODY,
    check_password,
    close_session,
    current_user,
    get_db,
    hash_password,
    open_session,
    require,
)
from ..services import audit, fail, iso, owned

router = APIRouter(prefix="/api", tags=["account"])
SHOWCASE = 1  # the demo shop everyone shares: the first one in its database


def shop_out(s: Shop) -> dict:
    return {"name": s.name, "address": s.address, "phone": s.phone, "tax_id": s.tax_id}


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "active": u.active}


def me_out(u: User) -> dict:
    # trial: a visitor's own shop on the public demo, which disappears when the server restarts
    return {**user_out(u), "shop": shop_out(u.shop), "trial": config.DEMO and u.shop_id != SHOWCASE}


def not_in_demo(user: User = Depends(current_user)) -> None:
    if config.DEMO and user.shop_id == SHOWCASE:
        fail("demo_readonly", 403)


@router.get("/config")
def public_config():
    return {"demo": config.DEMO, "signup": config.ALLOW_SIGNUP}


def sign_in(db: Session, user: User, response: Response) -> dict:
    token = open_session(db, user)
    db.commit()
    response.set_cookie(COOKIE, token, max_age=int(LIFETIME.total_seconds()), httponly=True,
                        samesite="strict", secure=config.COOKIE_SECURE)
    return me_out(user)


@router.post("/register", status_code=201)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if not config.ALLOW_SIGNUP:
        fail("signup_closed", 403)
    request.app.state.signups.check("all")
    request.app.state.signups.record("all")
    phone = "" if "@" in data.email else data.email
    user = User(shop=Shop(name=data.shop_name, phone=phone), name=data.name or data.shop_name,
                email=data.email, role="owner", password=hash_password(data.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "email_taken") from None
    return sign_in(db, user, response)


@router.post("/login")
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limiter = request.app.state.limiter
    if not config.DEMO:  # demo passwords are public: a lockout would only block other visitors
        limiter.check(data.email)
    user = db.scalar(select(User).where(User.email == data.email))
    correct = check_password(data.password, user.password if user else NOBODY)
    if not (user and correct and user.active):
        limiter.record(data.email)
        fail("wrong_login", 401)
    limiter.failures.pop(data.email, None)
    return sign_in(db, user, response)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    close_session(db, request.cookies.get(COOKIE, ""))
    db.commit()
    response.delete_cookie(COOKIE)


@router.get("/me")
def me(user: User = Depends(current_user)):
    return me_out(user)


@router.put("/shop", dependencies=[Depends(not_in_demo)])
def edit_shop(data: ShopIn, user: User = Depends(require("owner")), db: Session = Depends(get_db)):
    for key, value in data.model_dump().items():
        setattr(user.shop, key, value)
    audit(db, user, "shop_edited", data.name)
    db.commit()
    return shop_out(user.shop)


@router.get("/team")
def team(user: User = Depends(require("owner")), db: Session = Depends(get_db)):
    return [user_out(u) for u in db.scalars(select(User).where(User.shop_id == user.shop_id).order_by(User.id))]


@router.post("/team", status_code=201, dependencies=[Depends(not_in_demo)])
def add_member(data: UserIn, user: User = Depends(require("owner")), db: Session = Depends(get_db)):
    member = User(shop_id=user.shop_id, name=data.name, email=data.email, role=data.role,
                  password=hash_password(data.password))
    db.add(member)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "email_taken") from None
    audit(db, user, "member_added", f"{member.name} ({member.role})")
    db.commit()
    return user_out(member)


@router.put("/team/{member_id}", dependencies=[Depends(not_in_demo)])
def edit_member(member_id: int, data: UserEdit, user: User = Depends(require("owner")),
                db: Session = Depends(get_db)):
    if member_id == user.id:
        fail("cannot_edit_self")  # also guarantees a shop always keeps an owner
    member = owned(db, User, user.shop_id, member_id)
    member.role, member.active = data.role, data.active
    if not member.active:
        db.execute(delete(LoginSession).where(LoginSession.user_id == member.id))
    audit(db, user, "member_edited", f"{member.name}: {member.role}, {'on' if member.active else 'off'}")
    db.commit()
    return user_out(member)


@router.get("/audit")
def audit_log(user: User = Depends(require("owner")), db: Session = Depends(get_db)):
    rows = db.scalars(select(AuditLog).where(AuditLog.shop_id == user.shop_id)
                      .options(joinedload(AuditLog.user)).order_by(AuditLog.id.desc()).limit(200))
    return [{"id": r.id, "user": r.user.name, "action": r.action, "detail": r.detail, "created": iso(r.created)}
            for r in rows]
