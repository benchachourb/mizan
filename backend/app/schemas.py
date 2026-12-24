"""Validated request bodies."""
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

MAX_MONEY = 1_000_000_000  # 10 million DA: keeps line totals inside database integers
Money = Annotated[int, Field(ge=0, le=MAX_MONEY)]
Qty = Annotated[int, Field(ge=1, le=100_000)]
Role = Literal["owner", "manager", "cashier"]
Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=200,
                                         pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
Password = Annotated[str, Field(min_length=8, max_length=200)]


def text(limit: int, least: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=least, max_length=limit)]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RegisterIn(Body):
    shop_name: text(80)
    name: text(80)
    email: Email
    password: Password


class LoginIn(Body):
    email: Email
    password: Annotated[str, Field(max_length=200)]


class ShopIn(Body):
    name: text(80)
    address: text(200, 0) = ""
    phone: text(30, 0) = ""
    tax_id: text(40, 0) = ""


class UserIn(Body):
    name: text(80)
    email: Email
    password: Password
    role: Role


class UserEdit(Body):
    role: Role
    active: bool


class ProductIn(Body):
    sku: text(40)
    name: text(120)
    category: text(60)
    cost: Money
    price: Money
    tax_rate: Literal[0, 9, 19] = 19
    min_stock: Annotated[int, Field(ge=0, le=100_000)] = 0
    active: bool = True


class AdjustIn(Body):
    delta: Annotated[int, Field(ge=-100_000, le=100_000)]
    note: text(200)


class CustomerIn(Body):
    name: text(80)
    phone: text(30, 0) = ""


class PaymentIn(Body):
    amount: Annotated[int, Field(ge=1, le=MAX_MONEY)]
    note: text(200, 0) = ""


class PurchaseLineIn(Body):
    product_id: int
    qty: Qty
    unit_cost: Money


class PurchaseIn(Body):
    supplier: text(80)
    lines: Annotated[list[PurchaseLineIn], Field(min_length=1, max_length=200)]


class SaleLineIn(Body):
    product_id: int
    qty: Qty


class SaleIn(Body):
    request_id: text(64, 8)
    customer_id: int | None = None
    discount: Money = 0
    paid: Money
    lines: Annotated[list[SaleLineIn], Field(min_length=1, max_length=200)]
