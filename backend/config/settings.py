"""Uy CRM — Django sozlamalari. Hamma maxfiy qiymatlar muhit o'zgaruvchilaridan olinadi."""
import os
from datetime import timedelta
from pathlib import Path

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).lower() in {"1", "true", "yes"}


DEBUG = env_bool("DJANGO_DEBUG", True)
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise RuntimeError("DJANGO_SECRET_KEY muhit o'zgaruvchisi berilmagan.")
    SECRET_KEY = "dev-only-insecure-key-change-me-before-production"
ALLOWED_HOSTS = [h for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h]


def env_list(name: str) -> list[str]:
    return [v.strip() for v in os.environ.get(name, "").split(",") if v.strip()]


# ---------- HTTPS va xavfsizlik (prod: nginx orqasida, DJANGO_DEBUG=0) ----------
# nginx HTTPS'ni tugatadi va X-Forwarded-Proto yuboradi; Django so'rovni xavfsiz deb biladi.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https") if env_bool("DJANGO_BEHIND_PROXY", not DEBUG) else None
SECURE_SSL_REDIRECT = env_bool("DJANGO_SSL_REDIRECT", False)  # odatda nginx o'zi 80 -> 443 qiladi
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = not DEBUG
SECURE_HSTS_SECONDS = int(os.environ.get("DJANGO_HSTS_SECONDS", 0 if DEBUG else 31536000))
SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("DJANGO_HSTS_SUBDOMAINS", False)
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS")  # masalan https://crm.example.uz (admin uchun)
# Proksi soni: login cheklovi mijozning haqiqiy IP'sini X-Forwarded-For dan oladi (nginx — 1).
NUM_PROXIES = int(os.environ.get("DJANGO_NUM_PROXIES", 0 if DEBUG else 1))
# /admin/ va API hujjati: prod'da o'chirib qo'yish mumkin (DJANGO_ADMIN=0, DJANGO_API_DOCS=0)
ADMIN_ENABLED = env_bool("DJANGO_ADMIN", True)
API_DOCS_PUBLIC = env_bool("DJANGO_API_DOCS", DEBUG)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    # uchinchi tomon
    "rest_framework",
    "rest_framework_simplejwt",
    "django_filters",
    "drf_spectacular",
    # loyiha
    "apps.common",
    "apps.accounts",
    "apps.configurator",
    "apps.crm",
    "apps.activity",
    "apps.meetings",
    "apps.realty",
    "apps.automation",
    "apps.integrations",
    "apps.telephony",
    "apps.dashboard",
    "apps.contracts",
    "apps.reports",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": dj_database_url.config(
        default="postgres://uycrm:uycrm@localhost:5432/uycrm",
        conn_max_age=60,
    )
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "uz"
TIME_ZONE = "Asia/Tashkent"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
# Fayllar hozircha lokal diskda; serverda S3 turidagi saqlashga o'tkaziladi (django-storages).
# Ochiq URL orqali berilmaydi: faqat /api/notes/{id}/file/ — ruxsat tekshirilgandan keyin.
MEDIA_URL = "media/"
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", BASE_DIR / "media"))
NOTE_MAX_UPLOAD_MB = 20
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_THROTTLE_RATES": {
        "lead_form": os.environ.get("LEAD_FORM_RATE", "20/min"),
        "lead_form_rows": os.environ.get("LEAD_FORM_ROWS_RATE", "30/min"),  # Sheets: har so'rov — 100 qatorgacha
        # login: bitta IP'dan va bitta login nomiga — parolni terib topishga qarshi
        "login_ip": os.environ.get("LOGIN_IP_RATE", "10/min"),
        "login_user": os.environ.get("LOGIN_USER_RATE", "20/hour"),
    },
    "NUM_PROXIES": NUM_PROXIES,
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.environ.get("JWT_ACCESS_MINUTES", 60))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(os.environ.get("JWT_REFRESH_DAYS", 7))),
    "UPDATE_LAST_LOGIN": True,
}

SPECTACULAR_SETTINGS = {
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny" if API_DOCS_PUBLIC
                          else "rest_framework.permissions.IsAuthenticated"],
    "TITLE": "Uy CRM API",
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "StageKindEnum": "apps.configurator.models.StageKind",
        "ReferenceKindEnum": "apps.configurator.models.ReferenceKind",
        "UnitStatusEnum": "apps.realty.models.UnitStatus",
        "DealStatusEnum": "apps.realty.models.DealStatus",
        "CallStatusEnum": "apps.telephony.models.CallStatus",
        "ContractStatusEnum": "apps.contracts.models.ContractStatus",
        "PaymentStatusEnum": "apps.contracts.models.PaymentStatus",
        "CurrencyEnum": "apps.realty.models.Currency",
    },
}

# ---------- Kesh va Celery (fon vazifalari) ----------
# REDIS_URL berilmasa vazifalar shu jarayonning o'zida bajariladi (lokal ishlab chiqish, testlar).
REDIS_URL = os.environ.get("REDIS_URL", "")
# Login/forma cheklovlari keshda sanaladi: bir nechta gunicorn worker bo'lsa umumiy (Redis) kesh shart.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}} if REDIS_URL \
    else {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
CELERY_BROKER_URL = REDIS_URL or "memory://"
CELERY_TASK_ALWAYS_EAGER = env_bool("CELERY_EAGER", not REDIS_URL)
CELERY_TASK_IGNORE_RESULT = True
CELERY_TIMEZONE = TIME_ZONE
CELERY_BEAT_SCHEDULE = {
    "distribute-waiting-leads": {"task": "apps.automation.tasks.distribute_waiting_leads", "schedule": 120},
    "remind-due-tasks": {"task": "apps.automation.tasks.remind_due_tasks", "schedule": 60},
    "escalate-overdue-tasks": {"task": "apps.automation.tasks.escalate_overdue_tasks", "schedule": 120},
    "remind-meetings": {"task": "apps.automation.tasks.remind_meetings", "schedule": 120},
    "expire-bookings": {"task": "apps.automation.tasks.expire_bookings", "schedule": 300},
    "report-stale-leads": {"task": "apps.automation.tasks.report_stale_leads", "schedule": 6 * 3600},
    "payment-reminders": {"task": "apps.contracts.tasks.payment_reminders", "schedule": 3600},
    "daily-report": {"task": "apps.dashboard.tasks.daily_report", "schedule": 600},
}

# ---------- Integratsiyalar (maxfiy qiymatlar faqat muhitdan) ----------
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_BOT_USERNAME = os.environ.get("TELEGRAM_BOT_USERNAME", "").strip().lstrip("@")  # "@bot" ham bo'lsa ishlasin
TELEGRAM_WEBHOOK_SECRET = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")
META_APP_SECRET = os.environ.get("META_APP_SECRET", "")
META_VERIFY_TOKEN = os.environ.get("META_VERIFY_TOKEN", "")
META_GRAPH_VERSION = os.environ.get("META_GRAPH_VERSION", "v21.0")
# onlinePBX: domen (masalan company.onpbx.ru), API kalit, webhook manzilidagi maxfiy token
ONLINEPBX_DOMAIN = os.environ.get("ONLINEPBX_DOMAIN", "")
ONLINEPBX_API_KEY = os.environ.get("ONLINEPBX_API_KEY", "")
ONLINEPBX_WEBHOOK_TOKEN = os.environ.get("ONLINEPBX_WEBHOOK_TOKEN", "")


# ---------- Loglar: konteynerda stdout'ga (docker logs / log aylanishi docker'da) ----------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": os.environ.get("LOG_LEVEL", "INFO")},
    "loggers": {"django.request": {"level": "ERROR"}},
}
