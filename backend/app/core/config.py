import os
from pydantic_settings import BaseSettings

CORE_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(CORE_DIR)
ENV_PATH = os.environ.get("MEETSCRIBE_ENV_FILE", os.path.join(APP_DIR, ".env"))

# Dynamic default paths inside app/
DB_DIR = os.path.join(APP_DIR, "database")
DEFAULT_DB_PATH = os.path.join(DB_DIR, "meetings.db")
DEFAULT_DB_URL = f"sqlite:///{os.path.abspath(DEFAULT_DB_PATH)}"
DEFAULT_UPLOAD_DIR = os.path.join(APP_DIR, "uploads")


class Settings(BaseSettings):
    MEDIA_STORAGE: str = "filesystem"
    S3_ENDPOINT: str = ""
    S3_BUCKET: str = "meetscribe"
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_REGION: str = "us-east-1"
    INTEGRATION_KEY: str = ""
    INTEGRATION_ORIGIN: str = "http://localhost:3000"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    ZOOM_CLIENT_ID: str = ""
    ZOOM_CLIENT_SECRET: str = ""
    IMPORT_MAX_BYTES: int = 2 * 1024**3
    # Recording bot (joins online meetings as a guest)
    BOT_HEADLESS: bool = True
    BOT_MAX_CONCURRENT: int = 2
    BOT_MAX_MINUTES: int = 180
    DATABASE_URL: str = DEFAULT_DB_URL
    UPLOAD_DIR: str = DEFAULT_UPLOAD_DIR
    OPENAI_API_KEY: str = ""
    TRANSCRIBE_MODEL: str = "gpt-transcribe"
    # Used only for meetings uploaded with "detect speakers". It takes no prompt.
    DIARIZE_MODEL: str = "gpt-4o-transcribe-diarize"
    LLM_MODEL: str = "gpt-6.2-sol"
    CHUNK_SECONDS: int = 60
    MAX_UPLOAD_BYTES: int = 24 * 1024 * 1024  # OpenAI limit is 25 MB per request
    TRANSCRIBE_WORKERS: int = 4
    PROJECT_NAME: str = "Arabic Meeting Transcriptor"
    PROJECT_VERSION: str = "3.0.0"

    # "production" refuses to start with the default JWT secret or admin password.
    APP_ENV: str = "development"

    # "all": every user sees every meeting. "own": members only see meetings they
    # uploaded (admins and managers still see all).
    MEETING_VISIBILITY: str = "own"

    # Auth
    JWT_SECRET: str = "change-me-in-production"
    JWT_EXPIRE_HOURS: int = 24 * 7
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "admin123"

    # Translation
    TRANSLATE_CHUNK_CHARS: int = 3000

    # Transcript quality
    # Company terms and names, comma separated, written the way they should appear
    # (e.g. "Odoo, Samanco, settlement, VAT"). Used in the transcription prompt and
    # by the LLM correction pass.
    TRANSCRIBE_GLOSSARY: str = ""
    # Drop other-language lines (e.g. invented Spanish) and repetition loops.
    TRANSCRIPT_FILTER: bool = True
    # Extra LLM pass that rewrites English words written in Arabic letters
    # (الفيدباك -> feedback). One more LLM request per ~3000 characters.
    TRANSCRIPT_LLM_CORRECTION: bool = True
    # Transcription price in USD per audio minute, from your OpenAI pricing page.
    # 0 = not set: the cost then only shows if Langfuse has a price for the model.
    TRANSCRIBE_PRICE_PER_MINUTE: float = 0.0
    # LLM prices in USD per 1 million tokens (0 = not set; the dashboard then shows
    # token counts without a cost instead of a made-up number).
    LLM_PRICE_INPUT_PER_1M: float = 0.0
    LLM_PRICE_OUTPUT_PER_1M: float = 0.0

    # Splitting audio for transcription.
    # "silence": cut at pauses so every line gets its real start time (needs ffmpeg).
    # "fixed": cut every CHUNK_SECONDS (old behaviour, one time per minute).
    SPLIT_MODE: str = "silence"
    MIN_PIECE_SECONDS: float = 4.0     # shorter speech is merged with its neighbour
    MAX_PIECE_SECONDS: float = 25.0    # longer speech is cut at a pause (or hard cut)
    SILENCE_NOISE_DB: int = -35        # quieter than this counts as silence
    SILENCE_MIN_SECONDS: float = 0.4   # a pause must last this long to split there

    # Langfuse observability (leave empty to disable)
    LANGFUSE_PUBLIC_KEY: str = ""
    LANGFUSE_SECRET_KEY: str = ""
    LANGFUSE_HOST: str = "https://cloud.langfuse.com"

    # Odoo defaults (can be overridden from the Settings page in the UI)
    ODOO_URL: str = ""
    ODOO_DB: str = ""
    ODOO_USERNAME: str = ""
    ODOO_API_KEY: str = ""

    class Config:
        env_file = ENV_PATH
        env_file_encoding = "utf-8"


settings = Settings()

DEFAULT_JWT_SECRET = "change-me-in-production"
DEFAULT_ADMIN_PASSWORD = "admin123"


def insecure_defaults(current: Settings) -> list[str]:
    """Names of security settings still at their shipped default values."""
    problems = []
    if current.JWT_SECRET == DEFAULT_JWT_SECRET:
        problems.append("JWT_SECRET")
    if current.ADMIN_PASSWORD == DEFAULT_ADMIN_PASSWORD:
        problems.append("ADMIN_PASSWORD")
    return problems


def check_security(current: Settings) -> None:
    """Fail fast in production, warn in development."""
    if current.MEDIA_STORAGE not in ("filesystem", "s3"):
        raise RuntimeError("MEDIA_STORAGE must be filesystem or s3")
    if current.MEDIA_STORAGE == "s3" and not all((
        current.S3_BUCKET, current.S3_ENDPOINT, current.S3_ACCESS_KEY, current.S3_SECRET_KEY
    )):
        raise RuntimeError("Missing private object storage settings")
    if current.INTEGRATION_KEY:
        from cryptography.fernet import Fernet
        Fernet(current.INTEGRATION_KEY)
        if current.APP_ENV.lower() == "production" and not current.INTEGRATION_ORIGIN.startswith("https://"):
            raise RuntimeError("Production OAuth requires an HTTPS frontend origin")
    problems = insecure_defaults(current)
    if not problems:
        return
    message = f"{', '.join(problems)} still at the default value; set them in backend/app/.env"
    if current.APP_ENV.lower() == "production":
        raise RuntimeError("Refusing to start in production: " + message)
    import logging
    logging.getLogger(__name__).warning("SECURITY: %s (fine for local development only)", message)
