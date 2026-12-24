"""Business rules. Everything that moves stock or money goes through this file.

Each operation first takes the shop's row lock (lock_shop), so two tills can never sell the
last item twice or give two invoices the same number. The caller commits.
"""
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .config import TIMEZONE
from .models import (
    AuditLog,
    Customer,
    LedgerEntry,
    Product,
    Purchase,
    PurchaseLine,
    Sale,
    SaleLine,
    Shop,
    StockMove,
    User,
    now,
)
from .schemas import PurchaseIn, SaleIn

CASHIER_MAX_DISCOUNT = 10  # percent


def fail(code: str, status: int = 409):
    raise HTTPException(status, code)


def lock_shop(db: Session, shop_id: int) -> None:
    db.execute(update(Shop).where(Shop.id == shop_id).values(invoice_seq=Shop.invoice_seq)
               .execution_options(synchronize_session=False))


def owned(db: Session, model, shop_id: int, item_id: int):
    """Load a fresh row, only if it belongs to this shop."""
    row = db.scalar(select(model).where(model.id == item_id, model.shop_id == shop_id)
                    .execution_options(populate_existing=True))
    return row or fail("not_found", 404)


def audit(db: Session, user: User, action: str, detail: str = "", when: datetime | None = None) -> None:
    db.add(AuditLog(shop_id=user.shop_id, user_id=user.id, action=action, detail=detail[:300],
                    created=when or now()))


def free_sku(db: Session, shop_id: int) -> str:
    """The next free short number, for goods without a barcode. Needs lock_shop first."""
    used = set(db.scalars(select(Product.sku).where(Product.shop_id == shop_id)))
    number = len(used) + 1
    while str(number) in used:
        number += 1
    return str(number)


def move_stock(db: Session, user: User, product: Product, qty: int, kind: str, note: str, when=None) -> None:
    if product.stock + qty < 0:
        fail("insufficient_stock")
    product.stock += qty
    db.add(StockMove(shop_id=user.shop_id, product_id=product.id, user_id=user.id, kind=kind, qty=qty,
                     balance=product.stock, note=note, created=when or now()))


def charge(db: Session, user: User, customer: Customer, amount: int, kind: str, note: str, when=None) -> None:
    customer.balance += amount
    db.add(LedgerEntry(shop_id=user.shop_id, customer_id=customer.id, user_id=user.id, kind=kind,
                       amount=amount, note=note, created=when or now()))


def included_tax(lines: list[tuple[int, int]], subtotal: int, total: int) -> int:
    """Tax inside `total`. lines: (amount, rate). The discount is shared in proportion."""
    if not subtotal:
        return 0
    by_rate: dict[int, int] = {}
    for amount, rate in lines:
        by_rate[rate] = by_rate.get(rate, 0) + amount
    tax = 0
    for rate, amount in by_rate.items():
        top, bottom = amount * total * rate, subtotal * (100 + rate)
        tax += (2 * top + bottom) // (2 * bottom)  # integer rounding, half up
    return tax


def adjust(db: Session, user: User, product_id: int, delta: int, note: str) -> Product:
    lock_shop(db, user.shop_id)
    product = owned(db, Product, user.shop_id, product_id)
    move_stock(db, user, product, delta, "adjust", note)
    audit(db, user, "stock_adjusted", f"{product.name}: {delta:+} ({note})")
    return product


def receive(db: Session, user: User, data: PurchaseIn, when: datetime | None = None) -> Purchase:
    lock_shop(db, user.shop_id)
    purchase = Purchase(shop_id=user.shop_id, user_id=user.id, supplier=data.supplier, created=when or now(),
                        total=sum(line.qty * line.unit_cost for line in data.lines))
    db.add(purchase)
    for line in data.lines:
        product = owned(db, Product, user.shop_id, line.product_id)
        value = product.stock * product.cost + line.qty * line.unit_cost
        product.cost = round(value / (product.stock + line.qty))
        move_stock(db, user, product, line.qty, "purchase", data.supplier, when)
        purchase.lines.append(PurchaseLine(product_id=product.id, name=product.name, qty=line.qty,
                                           unit_cost=line.unit_cost))
        db.flush()  # a product may appear twice
    audit(db, user, "purchase", f"{data.supplier}: {purchase.total / 100:.2f}", when)
    return purchase


def checkout(db: Session, user: User, data: SaleIn, when: datetime | None = None) -> Sale:
    lock_shop(db, user.shop_id)
    # A till that lost its connection may send the same sale again: answer with the first one.
    repeat = db.scalar(select(Sale).where(Sale.shop_id == user.shop_id, Sale.request_id == data.request_id))
    if repeat:
        return repeat

    wanted: dict[int, int] = {}
    for line in data.lines:
        wanted[line.product_id] = wanted.get(line.product_id, 0) + line.qty
    items = [(owned(db, Product, user.shop_id, pid), qty) for pid, qty in wanted.items()]
    if any(not p.active for p, _ in items):
        fail("product_inactive")

    subtotal = sum(p.price * qty for p, qty in items)
    if data.discount > subtotal:
        fail("discount_too_big")
    if user.role == "cashier" and data.discount * 100 > subtotal * CASHIER_MAX_DISCOUNT:
        fail("discount_needs_manager", 403)
    total = subtotal - data.discount
    if data.paid > total:
        fail("paid_too_much")
    customer = owned(db, Customer, user.shop_id, data.customer_id) if data.customer_id is not None else None
    if data.paid < total and not customer:
        fail("credit_needs_customer")

    when = when or now()
    number = db.scalar(update(Shop).where(Shop.id == user.shop_id).values(invoice_seq=Shop.invoice_seq + 1)
                       .returning(Shop.invoice_seq).execution_options(synchronize_session=False))
    sale = Sale(
        shop_id=user.shop_id, number=number, request_id=data.request_id, user_id=user.id, customer=customer,
        subtotal=subtotal, discount=data.discount, total=total, paid=data.paid,
        tax=included_tax([(p.price * qty, p.tax_rate) for p, qty in items], subtotal, total),
        cost=sum(p.cost * qty for p, qty in items), day=when.astimezone(TIMEZONE).date(), created=when,
        lines=[SaleLine(product_id=p.id, name=p.name, category=p.category, qty=qty, price=p.price,
                        cost=p.cost, tax_rate=p.tax_rate) for p, qty in items],
    )
    db.add(sale)
    for product, qty in items:
        move_stock(db, user, product, -qty, "sale", f"#{number}", when)
    if customer and data.paid < total:
        charge(db, user, customer, total - data.paid, "sale", f"#{number}", when)
    return sale


def refund(db: Session, user: User, sale_id: int) -> Sale:
    lock_shop(db, user.shop_id)
    sale = owned(db, Sale, user.shop_id, sale_id)
    if sale.refunded:
        fail("already_refunded")
    sale.refunded = True
    for line in sale.lines:
        product = owned(db, Product, user.shop_id, line.product_id)
        move_stock(db, user, product, line.qty, "refund", f"#{sale.number}")
        db.flush()
    if sale.customer_id and sale.paid < sale.total:
        customer = owned(db, Customer, user.shop_id, sale.customer_id)
        charge(db, user, customer, sale.paid - sale.total, "refund", f"#{sale.number}")
    audit(db, user, "refund", f"#{sale.number}: {sale.total / 100:.2f}")
    return sale


def pay(db: Session, user: User, customer_id: int, amount: int, note: str, when=None) -> Customer:
    lock_shop(db, user.shop_id)
    customer = owned(db, Customer, user.shop_id, customer_id)
    if amount > customer.balance:
        fail("payment_exceeds_debt")
    charge(db, user, customer, -amount, "payment", note, when)
    return customer


def lend(db: Session, user: User, customer_id: int, amount: int, note: str) -> Customer:
    """A debt without an invoice, such as one copied from a paper notebook."""
    lock_shop(db, user.shop_id)
    customer = owned(db, Customer, user.shop_id, customer_id)
    charge(db, user, customer, amount, "debt", note)
    audit(db, user, "debt_added", f"{customer.name}: {amount / 100:.2f}")
    return customer


def iso(moment: datetime) -> str:
    """SQLite drops the time zone; everything is stored in UTC."""
    return (moment if moment.tzinfo else moment.replace(tzinfo=UTC)).astimezone(UTC).isoformat()
