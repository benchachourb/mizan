import os
from zoneinfo import ZoneInfo


def database_url(url: str) -> str:
    """Hosts hand out postgres:// or postgresql:// addresses; SQLAlchemy needs the driver's name."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


DATABASE_URL = database_url(os.getenv("DATABASE_URL", "sqlite:///mizan.db"))
TIMEZONE = ZoneInfo(os.getenv("APP_TIMEZONE", "Africa/Algiers"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"  # set to 1 behind HTTPS
DEMO = os.getenv("DEMO", "0") == "1"  # public showcase, see demo.py
# Visitors of the demo can always open their own trial shop.
ALLOW_SIGNUP = DEMO or os.getenv("ALLOW_SIGNUP", "1") == "1"
# Visitors can look around a sample shop of their own, see visits.py. Set by index.py on Vercel.
VISITS = not DEMO and os.getenv("SAMPLE_VISITS", "0") == "1"
# For forgotten passwords, see recovery.py. With Gmail: an address with 2-step verification and an app password.
SMTP_USER = os.getenv("SMTP_USER", "").strip()
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "465"))
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
if SMTP_HOST == "smtp.gmail.com":
    SMTP_PASSWORD = "".join(SMTP_PASSWORD.split())  # Google shows it in four groups
MAIL_FROM = os.getenv("MAIL_FROM", "") or f"Mizan <{SMTP_USER}>"
CAN_MAIL = bool(not DEMO and SMTP_USER and SMTP_PASSWORD)
