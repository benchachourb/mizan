import os
from zoneinfo import ZoneInfo

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///mizan.db")
TIMEZONE = ZoneInfo(os.getenv("APP_TIMEZONE", "Africa/Algiers"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"  # set to 1 behind HTTPS
ALLOW_SIGNUP = os.getenv("ALLOW_SIGNUP", "1") == "1"
