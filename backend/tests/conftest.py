import itertools
import os

import pytest
from fastapi.testclient import TestClient

from app.main import create_app, make_sessions
from app.models import Base

HEADERS = {"X-Mizan": "1"}
counter = itertools.count()


@pytest.fixture
def app(tmp_path):
    url = os.getenv("TEST_DATABASE_URL")  # an empty PostgreSQL database: every test wipes it
    if url:
        engine = make_sessions(url).kw["bind"]
        Base.metadata.drop_all(engine)
        engine.dispose()
    app = create_app(url or f"sqlite:///{tmp_path}/test.db")
    yield app
    app.state.sessions.kw["bind"].dispose()


@pytest.fixture
def owner(app):
    return new_shop(app)


def new_shop(app, email="owner@test.dz"):
    client = TestClient(app, headers=HEADERS)
    r = client.post("/api/register", json={"shop_name": "Test", "name": "Owner", "email": email,
                                           "password": "password1"})
    assert r.status_code == 201, r.text
    return client


def member(app, owner, role):
    data = {"name": role, "email": f"{role}{next(counter)}@test.dz", "password": "password1", "role": role}
    assert owner.post("/api/team", json=data).status_code == 201
    client = TestClient(app, headers=HEADERS)
    assert client.post("/api/login", json={"email": data["email"], "password": "password1"}).status_code == 200
    return client


def product(client, stock=10, price=11900, cost=5000, **extra):
    data = {"sku": f"S{next(counter)}", "name": "Coffee", "category": "Drinks", "cost": cost, "price": price,
            "tax_rate": 19, "min_stock": 2, **extra}
    r = client.post("/api/products", json=data)
    assert r.status_code == 201, r.text
    if stock:
        client.post("/api/purchases", json={"supplier": "X", "lines": [
            {"product_id": r.json()["id"], "qty": stock, "unit_cost": cost}]}).raise_for_status()
    return r.json()["id"]


def stock_of(client, pid):
    return next(p["stock"] for p in client.get("/api/products?all=1").json()["items"] if p["id"] == pid)


def sell(client, pid, qty=1, paid=None, **extra):
    data = {"request_id": f"request-{next(counter)}", "lines": [{"product_id": pid, "qty": qty}],
            "paid": 11900 * qty if paid is None else paid, **extra}
    return client.post("/api/sales", json=data)
