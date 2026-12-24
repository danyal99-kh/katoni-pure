FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=farvin.settings

WORKDIR /app

# Official Debian slim images use HTTP mirrors by default. The production
# network intermittently times out on port 80, so switch APT sources to HTTPS.
RUN set -eux; \
    for f in /etc/apt/sources.list /etc/apt/sources.list.d/debian.sources; do \
        if [ -f "$f" ]; then \
            sed -i \
                -e 's|http://deb.debian.org|https://deb.debian.org|g' \
                -e 's|http://security.debian.org|https://security.debian.org|g' \
                "$f"; \
        fi; \
    done; \
    test -s /etc/ssl/certs/ca-certificates.crt; \
    apt-get \
        -o Acquire::Retries=5 \
        -o Acquire::http::Timeout=30 \
        -o Acquire::https::Timeout=30 \
        update; \
    apt-get \
        -o Acquire::Retries=5 \
        -o Acquire::http::Timeout=30 \
        -o Acquire::https::Timeout=30 \
        install -y --no-install-recommends \
        build-essential libpq-dev curl; \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x /app/entrypoint.sh \
    && mkdir -p /app/media /app/staticfiles /app/private_media \
    && groupadd --system --gid 1000 appuser \
    && useradd --system --uid 1000 --gid 1000 --create-home appuser \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "farvin.asgi:application"]
