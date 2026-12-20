#!/bin/sh
set -e

if [ "${SKIP_ENTRYPOINT_SETUP:-false}" != "true" ]; then
  echo "Running database migrations..."
  python manage.py migrate --noinput

  echo "Collecting static files..."
  mkdir -p /app/staticfiles /app/media
  python manage.py collectstatic --noinput

  if [ "${CREATE_SUPERUSER:-false}" = "true" ]; then
    echo "Creating superuser if not exists..."
    python manage.py shell <<'PY'
import os
from django.contrib.auth import get_user_model

User = get_user_model()

mobile = os.environ.get("ADMIN_MOBILE") or ""
email = os.environ.get("ADMIN_EMAIL", "admin@katonipure.example")
password = os.environ.get("ADMIN_PASSWORD") or ""
mobile = mobile.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")).replace(" ", "")

if not mobile or not password:
    raise RuntimeError("ADMIN_MOBILE and ADMIN_PASSWORD must be set when CREATE_SUPERUSER=true.")

if not User.objects.filter(is_superuser=True).exists():
    User.objects.create_superuser(
        mobile=mobile,
        email=email,
        password=password,
        first_name="مدیر",
        last_name="کاتونی پیور",
    )
    print("Superuser created successfully.")
else:
    print("Superuser already exists; skipping creation.")
PY
  fi
fi

exec "$@"
