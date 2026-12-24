"""
Django settings for KATONI PURE.

The internal Python package is intentionally kept as ``farvin`` for backwards
compatibility with existing imports, migrations and deployment tooling.
"""

import sys
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote

import dj_database_url
import environ
from django.core.exceptions import ImproperlyConfigured

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Environment variables
env = environ.Env(
    DEBUG=(bool, False),
)
environ.Env.read_env(BASE_DIR / ".env")

DEBUG = env.bool("DEBUG", default=False)
TESTING = "test" in sys.argv or "pytest" in sys.argv

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = env("SECRET_KEY", default="")
_INSECURE_KEYS = {"", "change-me-in-production", "unsafe-dev-secret-key", "dev-secret-key"}
if not SECRET_KEY:
    if DEBUG or TESTING:
        SECRET_KEY = "django-insecure-local-development-only-change-me"
    else:
        raise ImproperlyConfigured("SECRET_KEY must be set in production.")
if not DEBUG and not TESTING and (
    SECRET_KEY in _INSECURE_KEYS
    or SECRET_KEY.startswith("django-insecure-")
    or len(SECRET_KEY) < 32
    or "CHANGE_ME" in SECRET_KEY.upper()
):
    raise ImproperlyConfigured(
        "SECRET_KEY must be a strong random value (at least 32 characters) in production."
    )


def _clean_allowed_hosts(values):
    cleaned = []
    for value in values:
        host = str(value or "").strip()
        if not host:
            continue
        if "://" in host or "/" in host:
            raise ImproperlyConfigured(
                "ALLOWED_HOSTS entries must be hostnames/IPs only (no scheme or path)."
            )
        if host == "*" and not DEBUG and not TESTING:
            raise ImproperlyConfigured(
                "Wildcard ALLOWED_HOSTS is not allowed in production."
            )
        if host not in cleaned:
            cleaned.append(host)
    return cleaned


_allowed_hosts_env = _clean_allowed_hosts(env.list("ALLOWED_HOSTS", default=[]))
if not DEBUG and not TESTING and not _allowed_hosts_env:
    raise ImproperlyConfigured("ALLOWED_HOSTS must be set in production.")

ALLOWED_HOSTS = list(_allowed_hosts_env) or ["localhost", "127.0.0.1"]
# Internal Docker service names are used by health checks / server-side calls.
for _h in ("localhost", "127.0.0.1", "backend", "nginx"):
    if _h not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(_h)

# Application definition

DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sitemaps",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    "channels",
    "django_q",
]

LOCAL_APPS = [
    "apps.core",
    "apps.accounts",
    "apps.catalog",
    "apps.orders",
    "apps.payments",
    "apps.discounts",
    "apps.banners",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "django_ratelimit.middleware.RatelimitMiddleware",
]

ROOT_URLCONF = "farvin.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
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

WSGI_APPLICATION = "farvin.wsgi.application"
ASGI_APPLICATION = "farvin.asgi.application"

# Database
# Prefer DATABASE_URL when explicitly provided; otherwise build the PostgreSQL
# connection from POSTGRES_* variables. No shared development credentials are
# used in production.
def _build_database_config():
    if TESTING and not env.bool("USE_POSTGRES_FOR_TESTS", default=False):
        return {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": env("SQLITE_PATH", default=str(BASE_DIR / "db.sqlite3")),
        }

    database_url = env("DATABASE_URL", default="")
    if database_url:
        if not DEBUG and not TESTING and "CHANGE_ME" in database_url.upper():
            raise ImproperlyConfigured(
                "DATABASE_URL still contains the CHANGE_ME placeholder; set real credentials in production."
            )
        return dj_database_url.parse(
            database_url,
            conn_max_age=600,
            conn_health_checks=True,
        )

    pg_db = env("POSTGRES_DB", default="")
    pg_user = env("POSTGRES_USER", default="")
    pg_password = env("POSTGRES_PASSWORD", default="")
    if pg_db and pg_user and pg_password:
        if not DEBUG and not TESTING and "CHANGE_ME" in pg_password.upper():
            raise ImproperlyConfigured(
                "POSTGRES_PASSWORD still contains the CHANGE_ME placeholder; set a strong database password in production."
            )
        return {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": pg_db,
            "USER": pg_user,
            "PASSWORD": pg_password,
            "HOST": env("POSTGRES_HOST", default="db"),
            "PORT": env.int("POSTGRES_PORT", default=5432),
            "CONN_MAX_AGE": 600,
            "CONN_HEALTH_CHECKS": True,
        }

    if DEBUG:
        return {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": env("SQLITE_PATH", default=str(BASE_DIR / "db.sqlite3")),
        }

    raise ImproperlyConfigured(
        "PostgreSQL configuration is required: set DATABASE_URL or "
        "POSTGRES_DB, POSTGRES_USER and POSTGRES_PASSWORD."
    )


DATABASES = {"default": _build_database_config()}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {
            "min_length": 8,
        },
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# Internationalization
LANGUAGE_CODE = "fa-ir"
TIME_ZONE = "Asia/Tehran"
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
# Private storage for sensitive uploads (card-to-card receipts). Never mounted
# under the public Nginx /media/ location.
PRIVATE_MEDIA_ROOT = Path(env("PRIVATE_MEDIA_ROOT", default=str(BASE_DIR / "private_media")))

# Default primary key field type
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Custom user model
AUTH_USER_MODEL = "accounts.User"

# REST Framework
REST_FRAMEWORK = {
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticatedOrReadOnly",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.custom_exception_handler",
    "DEFAULT_THROTTLE_RATES": {
        "auth": "20/min",
        "order": "20/min",
        "payment": "30/min",
        "discount": "30/min",
        "favorite": "120/min",
        "card_payment": "30/min",
    },
}

# تست‌ها: محدودیت نرخ را بالا می‌بریم تا مجموعه تست‌ها به هم برخورد نکنند.
if TESTING:
    REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {
        "auth": "100000/min",
        "order": "100000/min",
        "payment": "100000/min",
        "discount": "100000/min",
        "favorite": "100000/min",
        "card_payment": "100000/min",
    }

# Redis (cache, Channels, Django Q)
REDIS_HOST = env("REDIS_HOST", default="redis")
REDIS_PORT = env.int("REDIS_PORT", default=6379)
REDIS_PASSWORD = env("REDIS_PASSWORD", default="")


def _redis_url(db_index: int) -> str:
    auth = f":{quote(REDIS_PASSWORD, safe='')}@" if REDIS_PASSWORD else ""
    return f"redis://{auth}{REDIS_HOST}:{REDIS_PORT}/{db_index}"


if TESTING:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": _redis_url(env.int("REDIS_CACHE_DB", default=1)),
        }
    }

# CORS
if DEBUG:
    CORS_ALLOW_ALL_ORIGINS = True
else:
    CORS_ALLOW_ALL_ORIGINS = False
    CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True

# CSRF Trusted Origins
if DEBUG or TESTING:
    _default_csrf = [
        "http://localhost:3000",
        "http://localhost:8000",
        "http://localhost:8080",
    ]
else:
    _default_csrf = []


def _clean_csrf_origins(values):
    cleaned = []
    for value in values:
        origin = str(value or "").strip().rstrip("/")
        if not origin:
            continue
        if not origin.startswith(("http://", "https://")):
            raise ImproperlyConfigured(
                "CSRF_TRUSTED_ORIGINS entries must include the scheme "
                "(for example http://213.176.21.199 or https://katoni-pure.ir)."
            )
        if origin not in cleaned:
            cleaned.append(origin)
    return cleaned


CSRF_TRUSTED_ORIGINS = _clean_csrf_origins(
    env.list("CSRF_TRUSTED_ORIGINS", default=_default_csrf)
)
if not DEBUG and not TESTING and not CSRF_TRUSTED_ORIGINS:
    raise ImproperlyConfigured(
        "CSRF_TRUSTED_ORIGINS must be set in production (for example http://213.176.21.199)."
    )

# Spectacular (API Docs)
SPECTACULAR_SETTINGS = {
    "TITLE": "KATONI PURE API",
    "DESCRIPTION": "فروشگاه اینترنتی کفش ورزشی KATONI PURE — API مستند",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SWAGGER_UI_SETTINGS": {
        "deepLinking": True,
        "persistAuthorization": True,
    },
    "ENUM_NAME_OVERRIDES": {
        "ProductStatusEnum": "apps.catalog.models.Product.STATUS_CHOICES",
        "OrderStatusEnum": "apps.orders.models.Order.STATUS_CHOICES",
        "PaymentStatusEnum": "apps.orders.models.Order.PAYMENT_STATUS_CHOICES",
    },
}

# Channels (WebSocket / Realtime)
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [
                {
                    "address": _redis_url(env.int("REDIS_CHANNEL_DB", default=2)),
                }
            ],
        },
    },
}

# Django Q (background tasks)
Q_CLUSTER = {
    "name": "katoni_pure",
    "workers": env.int("Q_WORKERS", default=4),
    "timeout": 90,
    "retry": 120,
    "queue_limit": 50,
    "bulk": 10,
    "orm": "default",
    "redis": _redis_url(env.int("REDIS_Q_DB", default=0)),
}

# Security
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Internal container health checks use plain HTTP on 127.0.0.1.
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]

if not DEBUG:
    SESSION_COOKIE_SECURE = env.bool("SESSION_COOKIE_SECURE", default=True)
    CSRF_COOKIE_SECURE = env.bool("CSRF_COOKIE_SECURE", default=True)
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
    SECURE_BROWSER_XSS_FILTER = True
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31536000)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool(
        "SECURE_HSTS_INCLUDE_SUBDOMAINS", default=True
    )
    SECURE_HSTS_PRELOAD = env.bool("SECURE_HSTS_PRELOAD", default=True)
    if TESTING:
        SESSION_COOKIE_SECURE = False
        CSRF_COOKIE_SECURE = False
        SECURE_SSL_REDIRECT = False
else:
    SESSION_COOKIE_SECURE = env.bool("SESSION_COOKIE_SECURE", default=False)
    CSRF_COOKIE_SECURE = env.bool("CSRF_COOKIE_SECURE", default=False)
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=False)

# Payment gateway configuration (real gateway only; no fake success)
PAYMENT_PROVIDER = env("PAYMENT_PROVIDER", default="")
PAYMENT_MERCHANT_ID = env("PAYMENT_MERCHANT_ID", default=env("MERCHANT_ID", default=""))
_default_payment_callback = (
    "http://localhost:8000/api/payments/callback/" if DEBUG else ""
)
_default_payment_return = (
    "http://localhost:3000/payment/result" if DEBUG else ""
)
PAYMENT_CALLBACK_URL = env(
    "PAYMENT_CALLBACK_URL",
    default=env("CALLBACK_URL", default=_default_payment_callback),
)
PAYMENT_RETURN_URL = env(
    "PAYMENT_RETURN_URL",
    default=env("RETURN_URL", default=_default_payment_return),
)
ZARINPAL_REQUEST_URL = env(
    "ZARINPAL_REQUEST_URL",
    default="https://payment.zarinpal.com/pg/v4/payment/request.json",
)
ZARINPAL_VERIFY_URL = env(
    "ZARINPAL_VERIFY_URL",
    default="https://payment.zarinpal.com/pg/v4/payment/verify.json",
)
ZARINPAL_START_PAY_URL = env(
    "ZARINPAL_START_PAY_URL",
    default="https://payment.zarinpal.com/pg/StartPay/",
)
ORDER_RESERVATION_MINUTES = env.int("ORDER_RESERVATION_MINUTES", default=30)

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=2),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": False,
    "UPDATE_LAST_LOGIN": False,
}
