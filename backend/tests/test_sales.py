from concurrent.futures import ThreadPoolExecutor

import pytest

from app.services import included_tax

from .conftest import member, product, sell, stock_of


def test_sale_updates_stock_tax_and_number(owner):
    pid = product(owner)
    sale = sell(owner, pid, 2).json()
    assert (sale["number"], sale["total"], sale["tax"]) == (1, 23800, 3800)
    assert stock_of(owner, pid) == 8
    assert sell(owner, pid).json()["number"] == 2


def test_failed_sale_changes_nothing(owner):
    a, b = product(owner), product(owner, stock=1)
    lines = [{"product_id": a, "qty": 1}, {"product_id": b, "qty": 5}]
    r = owner.post("/api/sales", json={"request_id": "too-many", "paid": 11900 * 6, "lines": lines})
    assert (r.status_code, r.json()["detail"]) == (409, "insufficient_stock")
    assert stock_of(owner, a) == 10
    assert sell(owner, a).json()["number"] == 1  # no gap in invoice numbers


def test_repeated_request_sells_once(owner):
    pid = product(owner)
    first, second = (sell(owner, pid, request_id="same-request").json() for _ in range(2))
    assert first["id"] == second["id"]
    assert stock_of(owner, pid) == 9


def test_two_tills_cannot_sell_the_same_item(owner):
    pid = product(owner, stock=5)
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda _: sell(owner, pid), range(12)))
    assert sorted(r.status_code for r in results) == [201] * 5 + [409] * 7
    assert {r.json()["number"] for r in results if r.status_code == 201} == {1, 2, 3, 4, 5}
    assert stock_of(owner, pid) == 0


def test_credit_payment_and_refund(owner):
    pid = product(owner)
    assert sell(owner, pid, paid=0).json()["detail"] == "credit_needs_customer"
    cid = owner.post("/api/customers", json={"name": "Amine"}).json()["id"]
    sale = sell(owner, pid, paid=1900, customer_id=cid).json()
    pay = lambda amount: owner.post(f"/api/customers/{cid}/pay", json={"amount": amount})  # noqa: E731
    assert pay(4000).json()["balance"] == 6000
    assert pay(6001).json()["detail"] == "payment_exceeds_debt"
    assert owner.post(f"/api/sales/{sale['id']}/refund").status_code == 200
    assert owner.post(f"/api/sales/{sale['id']}/refund").json()["detail"] == "already_refunded"
    balance = owner.get("/api/customers").json()[0]["balance"]
    ledger = owner.get(f"/api/customers/{cid}/ledger").json()
    assert balance == -4000 == sum(e["amount"] for e in ledger)
    assert stock_of(owner, pid) == 10


def test_discount_limit_for_cashiers(app, owner):
    pid, cashier = product(owner), member(app, owner, "cashier")
    assert sell(cashier, pid, paid=9900, discount=2000).json()["detail"] == "discount_needs_manager"
    assert sell(cashier, pid, paid=10900, discount=1000).status_code == 201
    assert sell(owner, pid, paid=0, discount=11900).json()["total"] == 0


def test_old_invoice_keeps_its_price(owner):
    pid = product(owner, sku="K1")
    sale = sell(owner, pid).json()
    owner.put(f"/api/products/{pid}", json={"sku": "K1", "name": "New", "category": "x", "cost": 1,
                                            "price": 99900, "tax_rate": 9}).raise_for_status()
    line = owner.get(f"/api/sales/{sale['id']}").json()["lines"][0]
    assert (line["name"], line["price"], line["tax_rate"]) == ("Coffee", 11900, 19)


@pytest.mark.parametrize("lines,total,expected", [
    ([(11900, 19)], 11900, 1900), ([(11900, 19)], 5950, 950), ([(11900, 19), (10900, 9)], 22800, 2800),
    ([(500, 0)], 500, 0), ([], 0, 0),
])
def test_included_tax(lines, total, expected):
    assert included_tax(lines, sum(a for a, _ in lines), total) == expected


def test_debt_from_a_paper_notebook(owner):
    customer = owner.post("/api/customers", json={"name": "Amine"}).json()["id"]
    assert owner.post(f"/api/customers/{customer}/debt", json={"amount": 5000}).json()["balance"] == 5000
    assert owner.post(f"/api/customers/{customer}/pay", json={"amount": 2000}).json()["balance"] == 3000
    kinds = [(e["kind"], e["amount"]) for e in owner.get(f"/api/customers/{customer}/ledger").json()]
    assert kinds == [("payment", -2000), ("debt", 5000)]
