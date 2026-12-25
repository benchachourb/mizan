"""A sample shop of one's own for each visitor, deleted a day later. It never touches the real shops.

The sales are invented once per day in memory, then copied row by row under new numbers.
"""
import secrets
from datetime import date, datetime, timedelta

from sqlalchemy import DateTime, ForeignKey, create_engine, delete, insert, inspect, select
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

from .config import TIMEZONE
from .models import (
    AuditLog,
    Base,
    Customer,
    LedgerEntry,
    LoginSession,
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
from .recovery import Recovery
from .security import hash_password

DAYS, LIFE = 14, timedelta(days=1)
# Parents come before the rows that point at them.
TABLES = (Shop, User, Product, Customer, Purchase, PurchaseLine, Sale, SaleLine, StockMove, LedgerEntry, AuditLog)


class Visit(Base):
    __tablename__ = "visits"
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


sample: dict[date, dict[type, list[dict]]] = {}


def sample_rows() -> dict[type, list[dict]]:
    from .seed import seed
    today = now().astimezone(TIMEZONE).date()
    if today not in sample:
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            seed(db, DAYS)
            rows = {table: [dict(r) for r in db.execute(select(table.__table__).order_by(table.id)).mappings()]
                    for table in TABLES}
        engine.dispose()
        sample.clear()
        sample[today] = rows
    return sample[today]


def remove(db: Session, shop_id: int) -> None:
    people = select(User.id).where(User.shop_id == shop_id)
    for table in (LoginSession, Recovery):
        db.execute(delete(table).where(table.user_id.in_(people)))
    db.execute(delete(SaleLine).where(SaleLine.sale_id.in_(select(Sale.id).where(Sale.shop_id == shop_id))))
    db.execute(delete(PurchaseLine).where(
        PurchaseLine.purchase_id.in_(select(Purchase.id).where(Purchase.shop_id == shop_id))))
    for table in (AuditLog, LedgerEntry, StockMove, Sale, Purchase, Customer, Product, User, Visit):
        db.execute(delete(table).where(table.shop_id == shop_id))
    db.execute(delete(Shop).where(Shop.id == shop_id))


def open_visit(db: Session) -> User:
    """Copy the sample shop and return its owner. The caller commits."""
    for old in db.scalars(select(Visit.shop_id).where(Visit.created < now() - LIFE).limit(5)).all():
        remove(db, old)
    word, password = secrets.token_hex(4), hash_password(secrets.token_hex(16))
    ids: dict[str, dict[int, int]] = {}
    for table, rows in sample_rows().items():
        links = {c.name: next(iter(c.foreign_keys)).column.table.name
                 for c in inspect(table).columns if c.foreign_keys}
        copies = []
        for row in rows:
            copy = {k: ids[links[k]][v] if k in links and v is not None else v for k, v in row.items() if k != "id"}
            if table is User:
                copy |= {"email": f"{row['role']}-{word}@demo.dz", "password": password}
            copies.append(copy)
        if copies:
            new = db.scalars(insert(table).returning(table.id, sort_by_parameter_order=True), copies).all()
            ids[table.__tablename__] = dict(zip((r["id"] for r in rows), new, strict=True))
    shop_id = next(iter(ids["shops"].values()))
    db.add(Visit(shop_id=shop_id))
    db.flush()
    return db.scalar(select(User).where(User.shop_id == shop_id, User.role == "owner"))
