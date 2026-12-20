# FARVIN SHOES

فروشگاه اینترنتی کفش با برند **FARVIN SHOES** و شعار **PREMIUM FOOTWEAR**.

## ساختار پروژه

```
farvin/
  frontend/          # Next.js 14 (App Router) + TypeScript + Tailwind (RTL, PWA)
  backend/           # Django 5.1 + DRF + Channels (PostgreSQL, Redis, Daphne)
  infrastructure/    # Nginx reverse proxy
  docker-compose.yml     # پیکربندی Production
  docker-compose.dev.yml # Override توسعه (hot-reload)
  .env.example
```

## تکنولوژی‌ها

| لایه | تکنولوژی |
|------|----------|
| Frontend | Next.js 14.2 (App Router), React, TypeScript, Tailwind CSS |
| Backend | Django 5.1, Django REST Framework, Django Channels |
| Database | PostgreSQL 15 |
| Cache / Realtime | Redis 7 |
| ASGI Server | Daphne 4 |
| Web Server | Nginx (alpine) |
| Authentication | JWT (simplejwt) |
| API Docs | drf-spectacular |
| Background Tasks | django-q2 |

## راه‌اندازی (Production)

```bash
cp .env.example .env
# فایل .env را ویرایش کنید: SECRET_KEY، رمز دیتابیس، دامنه‌ها، تنظیمات درگاه پرداخت و ...
docker compose up -d --build
```

پس از اجرا:

- فروشگاه (از طریق Nginx): `http://localhost:8080`
- پنل مدیریت فروشگاه (Next.js): `http://localhost:8080/admin/login`
- API: `http://localhost:8080/api/` (مستقیم روی host: `http://localhost:8001/api/`)
- مستندات API: `http://localhost:8080/api/docs/`
- Django Admin (در صورت نیاز): `http://localhost:8080/django-admin/`

> در Production واقعی، Nginx را پشت HTTPS (مثلاً Certbot/ترمینال TLS) قرار دهید و
> `ALLOWED_HOSTS`، `CORS_ALLOWED_ORIGINS`، `CSRF_TRUSTED_ORIGINS`، `SECURE_SSL_REDIRECT=True`،
> `SESSION_COOKIE_SECURE=True` و `CSRF_COOKIE_SECURE=True` را متناسب با دامنه خود تنظیم کنید.

### حالت توسعه (hot-reload)

```bash
make up-dev
```

- Frontend: `http://localhost:3001`
- Backend: `http://localhost:8001`
- Nginx: `http://localhost:8080`

## درگاه پرداخت

پرداخت واقعی از طریق **زرین‌پال API v4** پیاده‌سازی شده است. برای فعال‌سازی:

```env
PAYMENT_PROVIDER=zarinpal
PAYMENT_MERCHANT_ID=<merchant-id>
PAYMENT_CALLBACK_URL=https://your-domain.com/api/payments/callback/
PAYMENT_RETURN_URL=https://your-domain.com/payment/result
```

- بدون پیکربندی معتبر، درخواست شروع پرداخت با خطا (503) رد می‌شود، سفارش لغو و رزرو موجودی آزاد می‌شود؛ **هیچ پرداخت موفقی شبیه‌سازی نمی‌شود**.
- موفقیت پرداخت فقط پس از `verify` سمت سرور با درگاه ثبت می‌شود.
- موجودی واریانت‌ها (رنگ/سایز) هنگام ایجاد سفارش به‌صورت اتمیک رزرو و پس از تایید پرداخت به فروش قطعی تبدیل می‌شود؛ در صورت شکست/لغو/انقضا آزاد می‌شود.
- سفارش‌های منقضی به‌صورت دوره‌ای توسط سرویس `beat` (`expire_unpaid_orders`) آزاد می‌شوند.

## چرخه سفارش و پرداخت

1. `POST /api/orders/` — اعتبارسنجی سمت سرور قیمت، تخفیف و ارسال، رزرو اتمیک موجودی، پشتیبانی از `idempotency_key` و سفارش مهمان/کاربر.
2. `POST /api/payments/initiate/` — ایجاد تراکنش و دریافت لینک درگاه (نیاز به `guest_token` برای مهمان).
3. `GET /api/payments/callback/` — بررسی Authority/Amount/Status، `verify` با درگاه، تبدیل رزرو به فروش، هدایت مرورگر به `PAYMENT_RETURN_URL`.
4. `POST /api/orders/track/` — پیگیری سفارش مهمان با شماره سفارش + موبایل.

## دستورهای Makefile

```bash
make up               # اجرای Production
make up-dev           # اجرای توسعه
make down             # توقف سرویس‌ها
make build            # ساخت ایمیج‌ها
make migrate          # اجرای Migrationها
make superuser        # ساخت مدیر
make test-backend     # تست‌های بک‌اند (62 تست)
make test-frontend    # TypeScript typecheck
make frontend-build   # Build فرانت‌اند
make check            # بررسی پیکربندی Django
make logs             # لاگ سرویس‌ها
```

## ویژگی‌ها

- **فروشگاه:** خانه، فروشگاه با فیلتر/جستجو/مرتب‌سازی سمت سرور و صفحه‌بندی، صفحه محصول با انتخاب رنگ/سایز و موجودی، سبد خرید با تعداد، علاقه‌مندی و مقایسه (ذخیره در مرورگر)، پیگیری سفارش.
- **پرداخت:** تسویه مهمان/کاربر، اعتبارسنجی فیلدها، محاسبه سمت سرور، اتصال به درگاه واقعی، صفحه نتیجه پرداخت.
- **حساب کاربری:** ثبت‌نام/ورود با موبایل و JWT با refresh خودکار.
- **پنل مدیریت:** دیشبورد، محصولات و واریانت‌ها، دسته‌بندی‌ها، برندها، سفارش‌ها (تغییر وضعیت و لغو با آزادسازی موجودی؛ وضعیت پرداخت فقط خواندنی)، تخفیف‌ها، بنرها، کاربران، تنظیمات فروشگاه.
- **امنیت:** اعتبارسنجی آپلود تصویر، کنترل دسترسی مالک/ادمین، محدودیت نرخ درخواست، محافظت از آخرین مدیر ارشد، هدرهای امنیتی Nginx، عدم افشای توکن مهمان در پیگیری سفارش.
- **SEO:** متادیتای داینامیک محصول، Sitemap داینامیک، Robots، Open Graph، Manifest و PWA.

## توسعه

```bash
cd frontend && npm ci
npx tsc --noEmit
npm run build

docker compose exec backend python manage.py test apps.accounts apps.catalog apps.discounts apps.orders apps.payments
```
# katoni-pure
