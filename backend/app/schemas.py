"""Validated request bodies."""
import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

MAX_MONEY = 1_000_000_000  # 10 million DA: keeps line totals inside database integers
Money = Annotated[int, Field(ge=0, le=MAX_MONEY)]
Qty = Annotated[int, Field(ge=1, le=100_000)]
Role = Literal["owner", "manager", "cashier"]


def login_name(value: object) -> object:
    """People sign in with an email or a phone number. One phone always gives one spelling:
    0555 12 34 56, +213 555 12 34 56 and ٠٥٥٥١٢٣٤٥٦ are the same account."""
    if not isinstance(value, str):
        return value
    phone = re.sub(r"[\s.()\-]", "", value)
    if re.fullmatch(r"\+?\d+", phone):
        phone = "".join(str(int(c)) if c.isdigit() else c for c in phone)
        return re.sub(r"^(?:\+|00)213(?:0)?", "0", phone)
    return value


Login = Annotated[str, BeforeValidator(login_name),
                  StringConstraints(strip_whitespace=True, to_lower=True, max_length=200,
                                    pattern=r"^([^@\s]+@[^@\s]+\.[^@\s]+|\+?[0-9]{9,15})$")]
Password = Annotated[str, Field(min_length=8, max_length=200)]


def text(limit: int, least: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=least, max_length=limit)]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=200,
                                         pattern=r"^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")]


class RegisterIn(Body):
    shop_name: text(80)
    name: text(80, 0) = ""  # the shop's name when left out
    email: Login
    password: Password
    recovery: Email | Literal[""] = ""  # where a code goes when the password is forgotten


class ForgotIn(Body):
    email: Login


class ResetIn(Body):
    email: Login
    code: Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]
    password: Password


class RecoveryIn(Body):
    email: Email
    password: Annotated[str, Field(max_length=200)]


class LoginIn(Body):
    email: Login
    password: Annotated[str, Field(max_length=200)]


class ShopIn(Body):
    name: text(80)
    address: text(200, 0) = ""
    phone: text(30, 0) = ""
    tax_id: text(40, 0) = ""


class UserIn(Body):
    name: text(80)
    email: Login
    password: Password
    role: Role


class UserEdit(Body):
    role: Role
    active: bool
    password: Password | None = None  # a new one, when the member forgot theirs


class ProductIn(Body):
    """Only the name and the price are needed. Everything else can wait."""
    sku: text(40, 0) = ""  # a number is chosen when left out
    name: text(120)
    category: text(60, 0) = ""
    cost: Money = 0
    price: Money
    tax_rate: Literal[0, 9, 19] = 0
    min_stock: Annotated[int, Field(ge=0, le=100_000)] = 0
    active: bool = True


class NewProductIn(ProductIn):
    stock: Annotated[int, Field(ge=0, le=100_000)] = 0  # how many are on the shelf now


class AdjustIn(Body):
    delta: Annotated[int, Field(ge=-100_000, le=100_000)]
    note: text(200)


class CustomerIn(Body):
    name: text(80)
    phone: text(30, 0) = ""


class PaymentIn(Body):  # also an old debt copied from a paper notebook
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
