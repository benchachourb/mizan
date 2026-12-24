"""Create a demo shop with 90 days of invented activity: python -m app.seed"""
import random
from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import DATABASE_URL, TIMEZONE
from .main import make_sessions
from .models import Customer, Product, Shop, User, now
from .schemas import PurchaseIn, SaleIn
from .security import hash_password
from .services import checkout, pay, receive

PASSWORD = "demo1234"
# name, category, cost, price (DA), tax rate, popularity
PRODUCTS = [
    ("قهوة مطحونة 250غ", "مشروبات", 210, 290, 19, 9), ("شاي أخضر 200غ", "مشروبات", 150, 220, 19, 6),
    ("ماء معدني 1.5ل", "مشروبات", 24, 40, 19, 16), ("عصير برتقال 1ل", "مشروبات", 95, 150, 19, 8),
    ("مشروب غازي 2ل", "مشروبات", 100, 160, 19, 9), ("حليب 1ل", "ألبان", 85, 120, 9, 14),
    ("ياغورت", "ألبان", 19, 30, 9, 15), ("جبن مثلثات", "ألبان", 120, 180, 9, 9),
    ("زبدة 250غ", "ألبان", 230, 320, 9, 5), ("بيض 30 حبة", "ألبان", 390, 480, 0, 8),
    ("سميد 5كغ", "مواد غذائية", 260, 340, 9, 6), ("كسكس 1كغ", "مواد غذائية", 110, 160, 9, 7),
    ("معكرونة 500غ", "مواد غذائية", 45, 70, 9, 11), ("أرز 1كغ", "مواد غذائية", 165, 230, 9, 7),
    ("سكر 1كغ", "مواد غذائية", 78, 100, 9, 12), ("زيت 5ل", "مواد غذائية", 540, 650, 9, 6),
    ("طماطم مصبرة 400غ", "مواد غذائية", 105, 160, 9, 9), ("تونة معلبة", "مواد غذائية", 130, 200, 9, 8),
    ("عدس 1كغ", "مواد غذائية", 190, 270, 9, 5), ("حمص 1كغ", "مواد غذائية", 240, 340, 9, 4),
    ("بسكويت", "حلويات", 28, 50, 19, 13), ("شوكولاطة 100غ", "حلويات", 110, 180, 19, 8),
    ("حلوى الترك 400غ", "حلويات", 210, 320, 19, 3), ("دقلة نور 1كغ", "حلويات", 420, 650, 0, 4),
    ("صابون سائل 1ل", "تنظيف", 120, 200, 19, 5), ("مسحوق غسيل 3كغ", "تنظيف", 480, 690, 19, 4),
    ("ماء جافيل 1ل", "تنظيف", 45, 80, 19, 7), ("شامبو 400مل", "تنظيف", 230, 380, 19, 4),
    ("معجون أسنان", "تنظيف", 95, 170, 19, 5), ("مناديل ورقية", "تنظيف", 60, 100, 19, 9),
]
CUSTOMERS = ["أمين ب.", "سعاد ك.", "مقهى الساحة", "كريم ع.", "مطعم البركة", "نادية م.", "رشيد ح.", "ليلى س."]


def seed(db: Session, days: int = 90) -> None:
    rng = random.Random(7)
    shop = Shop(name="سوبيرات النجمة", address="12 شارع الاستقلال، الجزائر", phone="0550 00 00 00")
    password = hash_password(PASSWORD)
    owner, manager, cashier = (
        User(shop=shop, name=name, email=f"{role}@demo.dz", role=role, password=password)
        for name, role in (("ياسين", "owner"), ("إيمان", "manager"), ("سمير", "cashier"))
    )
    db.add_all([owner, manager, cashier])
    db.flush()
    products = [
        Product(shop_id=shop.id, sku=f"613{i:07}", name=name, category=category, cost=cost * 100,
                price=price * 100, tax_rate=tax, stock=0, min_stock=popularity * 2)
        for i, (name, category, cost, price, tax, popularity) in enumerate(PRODUCTS, 1)
    ]
    customers = [Customer(shop_id=shop.id, name=n, phone=f"0550 00 00 {i:02}", balance=0)
                 for i, n in enumerate(CUSTOMERS, 1)]
    db.add_all(products + customers)
    db.flush()
    weights = [row[5] for row in PRODUCTS]
    base_cost = {p.id: p.cost for p in products}

    def restock(items, when):
        receive(db, manager, PurchaseIn(supplier=rng.choice(["موزع الشمال", "جملة الحراش", "شركة الأمل"]), lines=[
            {"product_id": p.id, "qty": weight * 24,
             "unit_cost": round(base_cost[p.id] * rng.uniform(0.96, 1.05))} for p, weight in items]), when)

    today = now().astimezone(TIMEZONE).date()
    for back in range(days, -1, -1):
        morning = datetime.combine(today - timedelta(days=back), time(7, 30), TIMEZONE)
        # Leave the last week without deliveries, so the demo has something to reorder.
        low = [(p, w) for p, w in zip(products, weights, strict=True) if p.stock < w * 8]
        if low and back > 6:
            restock(low, morning)
        weekend = morning.weekday() in (3, 4)
        growth = 1 + 0.35 * (days - back) / days
        for i in range(round(rng.uniform(14, 20) * growth * (1.35 if weekend else 1))):
            when = morning + timedelta(minutes=30 + rng.random() * 720)
            if when > now():
                continue
            picked = set(rng.choices(range(len(products)), weights, k=rng.randint(1, 6)))
            lines = [(products[n], rng.choice([1, 1, 1, 2, 2, 3])) for n in sorted(picked)]
            lines = [(p, min(q, p.stock)) for p, q in lines if p.stock]
            if not lines:
                continue
            total = sum(p.price * q for p, q in lines)
            customer = rng.choice(customers) if rng.random() < 0.15 else None
            on_credit = customer and rng.random() < 0.5
            checkout(db, rng.choice([cashier, cashier, manager]), SaleIn(
                request_id=f"seed-{back}-{i}", customer_id=customer.id if customer else None,
                paid=total // 200 * 100 if on_credit else total,
                lines=[{"product_id": p.id, "qty": q} for p, q in lines]), when)
        for customer in customers:
            evening = morning + timedelta(hours=13)
            if customer.balance > 0 and rng.random() < 0.08 and evening < now():
                pay(db, cashier, customer.id, customer.balance, "", evening)
    db.commit()


def main() -> None:
    with make_sessions(DATABASE_URL)() as db:
        if db.scalar(select(User).where(User.email == "owner@demo.dz")):
            print("The demo shop already exists.")
            return
        seed(db)
    print(f"Done. Sign in as owner@demo.dz, manager@demo.dz or cashier@demo.dz, password {PASSWORD}")


if __name__ == "__main__":
    main()
