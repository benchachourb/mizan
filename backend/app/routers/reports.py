"""Dashboard numbers. Refunded sales are left out everywhere."""
import math
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import TIMEZONE
from ..models import Customer, Product, Sale, SaleLine, User
from ..security import get_db, require

router = APIRouter(prefix="/api", tags=["reports"])

HISTORY_DAYS = 28  # whole weeks, so weekends count evenly
COVER_DAYS = 14


def totals(db: Session, shop_id: int, start: date, end: date) -> dict:
    count, revenue, tax, cost = db.execute(
        select(func.count(), func.coalesce(func.sum(Sale.total), 0), func.coalesce(func.sum(Sale.tax), 0),
               func.coalesce(func.sum(Sale.cost), 0))
        .where(Sale.shop_id == shop_id, Sale.day.between(start, end), ~Sale.refunded)
    ).one()
    revenue, tax, cost = int(revenue), int(tax), int(cost)
    return {"count": count, "revenue": revenue, "tax": tax, "profit": revenue - tax - cost}


def forecast(sold: int, stock: int) -> tuple[float | None, int]:
    """(days until empty, units to order to cover COVER_DAYS) at the recent average pace."""
    if not sold:
        return None, 0
    return round(stock * HISTORY_DAYS / sold, 1), max(0, math.ceil(sold * COVER_DAYS / HISTORY_DAYS) - stock)


@router.get("/reports")
def reports(days: int = Query(30, ge=7, le=365), user: User = Depends(require("manager")),
            db: Session = Depends(get_db)):
    shop = user.shop_id
    today = datetime.now(TIMEZONE).date()
    start = today - timedelta(days=days - 1)
    found = {
        day: (int(revenue), int(profit)) for day, revenue, profit in db.execute(
            select(Sale.day, func.sum(Sale.total), func.sum(Sale.total - Sale.tax - Sale.cost))
            .where(Sale.shop_id == shop, Sale.day.between(start, today), ~Sale.refunded).group_by(Sale.day))
    }
    daily = []
    for i in range(days):
        day = start + timedelta(days=i)
        revenue, profit = found.get(day, (0, 0))
        daily.append({"day": day.isoformat(), "revenue": revenue, "profit": profit})

    amount = func.sum(SaleLine.qty * SaleLine.price)

    def ranking(*columns, limit: int):
        return db.execute(select(*columns, func.sum(SaleLine.qty), amount).join(Sale)
                          .where(Sale.shop_id == shop, Sale.day.between(start, today), ~Sale.refunded)
                          .group_by(*columns).order_by(amount.desc()).limit(limit)).all()

    sold = dict(db.execute(
        select(SaleLine.product_id, func.sum(SaleLine.qty)).join(Sale)
        .where(Sale.shop_id == shop, Sale.day > today - timedelta(days=HISTORY_DAYS), ~Sale.refunded)
        .group_by(SaleLine.product_id)).all())
    restock = []
    for p in db.scalars(select(Product).where(Product.shop_id == shop, Product.active)):
        left, order = forecast(int(sold.get(p.id, 0)), p.stock)
        if p.stock <= p.min_stock or (left is not None and left < 7):
            restock.append({"id": p.id, "name": p.name, "stock": p.stock, "days_left": left, "order": order})
    restock.sort(key=lambda r: (math.inf if r["days_left"] is None else r["days_left"], r["stock"]))

    return {
        "today": totals(db, shop, today, today),
        "products": db.scalar(select(func.count()).select_from(Product).where(Product.shop_id == shop)),
        "sales": db.scalar(select(func.count()).select_from(Sale).where(Sale.shop_id == shop)),
        "current": totals(db, shop, start, today),
        "previous": totals(db, shop, start - timedelta(days=days), start - timedelta(days=1)),
        "daily": daily,
        "top_products": [{"name": name, "qty": int(qty), "amount": int(total)}
                         for _, name, qty, total in ranking(SaleLine.product_id, SaleLine.name, limit=8)],
        "categories": [{"name": name, "qty": int(qty), "amount": int(total)}
                       for name, qty, total in ranking(SaleLine.category, limit=8)],
        "restock": restock[:20],
        "debt": int(db.scalar(select(func.coalesce(func.sum(Customer.balance), 0))
                              .where(Customer.shop_id == shop, Customer.balance > 0))),
        "stock_value": int(db.scalar(select(func.coalesce(func.sum(Product.stock * Product.cost), 0))
                                     .where(Product.shop_id == shop))),
    }
