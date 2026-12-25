from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import config, visits
from app.models import Sale, Shop, User, now

from .conftest import HEADERS, new_shop, product


def test_visitors_get_their_own_shop(app, owner, monkeypatch):
    first, second = (TestClient(app, headers=HEADERS) for _ in range(2))
    assert first.post("/api/visit").status_code == 404
    monkeypatch.setattr(config, "VISITS", True)
    me = first.post("/api/visit").json()
    assert (me["role"], me["visit"], owner.get("/api/me").json()["visit"]) == ("owner", True, False)
    second.post("/api/visit").raise_for_status()
    product(first)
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
