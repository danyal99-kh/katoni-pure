# KATONI PURE

**MOVE BEYOND LIMITS**

Persian RTL sports footwear e-commerce platform — basketball, running, training and lifestyle shoes.

- Brand: **KATONI PURE**
- Tagline: **MOVE BEYOND LIMITS**
- Repository: `danyal99-kh/katoni-pure`
- Deployment target: Ubuntu 24.04 + Docker Compose
- Stack: Next.js 14 (App Router, RTL, PWA) + Django 5.1 / DRF / Channels / Daphne + PostgreSQL 15 + Redis 7 + Django Q + Nginx

> Note: The internal Django Python package is intentionally kept as `farvin`
> (`DJANGO_SETTINGS_MODULE=farvin.settings`) to preserve compatibility with existing
> imports, migrations and deployment tooling. All user-facing branding is KATONI PURE.

## Project structure

```text
.
├── frontend/                  # Next.js 14 storefront + admin panel (/admin)
├── backend/                   # Django + DRF + Channels (Daphne), apps/, farvin/ settings package
├── infrastructure/nginx/      # Nginx reverse proxy config and HTTPS example
├── docker-compose.yml         # Production stack
├── docker-compose.dev.yml     # Development override (hot reload)
├── .env.example               # Required production environment variables
└── Makefile                   # Convenience commands
```

## Architecture

| Layer | Technology |
|------|------------|
| Frontend | Next.js 14.2 (App Router), React, TypeScript, Tailwind CSS |
| Backend | Django 5.1, Django REST Framework, Django Channels, Daphne |
| Database | PostgreSQL 15 (internal Docker network only) |
| Cache / Realtime / Queue | Redis 7 (internal Docker network only) |
| Worker | Django Q `qcluster` |
| Scheduler | `expire_unpaid_orders` loop (releases expired order reservations) |
| Reverse proxy | Nginx (only service publicly exposed) |
| Auth | JWT (simplejwt) for storefront/admin API, session for Django admin |
| Payments | Zarinpal API v4 (real payments only; no simulated success) |

## Production deployment on Ubuntu 24.04 VPS

### 1. Install Docker Engine and Compose plugin

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

### 2. Clone the repository

```bash
git clone git@github.com:danyal99-kh/katoni-pure.git
cd katoni-pure
```

### 3. Configure environment

```bash
cp .env.example .env
chmod 600 .env
# Generate a strong Django secret:
openssl rand -base64 48
# Edit .env and replace every CHANGE_ME placeholder and your domain.
nano .env
```

Required production values (see `.env.example` for the full list):

| Group | Variables |
|-------|-----------|
| Domain / URLs | `DOMAIN`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL=/api`, `BACKEND_URL=http://backend:8000` |
| Django | `DEBUG=False`, `SECRET_KEY` (32+ random chars), `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` |
| Security | `SECURE_SSL_REDIRECT=True`, `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD` |
| PostgreSQL | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST=db`, `POSTGRES_PORT=5432` (optional `DATABASE_URL`) |
| Redis | `REDIS_HOST=redis`, `REDIS_PORT=6379`, `REDIS_PASSWORD` (optional; enables `requirepass`), `REDIS_CACHE_DB`, `REDIS_CHANNEL_DB`, `REDIS_Q_DB` |
| Ports | `NGINX_HTTP_PORT=80`, `NGINX_HTTPS_PORT=443`, `BACKEND_HOST_PORT=8001`, `FRONTEND_HOST_PORT=3001` |
| Admin bootstrap | `CREATE_SUPERUSER`, `ADMIN_MOBILE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` |
| Payment | `PAYMENT_PROVIDER=zarinpal`, `PAYMENT_MERCHANT_ID`, `PAYMENT_CALLBACK_URL`, `PAYMENT_RETURN_URL`, `ORDER_RESERVATION_MINUTES` |
| Worker | `Q_WORKERS=4` |

Important notes:

- `DEBUG` must be `False` in production. Django fails fast if `SECRET_KEY` is weak/missing, if `ALLOWED_HOSTS` is missing, or if PostgreSQL credentials are missing.
- Never use development fallback credentials. PostgreSQL and Redis have no host port mappings and are reachable only on the internal Compose network.
- Backend and frontend host ports are bound to `127.0.0.1` only; Nginx is the only public entry point.
- `.env` and other secret files are excluded by `.gitignore`. Do not commit real secrets.

### 4. Validate and start the stack

```bash
docker compose --env-file .env config --quiet
docker compose up -d --build
docker compose ps
```

What starts automatically:

- `db` and `redis` become healthy first.
- `backend` entrypoint runs `migrate --noinput` and `collectstatic --noinput`, then starts Daphne on ASGI `farvin.asgi:application` (HTTP + WebSocket).
- `frontend` builds Next.js with `NEXT_PUBLIC_API_URL=/api` and `BACKEND_URL=http://backend:8000`, then serves production build and `/health`.
- `worker` runs Django Q `qcluster`.
- `beat` runs the periodic `expire_unpaid_orders` command every 60 seconds.
- `nginx` proxies public traffic to frontend/backend and serves shared static/media volumes.

Persistent named volumes: `postgres_data`, `redis_data`, `media_volume`, `static_volume`.
Do not delete these volumes unless you intentionally want to destroy data.

### 5. Database migration and static files

Migrations and static collection run automatically when the backend container starts. To run them manually:

```bash
docker compose exec backend python manage.py migrate --noinput
docker compose exec backend python manage.py collectstatic --noinput --clear
```

Check for missing migrations:

```bash
docker compose exec backend python manage.py makemigrations --check --dry-run
```

### 6. Create a superuser / admin account

Option A — interactive (recommended):

```bash
docker compose exec backend python manage.py createsuperuser
```

Option B — automated first boot via `.env`:

```env
CREATE_SUPERUSER=True
ADMIN_MOBILE=09XXXXXXXXX
ADMIN_EMAIL=admin@your-domain.com
ADMIN_PASSWORD=<strong-password>
```

After the backend starts successfully, set `CREATE_SUPERUSER=False` and restart the
backend so the password does not remain in the environment indefinitely.

Admin URLs:

- Storefront admin panel (Next.js): `https://your-domain.com/admin/login`
- Django admin: `https://your-domain.com/django-admin/`
- API docs: `https://your-domain.com/api/docs/`
- Health checks: `https://your-domain.com/health` and `https://your-domain.com/api/health/`

### 7. HTTPS deployment

The default `infrastructure/nginx/default.conf` listens on HTTP/80 for initial setup.
An HTTPS-ready configuration is provided at `infrastructure/nginx/default.https.conf.example`
with HTTP -> HTTPS redirect, TLS 1.2/1.3, HSTS and the same proxy routes.

Example with Certbot (standalone) on the VPS:

```bash
sudo apt-get install -y certbot
docker compose stop nginx
sudo certbot certonly --standalone \
  -d your-domain.com -d www.your-domain.com \
  --agree-tos -m admin@your-domain.com --no-eff-email
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem infrastructure/nginx/certs/fullchain.pem
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem infrastructure/nginx/certs/privkey.pem
cp infrastructure/nginx/default.https.conf.example infrastructure/nginx/default.conf
# Replace katonipure.com in default.conf with your real domain first.
docker compose up -d --force-recreate nginx
```

Then verify `https://your-domain.com/health` and `https://your-domain.com/api/health/`.
Remember to update `NEXT_PUBLIC_SITE_URL`, `ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `PAYMENT_CALLBACK_URL` and
`PAYMENT_RETURN_URL` to your real HTTPS domain, and rebuild frontend after changing
`NEXT_PUBLIC_SITE_URL` (`docker compose up -d --build frontend`).

### 8. Logs and health inspection

```bash
docker compose ps
docker compose logs -f --tail=200
docker compose logs -f backend
docker compose logs -f worker
docker compose logs -f beat
docker compose logs -f nginx
curl -fsS http://127.0.0.1/api/health/        # through Nginx
curl -fsS http://127.0.0.1:8001/api/health/   # backend localhost binding
```

## Backup and restore

Create a backup directory outside the repository (or ensure it is excluded) and keep
regular off-server copies.

### PostgreSQL

```bash
mkdir -p ~/katoni-backups
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > ~/katoni-backups/katoni-$(date +%F-%H%M).dump
```

Restore (stop backend/worker/beat first to avoid writes):

```bash
docker compose stop backend worker beat
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < ~/katoni-backups/katoni-YYYY-MM-DD-HHMM.dump
docker compose start backend worker beat
```

### Media files (uploaded product/banner images)

```bash
docker compose exec -T backend tar -czf - -C /app media > ~/katoni-backups/media-$(date +%F).tar.gz
```

Restore:

```bash
docker compose exec -T backend tar -xzf - -C /app < ~/katoni-backups/media-YYYY-MM-DD.tar.gz
```

Static files are reproducible with `collectstatic`; Redis contains cache/queue state and
can be rebuilt, though backing up `redis_data` is optional.

## Update and redeploy

```bash
# 1. Backup database and media first (see above).
git fetch origin
git pull --ff-only origin main
docker compose build --pull
docker compose up -d
docker compose ps
docker compose logs -f --tail=100 backend
```

Backend migrations and static collection run during container startup. To roll back code:

```bash
git checkout <previous-commit>
docker compose up -d --build
```

Never run `docker compose down -v` in production — it deletes `postgres_data`,
`redis_data`, `media_volume` and `static_volume`.

## Payment gateway

Real payments are implemented via Zarinpal API v4. Without valid configuration,
payment initiation returns 503, the order is cancelled and reserved inventory is released;
no payment success is ever simulated.

```env
PAYMENT_PROVIDER=zarinpal
PAYMENT_MERCHANT_ID=<merchant-id>
PAYMENT_CALLBACK_URL=https://your-domain.com/api/payments/callback/
PAYMENT_RETURN_URL=https://your-domain.com/payment/result
```

Order flow:

1. `POST /api/orders/` — server-side price/discount/shipping validation, atomic stock reservation, `idempotency_key` support, guest/user checkout.
2. `POST /api/payments/initiate/` — transaction creation and gateway payment URL.
3. `GET /api/payments/callback/` — Authority/Amount/Status check, server-side `verify`, reservation committed, browser redirected to `PAYMENT_RETURN_URL`.
4. `POST /api/orders/track/` — guest order tracking by order number + mobile.

## Development

```bash
make up-dev                # docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
cd frontend && npm ci
npx tsc --noEmit
npm run build

docker compose exec backend \
  python manage.py test apps.accounts apps.catalog apps.discounts apps.orders apps.payments
```

Useful Makefile commands:

```bash
make up               # Production build and start
make up-dev           # Development with hot reload
make down             # Stop services (volumes preserved)
make build            # Build images
make migrate          # Run migrations
make superuser        # Create admin user
make test-backend     # Backend tests
make test-frontend    # Frontend TypeScript typecheck
make frontend-build   # Frontend production build
make check            # Django system check
make logs             # Follow logs
```

## Validation commands

```bash
# Compose configuration
docker compose --env-file .env config --quiet

# Django checks (inside running backend container)
docker compose exec backend python manage.py check
docker compose exec backend python manage.py check --deploy

# Nginx config test
docker compose exec nginx nginx -t

# Frontend production build (host)
cd frontend && npm ci && npm run build
```

## Security summary

- PostgreSQL and Redis have no published ports; only internal Docker network access.
- Backend and Next.js host bindings are restricted to `127.0.0.1`; only Nginx accepts public traffic.
- CSRF protection enabled; `CORS_ALLOW_ALL_ORIGINS=False` in production; explicit origin allowlists via env.
- `DEBUG=False` enforced in production settings; insecure/development database credentials removed.
- Secure cookies, HTTPS redirect, HSTS, proxy SSL header and security headers configured.
- Health endpoint `/api/health/` checks database connectivity; frontend `/health` checks Next.js.
- Upload limit 20 MB and proxy timeouts configured in Nginx; WebSocket long timeout preserved.
- `.env`, certificates and private keys excluded from Git.
