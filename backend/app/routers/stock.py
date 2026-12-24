"""Products, stock history and purchases."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from ..config import TIMEZONE
from ..models import Product, Purchase, Sale, SaleLine, StockMove, User, now
from ..schemas import AdjustIn, NewProductIn, ProductIn, PurchaseIn
from ..security import current_user, get_db, require
from ..services import adjust, audit, fail, free_sku, iso, lock_shop, move_stock, owned, receive

router = APIRouter(prefix="/api", tags=["stock"])
EXAMPLES = [  # name, category, cost, price (DA)
    ("حليب 1ل", "ألبان", 85, 120), ("ياغورت", "ألبان", 19, 30), ("ماء معدني 1.5ل", "مشروبات", 24, 40),
    ("عصير برتقال 1ل", "مشروبات", 95, 150), ("قهوة مطحونة 250غ", "مشروبات", 210, 290),
    ("سكر 1كغ", "مواد غذائية", 78, 100), ("معكرونة 500غ", "مواد غذائية", 45, 70),
    ("طماطم مصبرة 400غ", "مواد غذائية", 105, 160), ("بسكويت", "حلويات", 28, 50), ("ماء جافيل 1ل", "تنظيف", 45, 80),
]


def product_out(p: Product, user: User) -> dict:
    out = {k: getattr(p, k) for k in ("id", "sku", "name", "category", "price", "tax_rate", "stock",
                                      "min_stock", "active")}
    if user.role != "cashier":  # cashiers never see what the shop paid
        out["cost"] = p.cost
    return out


@router.get("/products")
def products(q: str = Query("", max_length=100), low: bool = False, all: bool = False, popular: bool = False,
             page: int = Query(1, ge=1, le=10_000), size: int = Query(50, ge=1, le=200),
             user: User = Depends(current_user), db: Session = Depends(get_db)):
    where = [Product.shop_id == user.shop_id]
    if q.strip():
        where.append(or_(*(c.icontains(q.strip(), autoescape=True)
                           for c in (Product.name, Product.sku, Product.category))))
    if low:
        where.append(Product.stock <= Product.min_stock)
    if not all:
        where.append(Product.active)
    total = db.scalar(select(func.count()).select_from(Product).where(*where))
    query = select(Product).where(*where)
    if popular:  # what sold most in the last four weeks comes first
        since = now().astimezone(TIMEZONE).date() - timedelta(days=28)
        sold = (select(SaleLine.product_id, func.sum(SaleLine.qty).label("qty")).join(Sale)
                .where(Sale.shop_id == user.shop_id, Sale.day > since, ~Sale.refunded)
                .group_by(SaleLine.product_id).subquery())
        query = query.outerjoin(sold, sold.c.product_id == Product.id).order_by(func.coalesce(sold.c.qty, 0).desc())
    rows = db.scalars(query.order_by(Product.name, Product.id).limit(size).offset((page - 1) * size))
    return {"total": total, "items": [product_out(p, user) for p in rows]}


def save(db: Session, product: Product, user: User) -> dict:
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "sku_taken") from None
    return product_out(product, user)


@router.post("/products", status_code=201)
def add_product(data: NewProductIn, user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    lock_shop(db, user.shop_id)
    fields = data.model_dump(exclude={"stock"})
    fields["sku"] = data.sku or free_sku(db, user.shop_id)
    product = Product(shop_id=user.shop_id, stock=0, **fields)
    db.add(product)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "sku_taken") from None
    if data.stock:
        move_stock(db, user, product, data.stock, "adjust", "")
    audit(db, user, "product_added", data.name)
    return save(db, product, user)


@router.post("/examples", status_code=201)
def add_examples(user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    """A few ordinary products with stock, so a new shop can try a first sale at once."""
    lock_shop(db, user.shop_id)
    if db.scalar(select(func.count()).select_from(Product).where(Product.shop_id == user.shop_id)):
        fail("not_empty")
    for i, (name, category, cost, price) in enumerate(EXAMPLES, 1):
        product = Product(shop_id=user.shop_id, sku=str(i), name=name, category=category, cost=cost * 100,
                          price=price * 100, tax_rate=0, stock=0, min_stock=5)
        db.add(product)
        db.flush()
        move_stock(db, user, product, 20, "adjust", "")
    audit(db, user, "product_added", f"× {len(EXAMPLES)}")
    db.commit()
    return {"added": len(EXAMPLES)}


@router.put("/products/{product_id}")
def edit_product(product_id: int, data: ProductIn, user: User = Depends(require("manager")),
                 db: Session = Depends(get_db)):
    lock_shop(db, user.shop_id)
    product = owned(db, Product, user.shop_id, product_id)
    if product.price != data.price:
        audit(db, user, "price_changed", f"{product.name}: {product.price / 100:.2f} → {data.price / 100:.2f}")
    for key, value in data.model_dump().items():
        if key != "sku" or value:
            setattr(product, key, value)
    return save(db, product, user)


@router.post("/products/{product_id}/adjust")
def adjust_stock(product_id: int, data: AdjustIn, user: User = Depends(require("manager")),
                 db: Session = Depends(get_db)):
    product = adjust(db, user, product_id, data.delta, data.note)
    db.commit()
    return product_out(product, user)


@router.get("/products/{product_id}/moves")
def moves(product_id: int, user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    owned(db, Product, user.shop_id, product_id)
    rows = db.scalars(select(StockMove).where(StockMove.product_id == product_id)
                      .options(joinedload(StockMove.user)).order_by(StockMove.id.desc()).limit(100))
    return [{"id": m.id, "kind": m.kind, "qty": m.qty, "balance": m.balance, "note": m.note,
             "user": m.user.name, "created": iso(m.created)} for m in rows]


def purchase_out(p: Purchase) -> dict:
    return {"id": p.id, "supplier": p.supplier, "total": p.total, "created": iso(p.created),
            "lines": [{"name": x.name, "qty": x.qty, "unit_cost": x.unit_cost} for x in p.lines]}


@router.get("/purchases")
def purchases(user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Purchase).where(Purchase.shop_id == user.shop_id)
                      .options(selectinload(Purchase.lines)).order_by(Purchase.id.desc()).limit(100))
    return [purchase_out(p) for p in rows]


@router.post("/purchases", status_code=201)
def add_purchase(data: PurchaseIn, user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    purchase = receive(db, user, data)
    db.commit()
    return purchase_out(purchase)
