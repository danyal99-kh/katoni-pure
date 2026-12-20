# Makefile برای مدیریت پروژه FARVIN SHOES

.PHONY: help up up-dev down build migrate superuser test-backend test-frontend frontend-build frontend-install check logs

help:
	@echo "دستورهای موجود:"
	@echo "  make up               - اجرای نسخه Production با Docker Compose"
	@echo "  make up-dev           - اجرای حالت توسعه با hot-reload"
	@echo "  make down             - متوقف کردن سرویس‌ها"
	@echo "  make build            - ساخت ایمیج‌های داکر"
	@echo "  make migrate          - اجرای Migrationها در بک‌اند"
	@echo "  make superuser        - ساخت مدیر اولیه"
	@echo "  make test-backend     - اجرای تست‌های بک‌اند"
	@echo "  make test-frontend    - اجرای TypeScript typecheck فرانت‌اند"
	@echo "  make frontend-build   - Build فرانت‌اند"
	@echo "  make frontend-install - نصب وابستگی‌های فرانت‌اند"
	@echo "  make check            - بررسی سلامت پیکربندی Django"
	@echo "  make logs             - مشاهده لاگ‌های سرویس‌ها"

up:
	docker compose up -d --build

up-dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build

down:
	docker compose down

build:
	docker compose build

migrate:
	docker compose exec backend python manage.py migrate --noinput

superuser:
	docker compose exec backend python manage.py createsuperuser

test-backend:
	docker compose exec backend python manage.py test apps.accounts apps.catalog apps.discounts apps.orders apps.payments

test-frontend:
	cd frontend && npx tsc --noEmit

frontend-build:
	cd frontend && npm run build

frontend-install:
	cd frontend && npm ci

check:
	docker compose exec backend python manage.py check

logs:
	docker compose logs -f --tail=200
