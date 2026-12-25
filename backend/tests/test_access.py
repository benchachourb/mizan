import tomllib
from pathlib import Path

from fastapi.testclient import TestClient

from .conftest import HEADERS, member, new_shop, product, sell


def test_shops_never_see_each_other(app, owner):
    pid = product(owner)
    sale = sell(owner, pid).json()["id"]
    cid = owner.post("/api/customers", json={"name": "A"}).json()["id"]
    other = new_shop(app, "other@test.dz")
    assert other.get("/api/products").json()["total"] == 0
    assert other.get("/api/sales").json()["total"] == 0
    assert other.get("/api/customers").json() == []
    for path in (f"products/{pid}/moves", f"sales/{sale}", f"customers/{cid}/ledger"):
        assert other.get(f"/api/{path}").status_code == 404
    assert sell(other, pid).status_code == 404
    assert other.post(f"/api/sales/{sale}/refund").status_code == 404
    assert other.post(f"/api/products/{pid}/adjust", json={"delta": 1, "note": "x"}).status_code == 404
    assert other.post(f"/api/customers/{cid}/pay", json={"amount": 1}).status_code == 404


def test_cashier_limits(app, owner):
    pid, cashier = product(owner), member(app, owner, "cashier")
    sale = sell(owner, pid).json()["id"]
    assert "cost" not in cashier.get("/api/products").json()["items"][0]
    for path in ("reports", "team", "audit", "purchases", "sales.csv", f"products/{pid}/moves"):
        assert cashier.get(f"/api/{path}").status_code == 403
    assert cashier.post(f"/api/sales/{sale}/refund").status_code == 403
    assert cashier.get(f"/api/sales/{sale}").status_code == 404
    assert cashier.get("/api/sales").json()["total"] == 0


def test_manager_cannot_manage_team(app, owner):
    manager = member(app, owner, "manager")
    assert manager.get("/api/reports").status_code == 200
    assert manager.get("/api/team").status_code == 403


def test_disabled_member_is_signed_out(app, owner):
    cashier = member(app, owner, "cashier")
    uid = cashier.get("/api/me").json()["id"]
    owner.put(f"/api/team/{uid}", json={"role": "cashier", "active": False}).raise_for_status()
    assert cashier.get("/api/me").status_code == 401
    me = owner.get("/api/me").json()["id"]
    assert owner.put(f"/api/team/{me}", json={"role": "cashier", "active": True}).status_code == 409


def test_sessions(app, owner):
    assert TestClient(app).get("/api/products").status_code == 401
    assert TestClient(app).post("/api/login", json={}).status_code == 403  # missing header
    owner.post("/api/logout")
    assert owner.get("/api/me").status_code == 401


def test_login_limit(app, owner):
    data = {"email": "owner@test.dz", "password": "wrong"}
    assert [owner.post("/api/login", json=data).status_code for _ in range(11)] == [401] * 10 + [429]


def test_phone_sign_up(app):
    client = TestClient(app, headers=HEADERS)
    data = {"shop_name": "بقالة الحي", "email": "0555 12-34.56", "password": "password1"}
    me = client.post("/api/register", json=data).json()
    assert (me["email"], me["name"], me["shop"]["phone"]) == ("0555123456", "بقالة الحي", "0555123456")
    assert client.post("/api/register", json={**data, "email": "+213 555 12 34 56"}).status_code == 409
    for spelling in ("0555123456", "+213555123456", "00213 555 12 34 56", "٠٥٥٥١٢٣٤٥٦"):
        login = client.post("/api/login", json={"email": spelling, "password": "password1"})
        assert login.status_code == 200, spelling
    for wrong in ("12", "abc", "0555 abc", "a@b"):
        assert client.post("/api/register", json={**data, "email": wrong}).status_code == 422


def test_sign_up_limit(app):
    app.state.signups.most = 1
    data = {"shop_name": "x", "email": "a@test.dz", "password": "password1"}
    client = TestClient(app, headers=HEADERS)
    assert client.post("/api/register", json=data).status_code == 201
    assert client.post("/api/register", json={**data, "email": "b@test.dz"}).status_code == 429


def test_devices_see_each_other(app, owner):
    cashier, stranger = member(app, owner, "cashier"), new_shop(app, "other@test.dz")
    before, outside = cashier.get("/api/pulse").json(), stranger.get("/api/pulse").json()
    assert cashier.get("/api/pulse").json() == before
    product(owner)
    assert cashier.get("/api/pulse").json() != before
    assert stranger.get("/api/pulse").json() == outside
    assert TestClient(app).get("/api/pulse").status_code == 401


def test_owner_resets_a_password(app, owner):
    cashier = member(app, owner, "cashier")
    person = next(m for m in owner.get("/api/team").json() if m["role"] == "cashier")
    login = {"email": person["email"], "password": "wrong"}
    guest = TestClient(app, headers=HEADERS)
    for _ in range(10):
        guest.post("/api/login", json=login)
    assert guest.post("/api/login", json=login).status_code == 429
    edit = {"role": "cashier", "active": True, "password": "password2"}
    assert cashier.put(f"/api/team/{person['id']}", json=edit).status_code == 403
    assert owner.put(f"/api/team/{person['id']}", json=edit).status_code == 200
    assert cashier.get("/api/me").status_code == 401  # signed out everywhere
    assert guest.post("/api/login", json={**login, "password": "password1"}).status_code == 401
    assert guest.post("/api/login", json={**login, "password": "password2"}).status_code == 200


def test_hosting_installs_the_same_packages():
    """Vercel reads the list in the pyproject.toml at the top."""
    backend = Path(__file__).parents[1]
    hosting = tomllib.loads((backend.parent / "pyproject.toml").read_text())["project"]["dependencies"]
    assert hosting == (backend / "requirements.txt").read_text().split()
