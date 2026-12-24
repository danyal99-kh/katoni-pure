#!/bin/sh
set -e

if [ "${SKIP_ENTRYPOINT_SETUP:-false}" != "true" ]; then
  if [ "$(printf '%s' "${RUN_MIGRATIONS:-true}" | tr '[:upper:]' '[:lower:]')" = "true" ]; then
    echo "Running database migrations..."
    python manage.py migrate --noinput
  else
    echo "Skipping database migrations (RUN_MIGRATIONS is not true)."
  fi

  echo "Collecting static files..."
  mkdir -p /app/staticfiles /app/media /app/private_media
  python manage.py collectstatic --noinput

  if [ "$(printf '%s' "${CREATE_SUPERUSER:-false}" | tr '[:upper:]' '[:lower:]')" = "true" ]; then
    echo "Checking whether the initial superuser must be created..."
    python manage.py shell <<'PY'
import os
import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

User = get_user_model()

if User.objects.filter(is_superuser=True).exists():
    print("Superuser already exists; skipping creation (existing account left unchanged).")
else:
    digits = str.maketrans(
        "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
        "01234567890123456789",
    )
    raw_mobile = os.environ.get("ADMIN_MOBILE") or ""
    mobile = str(raw_mobile).translate(digits)
    mobile = re.sub(r"[\s\-().]+", "", mobile)
    if mobile.startswith("+98"):
        mobile = "0" + mobile[3:]
    elif mobile.startswith("0098"):
        mobile = "0" + mobile[4:]
    elif mobile.startswith("98") and len(mobile) == 12:
        mobile = "0" + mobile[2:]

    if not re.fullmatch(r"09\d{9}", mobile):
        raise RuntimeError(
            "ADMIN_MOBILE must be a valid Iranian mobile number (09XXXXXXXXX) when CREATE_SUPERUSER=true."
        )

    password = os.environ.get("ADMIN_PASSWORD") or ""
    if not password:
        raise RuntimeError("ADMIN_PASSWORD must be set when CREATE_SUPERUSER=true.")
    if "CHANGE_ME" in password.upper():
        raise RuntimeError(
            "ADMIN_PASSWORD still contains the CHANGE_ME placeholder; replace it before enabling CREATE_SUPERUSER."
        )
    if len(password) < 12:
        raise RuntimeError(
            "ADMIN_PASSWORD must be at least 12 characters long when CREATE_SUPERUSER=true."
        )
    try:
        validate_password(password)
    except ValidationError as exc:
        raise RuntimeError(
            "ADMIN_PASSWORD is too weak: " + " ".join(exc.messages)
        )

    email = (os.environ.get("ADMIN_EMAIL") or "").strip()

    User.objects.create_superuser(
        mobile=mobile,
        email=email,
        password=password,
        first_name="مدیر",
        last_name="کاتونی پیور",
    )
    print("Superuser created successfully.")
PY
  fi
fi

exec "$@"
