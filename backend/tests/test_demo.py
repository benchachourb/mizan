import sqlite3
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import config, demo
from app.config import TIMEZONE, database_url
from app.main import create_app

from .conftest import HEADERS


@pytest.fixture
def old_demo(tmp_path):
    """A demo database that was built 40 days ago."""
    path = tmp_path / "bundled.db"
    demo.build(path, days=8)
    with sqlite3.connect(path) as con:
        con.execute("UPDATE sales SET day = date(day, '-40 days')")
        for table in demo.DATED:
            con.execute(f"UPDATE {table} SET created = datetime(created, '-40 days')")
    con.close()
    return path


def test_demo_dates_move_to_today(old_demo):
    with sqlite3.connect(demo.prepare(old_demo).removeprefix("sqlite:///")) as con:
        day, created = con.execute("SELECT day, created FROM sales ORDER BY created DESC").fetchone()
    con.close()
    today = datetime.now(TIMEZONE).date()
    assert today - timedelta(days=1) <= datetime.fromisoformat(day).date() <= today
    local = datetime.fromisoformat(created + "+00:00").astimezone(TIMEZONE)
    assert local.date().isoformat() == day and local <= datetime.now(TIMEZONE)


def test_demo_visitors_cannot_lock_others_out(old_demo, monkeypatch):
    monkeypatch.setattr(config, "DEMO", True)
    monkeypatch.setattr(demo, "BUNDLED", old_demo)
    monkeypatch.setattr(demo.prepare, "__defaults__", (old_demo,))
    client = TestClient(create_app(), headers=HEADERS)
    assert client.get("/api/config").json()["demo"] is True
    for _ in range(12):
        client.post("/api/login", json={"email": "owner@demo.dz", "password": "wrong"})
    assert client.post("/api/login", json={"email": "owner@demo.dz", "password": "demo1234"}).status_code == 200
    assert client.get("/api/reports").json()["current"]["count"] > 0
    member = {"name": "x", "email": "x@test.dz", "password": "password1", "role": "owner"}
    cashier = client.get("/api/team").json()[2]["id"]
    for response in (client.post("/api/team", json=member), client.put("/api/shop", json={"name": "x"}),
                     client.put(f"/api/team/{cashier}", json={"role": "cashier", "active": False})):
        assert (response.status_code, response.json()["detail"]) == (403, "demo_readonly")


def test_demo_visitors_can_open_their_own_shop(old_demo, monkeypatch):
    monkeypatch.setattr(config, "DEMO", True)
    monkeypatch.setattr(demo.prepare, "__defaults__", (old_demo,))
    app = create_app()
    visitor = TestClient(app, headers=HEADERS)
    shop = {"shop_name": "بقالة", "email": "0555 12 34 56", "password": "password1"}
    me = visitor.post("/api/register", json=shop)
    assert me.status_code == 201 and me.json()["trial"] is True
    assert visitor.get("/api/products").json()["total"] == 0  # nothing leaks from the shared shop
    assert visitor.put("/api/shop", json={"name": "New"}).status_code == 200
    guest = TestClient(app, headers=HEADERS)
    login = guest.post("/api/login", json={"email": "owner@demo.dz", "password": "demo1234"})
    assert login.json()["trial"] is False


def test_hosted_database_addresses():
    assert database_url("postgres://u:p@h/d") == database_url("postgresql://u:p@h/d") == "postgresql+psycopg://u:p@h/d"
    assert database_url("sqlite:///x.db") == "sqlite:///x.db"
