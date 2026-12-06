import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(os.environ.get("KANSHAN_ROOT", Path(__file__).resolve().parents[1])).resolve()
load_dotenv(ROOT / ".env")
DB_PATH = Path(os.environ.get("KANSHAN_DB", ROOT / "data" / "companion.sqlite3"))
IDLE_SECONDS = max(5, int(os.getenv("IDLE_SECONDS", "900")))
RISK_WORDS = ("摔倒","跌倒","起不来","胸口痛","胸闷","喘不上气","救命","头晕站不稳","着火","煤气味")
MODEL_KEY = os.getenv("LLM_API_KEY", "").strip()
MODEL = os.getenv("LLM_MODEL", "").strip()
BASE_URL = os.getenv("LLM_BASE_URL") or None
SPEECH_SERVICE_URL = os.getenv("SPEECH_SERVICE_URL", "").strip() or os.getenv("COSYVOICE_URL", "").strip()
SPEECH_SERVICE_TOKEN = os.getenv("SPEECH_SERVICE_TOKEN", "").strip()

