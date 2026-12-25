import re

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import config, recovery, visits
from app.models import Sale, Shop, User, now

from .conftest import HEADERS, member, new_shop, product


@pytest.fixture
def letters(monkeypatch):
    sent = []
    monkeypatch.setattr(config, "CAN_MAIL", True)
    monkeypatch.setattr(recovery, "send_mail", lambda to, subject, text: sent.append((to, subject, text)))
    return sent


def phone_shop(app, recovery_email="me@test.dz"):
    client = TestClient(app, headers=HEADERS)
    data = {"shop_name": "Shop", "email": "0555 12 34 56", "password": "password1", "recovery": recovery_email}
    assert client.post("/api/register", json=data).status_code == 201
    return client


def test_recover_with_phone_or_email(app, letters):
    old = phone_shop(app)
    guest = TestClient(app, headers=HEADERS)
    for typed in ("+213 555 12 34 56", "me@test.dz"):
        assert guest.post("/api/forgot", json={"email": typed}).status_code == 202
        to, subject, _ = letters[-1]
        code = re.match(r"\d{6}", subject)[0]
        assert to == "me@test.dz"
        wrong = f"{(int(code) + 1) % 10**6:06}"
        data = {"email": typed, "password": "newpass12"}
        assert guest.post("/api/reset", json={**data, "code": wrong}).status_code == 400
        assert guest.post("/api/reset", json={**data, "code": code}).json()["email"] == "0555123456"
        assert guest.post("/api/reset", json={**data, "code": code}).status_code == 400  # works once
    assert old.get("/api/me").status_code == 401  # signed out everywhere
    login = {"email": "0555123456", "password": "password1"}
    assert guest.post("/api/login", json=login).status_code == 401
    assert guest.post("/api/login", json={**login, "password": "newpass12"}).status_code == 200


def test_sign_in_email_is_enough(app, owner, letters):
    guest = TestClient(app, headers=HEADERS)
    assert guest.post("/api/forgot", json={"email": "owner@test.dz"}).status_code == 202
    assert letters[0][0] == "owner@test.dz"


def test_nothing_is_revealed(app, letters):
    phone_shop(app, "")
    guest = TestClient(app, headers=HEADERS)
    answers = [guest.post("/api/forgot", json={"email": e}) for e in ("nobody@test.dz", "0555123456")]
    assert {(a.status_code, a.text) for a in answers} == {(202, '{"ok":true}')}
    assert not letters


def test_code_dies(app, letters):
    phone_shop(app)
    guest = TestClient(app, headers=HEADERS)
    data = {"email": "me@test.dz", "password": "newpass12"}
    guest.post("/api/forgot", json={"email": "me@test.dz"})
    code = letters[0][1][:6]
    for _ in range(recovery.TRIES):
        assert guest.post("/api/reset", json={**data, "code": f"{(int(code) + 7) % 10**6:06}"}).status_code == 400
    assert guest.post("/api/reset", json={**data, "code": code}).status_code == 400
    guest.post("/api/forgot", json={"email": "me@test.dz"})
    with app.state.sessions() as db:
        db.scalar(select(recovery.Recovery)).expires = now() - recovery.LIFE
        db.commit()
    assert guest.post("/api/reset", json={**data, "code": letters[1][1][:6]}).status_code == 400
    assert guest.post("/api/forgot", json={"email": "me@test.dz"}).status_code == 202
    assert guest.post("/api/forgot", json={"email": "me@test.dz"}).status_code == 429


def test_recovery_email_needs_the_password(app, owner, letters):
    assert owner.get("/api/recovery").json() == {"email": "owner@test.dz"}
    new = {"email": "other@test.dz", "password": "wrong"}
    assert owner.put("/api/recovery", json=new).status_code == 403
    assert owner.put("/api/recovery", json={**new, "password": "password1"}).status_code == 200
    assert owner.get("/api/recovery").json() == {"email": "other@test.dz"}
    for bad in ("a@b.dz,c@d.dz", "a b@c.dz", "x"):
        assert owner.put("/api/recovery", json={"email": bad, "password": "password1"}).status_code == 422
    cashier = member(app, owner, "cashier")
    assert cashier.get("/api/recovery").status_code == 200


def test_off_without_a_mail_account(app, owner):
    assert owner.get("/api/config").json()["recovery"] is False
    assert owner.post("/api/forgot", json={"email": "owner@test.dz"}).status_code == 503


def test_visitors_get_their_own_shop(app, owner, monkeypatch):
    first, second = (TestClient(app, headers=HEADERS) for _ in range(2))
    assert first.post("/api/visit").status_code == 404
    monkeypatch.setattr(config, "VISITS", True)
    me = first.post("/api/visit").json()
    assert (me["role"], me["visit"], owner.get("/api/me").json()["visit"]) == ("owner", True, False)
    second.post("/api/visit").raise_for_status()
    product(first)
    with app.state.sessions() as db:
        recovery.keep_email(db, db.scalar(select(User).where(User.email == me["email"])), "me@test.dz")
        db.commit()
    counts = [c.get("/api/products?all=1").json()["total"] for c in (first, second, owner)]
    assert counts == [31, 30, 0]
    report = first.get("/api/reports?days=7")
    assert report.status_code == 200 and first.get("/api/sales").json()["total"] > 100
    product(owner)
    with app.state.sessions() as db:  # a day later, the next visitor clears the old ones
        for row in db.scalars(select(visits.Visit)):
            row.created = now() - visits.LIFE * 2
        db.commit()
    TestClient(app, headers=HEADERS).post("/api/visit").raise_for_status()
    assert first.get("/api/me").status_code == 401
    assert owner.get("/api/products").json()["total"] == 1
    with app.state.sessions() as db:
        assert db.scalar(select(func.count(Shop.id))) == 2
        assert db.scalar(select(func.count(User.id))) == 4
        assert db.scalar(select(func.count(func.distinct(Sale.shop_id)))) == 1
    assert new_shop(app, "last@test.dz").get("/api/me").json()["visit"] is False
