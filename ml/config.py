from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
CACHE_DIR = DATA_DIR / "cache"
PROCESSED_DIR = DATA_DIR / "processed"
MODELS_DIR = BASE_DIR / "models"

REGULATIONS_CSV = DATA_DIR / "regulations_pu.csv"
PU_MANUFACTURERS_CSV = DATA_DIR / "pu_manufacturers.csv"
CIRCUITS_CSV = DATA_DIR / "circuit_metadata.csv"
DRIVER_OVERRIDES_CSV = DATA_DIR / "driver_overrides.csv"
TEAM_REBRANDS_CSV = DATA_DIR / "team_rebrands.csv"
CALENDAR_OVERRIDES_CSV = DATA_DIR / "calendar_overrides.csv"
CREDENTIALS_FILE = BASE_DIR / "f1_credentials.json"

for directory in (CACHE_DIR, PROCESSED_DIR, MODELS_DIR):
    directory.mkdir(parents=True, exist_ok=True)

DEFAULT_START_YEAR = 2018

# Corner speed regime thresholds (km/h)
SLOW_CORNER_MAX_KMH = 120.0
MEDIUM_CORNER_MAX_KMH = 200.0
FULL_THROTTLE_MIN_PCT = 95.0

# Session progression order for auto-updates
PRACTICE_SESSIONS = ["FP1", "FP2", "FP3"]
TARGET_SESSIONS = ["Q", "R"]

# Pirelli dry compound softness scale (1 = hardest C1, 6 = softest C6)
COMPOUND_BASE_MAP = {
    "HARD": 1.0,
    "MEDIUM": 2.0,
    "SOFT": 3.0,
    "INTERMEDIATE": 4.0,
    "WET": 5.0,
}
