"""Products, stock history and purchases."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from ..models import Product, Purchase, StockMove, User
from ..schemas import AdjustIn, ProductIn, PurchaseIn
from ..security import current_user, get_db, require
from ..services import adjust, audit, iso, lock_shop, owned, receive

router = APIRouter(prefix="/api", tags=["stock"])


def product_out(p: Product, user: User) -> dict:
    out = {k: getattr(p, k) for k in ("id", "sku", "name", "category", "price", "tax_rate", "stock",
                                      "min_stock", "active")}
    if user.role != "cashier":  # cashiers never see what the shop paid
        out["cost"] = p.cost
    return out


@router.get("/products")
def products(q: str = Query("", max_length=100), low: bool = False, all: bool = False,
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
    rows = db.scalars(select(Product).where(*where).order_by(Product.name, Product.id)
                      .limit(size).offset((page - 1) * size))
    return {"total": total, "items": [product_out(p, user) for p in rows]}


def save(db: Session, product: Product, user: User) -> dict:
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "sku_taken") from None
    return product_out(product, user)


@router.post("/products", status_code=201)
def add_product(data: ProductIn, user: User = Depends(require("manager")), db: Session = Depends(get_db)):
    product = Product(shop_id=user.shop_id, stock=0, **data.model_dump())
    db.add(product)
    audit(db, user, "product_added", data.name)
    return save(db, product, user)


@router.put("/products/{product_id}")
def edit_product(product_id: int, data: ProductIn, user: User = Depends(require("manager")),
                 db: Session = Depends(get_db)):
    lock_shop(db, user.shop_id)
    product = owned(db, Product, user.shop_id, product_id)
    if product.price != data.price:
        audit(db, user, "price_changed", f"{product.name}: {product.price / 100:.2f} → {data.price / 100:.2f}")
    for key, value in data.model_dump().items():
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
