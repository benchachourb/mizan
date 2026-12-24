"""Checkout, invoices, refunds, customers and their credit."""
import csv
import io
from datetime import date, datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..config import TIMEZONE
from ..models import Customer, LedgerEntry, Sale, User
from ..schemas import CustomerIn, PaymentIn, SaleIn
from ..security import current_user, get_db, require
from ..services import checkout, fail, iso, lend, owned, pay, refund

router = APIRouter(prefix="/api", tags=["sales"])


def sale_row(s: Sale) -> dict:
    return {"id": s.id, "number": s.number, "total": s.total, "paid": s.paid, "refunded": s.refunded,
            "created": iso(s.created), "user": s.user.name, "customer": s.customer.name if s.customer else None}


def sale_out(s: Sale) -> dict:
    return {**sale_row(s), "subtotal": s.subtotal, "discount": s.discount, "tax": s.tax,
            "lines": [{"name": x.name, "qty": x.qty, "price": x.price, "tax_rate": x.tax_rate} for x in s.lines]}


def matching(user: User, start: date | None, end: date | None) -> list:
    where = [Sale.shop_id == user.shop_id]
    if user.role == "cashier":  # cashiers see their own sales only
        where.append(Sale.user_id == user.id)
    if start:
        where.append(Sale.day >= start)
    if end:
        where.append(Sale.day <= end)
    return where


@router.post("/sales", status_code=201)
def sell(data: SaleIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    sale = checkout(db, user, data)
    db.commit()
    return sale_out(sale)


@router.get("/sales")
def sales(start: date | None = None, end: date | None = None, page: int = Query(1, ge=1, le=100_000),
          size: int = Query(30, ge=1, le=100), user: User = Depends(current_user), db: Session = Depends(get_db)):
    where = matching(user, start, end)
    total = db.scalar(select(func.count()).select_from(Sale).where(*where))
    rows = db.scalars(select(Sale).where(*where).options(joinedload(Sale.user), joinedload(Sale.customer))
                      .order_by(Sale.id.desc()).limit(size).offset((page - 1) * size))
    return {"total": total, "items": [sale_row(s) for s in rows]}


def cell(value: str) -> str:
    """Stop spreadsheets from running text that looks like a formula."""
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/sales.csv")
def sales_csv(start: date | None = None, end: date | None = None, user: User = Depends(require("manager")),
              db: Session = Depends(get_db)):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["number", "date", "seller", "customer", "total", "tax", "paid", "refunded"])
    for s in db.scalars(select(Sale).where(*matching(user, start, end)).order_by(Sale.id)
                        .options(joinedload(Sale.user), joinedload(Sale.customer))):
        local = datetime.fromisoformat(iso(s.created)).astimezone(TIMEZONE)
        writer.writerow([s.number, local.strftime("%Y-%m-%d %H:%M"), cell(s.user.name),
                         cell(s.customer.name) if s.customer else "", f"{s.total / 100:.2f}",
                         f"{s.tax / 100:.2f}", f"{s.paid / 100:.2f}", "yes" if s.refunded else "no"])
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename=sales.csv"})


@router.get("/sales/{sale_id}")
def sale(sale_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    found = owned(db, Sale, user.shop_id, sale_id)
    if user.role == "cashier" and found.user_id != user.id:
        fail("not_found", 404)
    return sale_out(found)


@router.post("/sales/{sale_id}/refund")
def refund_sale(sale_id: int, user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    done = refund(db, user, sale_id)
    db.commit()
    return sale_out(done)


def customer_out(c: Customer) -> dict:
    return {"id": c.id, "name": c.name, "phone": c.phone, "balance": c.balance}


@router.get("/customers")
def customers(q: str = Query("", max_length=80), user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    query = select(Customer).where(Customer.shop_id == user.shop_id)
    if q.strip():
        query = query.where(Customer.name.icontains(q.strip(), autoescape=True)
                            | Customer.phone.contains(q.strip(), autoescape=True))
    return [customer_out(c) for c in db.scalars(query.order_by(Customer.balance.desc(), Customer.name).limit(500))]


@router.post("/customers", status_code=201)
def add_customer(data: CustomerIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    customer = Customer(shop_id=user.shop_id, balance=0, **data.model_dump())
    db.add(customer)
    db.commit()
    return customer_out(customer)


@router.get("/customers/{customer_id}/ledger")
def ledger(customer_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owned(db, Customer, user.shop_id, customer_id)
    rows = db.scalars(select(LedgerEntry).where(LedgerEntry.customer_id == customer_id)
                      .order_by(LedgerEntry.id.desc()).limit(100))
    return [{"id": e.id, "kind": e.kind, "amount": e.amount, "note": e.note, "created": iso(e.created)}
            for e in rows]


@router.post("/customers/{customer_id}/pay")
def pay_debt(customer_id: int, data: PaymentIn, user: User = Depends(current_user),
             db: Session = Depends(get_db)):
    customer = pay(db, user, customer_id, data.amount, data.note)
    db.commit()
    return customer_out(customer)


@router.post("/customers/{customer_id}/debt")
def add_debt(customer_id: int, data: PaymentIn, user: User = Depends(current_user),
             db: Session = Depends(get_db)):
    customer = lend(db, user, customer_id, data.amount, data.note)
    db.commit()
    return customer_out(customer)
