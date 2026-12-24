from app.models import Customer, LedgerEntry, Product, StockMove
from app.routers.reports import forecast
from app.seed import seed

from .conftest import product, sell, stock_of


def test_average_cost_and_history(owner):
    pid = product(owner, stock=10, cost=5000)
    owner.post("/api/purchases", json={"supplier": "Y", "lines": [
        {"product_id": pid, "qty": 30, "unit_cost": 6000}]}).raise_for_status()
    assert owner.get("/api/products").json()["items"][0]["cost"] == 5750
    adjust = lambda d: owner.post(f"/api/products/{pid}/adjust", json={"delta": d, "note": "count"})  # noqa: E731
    assert adjust(-3).json()["stock"] == 37
    assert adjust(-38).status_code == 409
    moves = owner.get(f"/api/products/{pid}/moves").json()
    assert sum(m["qty"] for m in moves) == 37 == stock_of(owner, pid)


def test_same_product_twice_in_a_purchase(owner):
    pid = product(owner, stock=0)
    owner.post("/api/purchases", json={"supplier": "Y", "lines": [
        {"product_id": pid, "qty": 1, "unit_cost": 100}, {"product_id": pid, "qty": 1, "unit_cost": 300}]})
    item = owner.get("/api/products").json()["items"][0]
    assert (item["stock"], item["cost"]) == (2, 200)


def test_products_validation_and_search(owner):
    product(owner, sku="ABC", name="100% juice")
    product(owner, name="Water", stock=1)
    assert owner.post("/api/products", json={"sku": "ABC", "name": "x", "category": "x", "cost": 1,
                                             "price": 1}).json()["detail"] == "sku_taken"
    assert owner.get("/api/products", params={"q": "%"}).json()["total"] == 1
    assert owner.get("/api/products", params={"low": 1}).json()["items"][0]["name"] == "Water"


def test_reports(owner):
    pid = product(owner)
    sell(owner, pid, 2)
    refunded = sell(owner, pid).json()["id"]
    owner.post(f"/api/sales/{refunded}/refund")
    r = owner.get("/api/reports?days=7").json()
    assert r["current"] == {"count": 1, "revenue": 23800, "tax": 3800, "profit": 10000}
    assert len(r["daily"]) == 7 and r["daily"][-1]["revenue"] == 23800
    assert r["top_products"][0]["qty"] == 2
    assert r["stock_value"] == 8 * 5000


def test_forecast():
    assert forecast(28, 5) == (5.0, 9)
    assert forecast(0, 5) == (None, 0)


def test_csv_blocks_formulas(owner):
    pid = product(owner)
    cid = owner.post("/api/customers", json={"name": "=1+1"}).json()["id"]
    sell(owner, pid, customer_id=cid)
    assert ",'=1+1," in owner.get("/api/sales.csv").text


def test_demo_data_adds_up(app):
    with app.state.sessions() as db:
        seed(db, days=12)
        for p in db.query(Product):
            assert p.stock == sum(m.qty for m in db.query(StockMove).filter_by(product_id=p.id))
        for c in db.query(Customer):
            assert c.balance == sum(e.amount for e in db.query(LedgerEntry).filter_by(customer_id=c.id))


def test_a_name_and_a_price_are_enough(owner):
    first = owner.post("/api/products", json={"name": "خبز", "price": 1500, "stock": 12}).json()
    assert (first["sku"], first["stock"], first["tax_rate"]) == ("1", 12, 0)
    owner.post("/api/products", json={"name": "Milk", "price": 12000, "sku": "3"})
    assert owner.post("/api/products", json={"name": "Eggs", "price": 2000}).json()["sku"] == "4"  # 3 is taken
    assert [m["qty"] for m in owner.get(f"/api/products/{first['id']}/moves").json()] == [12]
    edited = owner.put(f"/api/products/{first['id']}", json={"name": "خبز", "price": 2000}).json()
    assert (edited["sku"], edited["price"], edited["stock"]) == ("1", 2000, 12)


def test_examples_only_in_an_empty_shop(owner):
    added = owner.post("/api/examples").json()["added"]
    items = owner.get("/api/products").json()["items"]
    assert added == len(items) and all(p["stock"] == 20 for p in items)
    assert owner.post("/api/examples").status_code == 409


def test_popular_products_come_first(owner):
    product(owner, name="A")
    best = product(owner, name="Z")
    sell(owner, best, 3)
    assert [p["name"] for p in owner.get("/api/products?popular=1").json()["items"]] == ["Z", "A"]
    report = owner.get("/api/reports").json()
    assert (report["today"]["count"], report["products"], report["sales"]) == (1, 2, 1)
