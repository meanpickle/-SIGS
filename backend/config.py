import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(os.environ.get("KANSHAN_ROOT", Path(__file__).resolve().parents[1])).resolve()
load_dotenv(ROOT / ".env")
DB_PATH = Path(os.environ.get("KANSHAN_DB", ROOT / "data" / "companion.sqlite3"))
IDLE_SECONDS = max(5, int(os.getenv("IDLE_SECONDS", "900")))
RISK_WORDS = ("摔倒","跌倒","起不来","胸口痛","胸闷","喘不上气","救命","头晕站不稳","着火","煤气味")

# Zhihu's open platform serves an OpenAI-compatible chat endpoint. It is the
# default brain when present, so an Access Secret alone is enough to start.
COSYVOICE_URL = os.getenv("COSYVOICE_URL", "").strip()
COSYVOICE_TOKEN = os.getenv("COSYVOICE_TOKEN", "").strip()

ZHIHU_BASE = "https://developer.zhihu.com/v1"
ZHIHU_SECRET = os.getenv("ZHIHU_ACCESS_SECRET", "").strip()

MODEL_KEY = os.getenv("LLM_API_KEY", "").strip()
MODEL = os.getenv("LLM_MODEL", "").strip()
BASE_URL = (os.getenv("LLM_BASE_URL") or "").strip() or None

if not BASE_URL and ZHIHU_SECRET:
    BASE_URL = ZHIHU_BASE
    MODEL = MODEL or "zhida-fast-1p5"
if BASE_URL and "developer.zhihu.com" in BASE_URL.lower():
    # The secret stays server-side and doubles as the Bearer token.
    MODEL_KEY = MODEL_KEY or ZHIHU_SECRET

PROVIDER = "zhihu" if BASE_URL and "developer.zhihu.com" in BASE_URL.lower() else "generic" if BASE_URL else "none"

# A self-hosted gateway on the same machine answers without any key.
MODEL_READY = bool(MODEL and (MODEL_KEY or BASE_URL))

def _number(name, default, low, high):
    try:
        value = float(os.getenv(name, "").strip() or default)
    except ValueError:
        value = default
    return min(max(value, low), high)

MODEL_TIMEOUT = _number("LLM_TIMEOUT", 45, 5, 300)
MODEL_RETRIES = int(_number("LLM_MAX_RETRIES", 1, 0, 5))
# Thinking models bill reasoning tokens against this cap, so leave headroom.
MODEL_MAX_TOKENS = int(_number("LLM_MAX_TOKENS", 1200, 64, 8192))
MODEL_TEMPERATURE = _number("LLM_TEMPERATURE", 0.6, 0, 2)

# Zhida accepts only model/messages/stream, so tools are never offered to it.
if PROVIDER == "zhihu":
    MODEL_TOOLS = False
else:
    MODEL_TOOLS = os.getenv("LLM_TOOLS", "auto").strip().lower() not in ("off", "0", "false", "no")
# The free tier allows two answers a day. Answer once, reuse, then spend carefully.
CHAT_DAILY_LIMIT = int(_number("ZHIHU_CHAT_DAILY_LIMIT", 2, 0, 1000))
# A hard ceiling on real model calls per day, for every provider. Billed by the
# call, not by tokens, so a runaway conversation cannot drain the balance.
SPEND_CAP = int(_number("LLM_DAILY_CALLS", 60, 0, 10000))
CACHE_TTL = int(_number("LLM_CACHE_TTL", 604800, 0, 2592000))
