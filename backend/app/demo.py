"""Public demo mode (DEMO=1).

It runs inside the visitor's browser, see frontend/src/browser/. Every start copies the database to a
temporary file and moves the dates of the sample shop (the first one) up to today, so visitors always
find recent sales. Shops that visitors opened themselves keep their real dates.
"""
import shutil
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

from .config import TIMEZONE
from .main import make_sessions
from .models import now
from .seed import seed

BUNDLED = Path(__file__).parents[1] / "demo.db"
DATED = ("sales", "stock_moves", "ledger", "purchases", "audit")


def build(path: Path = BUNDLED, days: int = 90) -> None:
    path.unlink(missing_ok=True)
    sessions = make_sessions(f"sqlite:///{path}")
    with sessions() as db:
        seed(db, days)
    sessions.kw["bind"].dispose()
    with closing(sqlite3.connect(path)) as con:
        con.execute("PRAGMA journal_mode=DELETE")  # one plain file, readable from a read-only folder


def prepare(source: Path = BUNDLED) -> str:
    """Return the address of a fresh, up-to-date copy."""
    copy = Path(tempfile.mkdtemp(prefix="mizan-")) / "demo.db"
    shutil.copyfile(source, copy)
    with closing(sqlite3.connect(copy)) as con, con:
        (newest,) = con.execute("SELECT MAX(created) FROM sales WHERE shop_id = 1").fetchone()
        last = datetime.fromisoformat(newest + "+00:00")
        days = (now().astimezone(TIMEZONE).date() - last.astimezone(TIMEZONE).date()).days
        if last + timedelta(days=days) > now():  # started earlier in the day than the last sale
            days -= 1
        for table in DATED:
            con.execute(f"UPDATE {table} SET created = date(substr(created, 1, 10), ?) || substr(created, 11) "
                        "WHERE shop_id = 1", (f"{days:+} days",))
        con.execute("UPDATE sales SET day = date(day, ?) WHERE shop_id = 1", (f"{days:+} days",))
    return f"sqlite:///{copy}"


if __name__ == "__main__":
    build()
