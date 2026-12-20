# راهنمای استقرار KATONI PURE روی VPS لینوکس

> **شعار برند:** MOVE BEYOND LIMITS
>
> این راهنما برای **استقرار اولیه و HTTP-only** روی آدرس `http://213.176.21.199` نوشته شده است.
> دامنه `katoni-pure.ir` و HTTPS در بخش‌های ۱۷ تا ۱۹ فعال می‌شوند و تا آن زمان نباید فعال باشند.
>
> **قواعد مهم:**
> - هر دستور با یکی از دو برچسب زیر مشخص شده است:
>   - `[Local]` = روی کامپیوتر خودتان (مثلاً در مسیر `~/Projects/katoniـpure`)
>   - `[Server]` = روی VPS از طریق SSH
> - هیچ رمز واقعی، `SECRET_KEY`، Merchant ID یا اطلاعات حساس را در Git، `.env.example`، مستندات یا خروجی ترمینال قرار ندهید.
> - فایل `.env` واقعی فقط روی سرور ساخته می‌شود و هرگز Commit نمی‌شود.
> - هرگز دستور `docker compose down -v` را اجرا نکنید؛ Volumeهای `postgres_data`، `redis_data`، `media_volume` و `static_volume` حاوی داده واقعی هستند.
> - در این پروژه نام پکیج داخلی Django یعنی `farvin` عمداً حفظ شده است و نباید تغییر کند.

---

## فهرست

1. [آماده‌سازی VPS](#۱-آمادهسازی-vps)
2. [نصب Docker و Docker Compose](#۲-نصب-docker-و-docker-compose)
3. [Clone کردن Repository](#۳-clone-کردن-repository)
4. [ساخت فایل `.env`](#۴-ساخت-فایل-env)
5. [تولید `SECRET_KEY` امن](#۵-تولید-secret_key-امن)
6. [تولید رمز دیتابیس](#۶-تولید-رمز-دیتابیس)
7. [تنظیم IP و HTTP اولیه](#۷-تنظیم-ip-و-http-اولیه)
8. [بررسی تنظیمات قبل از اجرا](#۸-بررسی-تنظیمات-قبل-از-اجرا)
9. [Build کردن Imageها](#۹-build-کردن-imageها)
10. [اجرای اولیه سرویس‌ها](#۱۰-اجرای-اولیه-سرویسها)
11. [بررسی Health Check](#۱۱-بررسی-health-check)
12. [ساخت مدیر](#۱۲-ساخت-مدیر)
13. [مشاهده Logs](#۱۳-مشاهده-logs)
14. [بررسی Frontend و Backend](#۱۴-بررسی-frontend-و-backend)
15. [Backup دیتابیس](#۱۵-backup-دیتابیس)
16. [به‌روزرسانی پروژه](#۱۶-بهروزرسانی-پروژه)
17. [اتصال دامنه `katoni-pure.ir`](#۱۷-اتصال-دامنه-katoni-pureir)
18. [نصب SSL و فعال کردن HTTPS](#۱۸-نصب-ssl-و-فعال-کردن-https)
19. [تغییر مجدد تنظیمات Cookie، Redirect و HSTS پس از HTTPS](#۱۹-تغییر-مجدد-تنظیمات-cookie-redirect-و-hsts-پس-از-https)

---

## ۱. آماده‌سازی VPS

> **فرض راهنما:** Ubuntu 24.04 LTS و دسترسی با کاربر `root` (یا کاربر دارای `sudo`).
> اگر کاربر شما `root` نیست، دستورات `[Server]` را با `sudo` اجرا کنید و در دستور SSH نام کاربر را جایگزین کنید.

`[Local]` اتصال SSH به سرور:

```bash
ssh root@213.176.21.199
```

`[Server]` به‌روزرسانی سیستم و نصب ابزارهای پایه:

```bash
apt-get update
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg git ufw openssl
timedatectl set-timezone Asia/Tehran
```

`[Server]` فعال‌سازی فایروال (فقط SSH و HTTP؛ پورت 443 فعلاً باز نمی‌شود):

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw --force enable
ufw status
```

> پورت‌های `5432` (PostgreSQL)، `6379` (Redis)، `8000`/`8001` (Backend) و `3000`/`3001` (Frontend) نباید از بیرون باز باشند.
> Backend و Frontend فقط روی `127.0.0.1` سرور منتشر می‌شوند و Nginx تنها ورودی عمومی است.

---

## ۲. نصب Docker و Docker Compose

`[Server]` نصب Docker Engine و پلاگین Compose:

```bash
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
```

`[Server]` بررسی نسخه‌ها:

```bash
docker --version
docker compose version
```

---

## ۳. Clone کردن Repository

`[Server]` دریافت کد پروژه:

```bash
cd ~
git clone https://github.com/danyal99-kh/katoni-pure.git
cd ~/katoni-pure
git branch --show-current
```

> اگر Repository خصوصی است، از Deploy Key یا توکن GitHub استفاده کنید و آن را در Git ذخیره نکنید.
> مسیر پروژه روی سرور در ادامه `~/katoni-pure` فرض شده است.

`[Local]` اگر می‌خواهید کد را از سیستم خودتان به سرور منتقل کنید (به‌جای Clone مستقیم)، این کار را فقط با روش امن (مثل `git push` به Repository و سپس `git pull` روی سرور) انجام دهید.

---

## ۴. ساخت فایل `.env`

`[Server]` ساخت فایل محیطی از روی نمونه و محدود کردن دسترسی:

```bash
cd ~/katoni-pure
cp .env.example .env
chmod 600 .env
nano .env
```

> فایل `.env` در `.gitignore` قرار دارد و نباید در Git ثبت شود.
> همه مقادیر `CHANGE_ME` باید روی سرور با مقادیر واقعی جایگزین شوند. تا زمانی که `SECRET_KEY` جایگزین نشده باشد، Backend عمداً بالا نمی‌آید.

---

## ۵. تولید `SECRET_KEY` امن

`[Server]` تولید مقدار تصادفی (خروجی را در ترمینال به کسی نشان ندهید و در چت/گزارش کپی نکنید):

```bash
openssl rand -hex 48
```

مقدار تولیدشده را در فایل `.env` فقط در خط زیر قرار دهید:

```env
SECRET_KEY=<مقدار-تولیدشده-روی-سرور>
```

نکات:
- طول کلید باید حداقل ۳۲ کاراکتر باشد؛ مقدار ۹۶ کاراکتری `hex` امن است.
- مقدار `CHANGE_ME...` باعث خطای `ImproperlyConfigured` و توقف Backend می‌شود؛ این رفتار عمدی است.
- از گذاشتن `SECRET_KEY` در Git، `.env.example`، مستندات یا History شل خودداری کنید.

---

## ۶. تولید رمز دیتابیس

`[Server]` تولید رمز قوی و یکتا برای PostgreSQL:

```bash
openssl rand -hex 24
```

مقدار را در `.env` جایگزین کنید:

```env
POSTGRES_PASSWORD=<رمز-تولیدشده-روی-سرور>
```

> اگر از `DATABASE_URL` استفاده می‌کنید، کاراکترهای خاص رمز باید URL-encode شوند. ساده‌ترین راه استفاده از رمز `hex` و استفاده از متغیرهای `POSTGRES_*` است.
> این رمز فقط در `.env` سرور نگهداری می‌شود و نباید در مستندات یا گزارش نهایی نوشته شود.

`[Server]` (اختیاری ولی توصیه‌شده) فعال‌سازی رمز Redis:

```bash
openssl rand -hex 32
```

مقدار را در `.env` قرار دهید:

```env
REDIS_PASSWORD=<رمز-تولیدشده-روی-سرور>
```

Redis و Health Check آن هر دو از همین مقدار استفاده می‌کنند. اگر `REDIS_PASSWORD` خالی بماند، Redis بدون احراز هویت ولی فقط در شبکه خصوصی Docker در دسترس است.

---

## ۷. تنظیم IP و HTTP اولیه

`[Server]` در فایل `.env` این مقادیر باید دقیقاً برای فاز اول (HTTP و IP) تنظیم شوند:

```env
DOMAIN=katoni-pure.ir
NEXT_PUBLIC_SITE_URL=http://213.176.21.199
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://backend:8000

DEBUG=False

ALLOWED_HOSTS=213.176.21.199,localhost,127.0.0.1
CSRF_TRUSTED_ORIGINS=http://213.176.21.199

SECURE_SSL_REDIRECT=False
SESSION_COOKIE_SECURE=False
CSRF_COOKIE_SECURE=False
SECURE_HSTS_SECONDS=0
SECURE_HSTS_INCLUDE_SUBDOMAINS=False
SECURE_HSTS_PRELOAD=False

POSTGRES_DB=katoni_pure
POSTGRES_USER=katoni_pure
POSTGRES_HOST=db
POSTGRES_PORT=5432
```

توضیحات مهم:

- **CORS:** چون Frontend و API از طریق Nginx و مسیر `/api/` روی یک Origin سرو می‌شوند، `CORS_ALLOWED_ORIGINS` در `.env.example` غیرفعال/خالی است و نیازی به دسترسی عمومی CORS نیست.
- **پرداخت:** مقدار `PAYMENT_MERCHANT_ID` را فعلاً خالی بگذارید. با خالی بودن آن، شروع پرداخت با خطای `503` و آزادسازی رزرو موجودی متوقف می‌شود و هیچ پرداخت واقعی یا شبیه‌سازی‌شده‌ای انجام نمی‌شود. برنامه با Merchant ID خالی در زمان Startup خطا نمی‌دهد.
- **Callback/Return:** مقادیر اولیه روی IP تنظیم شده‌اند:
  ```env
  PAYMENT_CALLBACK_URL=http://213.176.21.199/api/payments/callback/
  PAYMENT_RETURN_URL=http://213.176.21.199/payment/result
  ```
  قبل از فعال‌سازی پرداخت واقعی باید به HTTPS و دامنه `katoni-pure.ir` تغییر کنند.
- **مدیر اولیه:** `CREATE_SUPERUSER=False`، `ADMIN_MOBILE` را با شماره واقعی (مثل `09XXXXXXXXX`) و `ADMIN_PASSWORD` را با یک رمز قوی (حداقل ۱۲ کاراکتر) جایگزین کنید؛ `ADMIN_EMAIL` اختیاری است. برای ساخت مدیر در بخش ۱۲ این راهنما عمل کنید.
- **پورت‌ها:** `NGINX_HTTPS_PORT` در `.env.example` عمداً Comment شده است؛ پورت 443 تا نصب SSL منتشر نمی‌شود.

---

## ۸. بررسی تنظیمات قبل از اجرا

`[Server]` بررسی معتبر بودن فایل Compose و نبود Placeholder:

```bash
cd ~/katoni-pure
docker compose --env-file .env config --quiet
```

خروجی موفق یعنی خطایی چاپ نمی‌شود.

`[Server]` اطمینان از جایگزینی همه Placeholderهای حساس:

```bash
grep -nE '^[^#]*(CHANGE_ME|09XXXXXXXXX)' .env || echo "OK: no active placeholders left"
```

> اگر خطی چاپ شد، همان مقدار فعال را در `.env` اصلاح کنید. مقدار `ADMIN_PASSWORD` و `ADMIN_MOBILE` هم حتی وقتی `CREATE_SUPERUSER=False` است باید برای فاز ساخت مدیر آماده باشند.

`[Server]` بررسی عدم انتشار پورت‌های حساس و فقط پورت 80 برای Nginx:

```bash
docker compose config | grep -nE 'published:|host_ip:'
```

باید فقط پورت `80` (برای `nginx`) و Bindهای `127.0.0.1` برای Backend/Frontend را ببینید؛ `db` و `redis` هیچ پورت منتشرشده‌ای ندارند و پورت `443` منتشر نشده است.

`[Server]` بررسی نبود فایل یا اطلاعات حساس در Git:

```bash
git status --short
git check-ignore -v .env
```

`git check-ignore` باید `.env` را نشان دهد. فایل‌های `.env`، کلیدها، گواهی‌ها، Backupها و `node_modules` نباید در Git باشند.

---

## ۹. Build کردن Imageها

`[Server]` دریافت آخرین Imageهای پایه و Build سرویس‌ها:

```bash
cd ~/katoni-pure
docker compose build --pull
```

> در این مرحله هیچ سرویسی اجرا نمی‌شود. Build فرانت‌اند مقادیر `NEXT_PUBLIC_SITE_URL` و `NEXT_PUBLIC_API_URL` را از `.env` می‌گیرد؛ پس از تغییر این مقادیر باید Frontend دوباره Build شود.

---

## ۱۰. اجرای اولیه سرویس‌ها

`[Server]` اجرای سرویس‌ها در پس‌زمینه:

```bash
cd ~/katoni-pure
docker compose up -d
docker compose ps
```

روند طبیعی:
1. `db` و `redis` ابتدا Healthy می‌شوند.
2. `backend` در Entrypoint ابتدا Migrationها را (با `RUN_MIGRATIONS=true`) اجرا می‌کند، سپس `collectstatic` را انجام می‌دهد و Daphne را روی پورت داخلی 8000 بالا می‌آورد.
3. `frontend` بعد از Healthy شدن Backend اجرا می‌شود.
4. `worker` (Django Q `qcluster`) و `beat` (اجرای دوره‌ای `expire_unpaid_orders` هر ۶۰ ثانیه) اجرا می‌شوند. این دو Migration را تکرار نمی‌کنند (`SKIP_ENTRYPOINT_SETUP=true`).
5. `nginx` تنها سرویس با پورت عمومی 80 است.

> `worker` و `beat` منتظر Healthy شدن Backend می‌مانند تا Migrationها آماده باشند.

---

## ۱۱. بررسی Health Check

`[Server]` بررسی سلامت سرویس‌ها از روی خود سرور:

```bash
cd ~/katoni-pure
docker compose ps
curl -fsS http://127.0.0.1/nginx-health
curl -fsS http://127.0.0.1/health
curl -fsS http://127.0.0.1/api/health/
curl -fsS http://127.0.0.1:8001/api/health/
```

`[Local]` بررسی دسترسی عمومی از طریق IP (هنوز HTTP است):

```bash
curl -fsS http://213.176.21.199/nginx-health
curl -fsS http://213.176.21.199/health
curl -fsS http://213.176.21.199/api/health/
curl -I http://213.176.21.199/
```

انتظار:
- `/nginx-health` پاسخ `ok`
- `/health` پاسخ JSON با `{"status":"ok"}`
- `/api/health/` پاسخ JSON با `{"status":"ok","database":"ok"}`
- هیچ Redirect به HTTPS رخ نمی‌دهد و پاسخ‌ها روی HTTP قابل دریافت‌اند.

---

## ۱۲. ساخت مدیر

### روش الف — ساخت خودکار با Entrypoint (توصیه‌شده برای استقرار اولیه)

`[Server]` در `.env` مقادیر را تنظیم کنید:

```env
CREATE_SUPERUSER=True
ADMIN_MOBILE=<شماره-موبایل-واقعی-با-فرمت-09XXXXXXXXX>
ADMIN_EMAIL=<اختیاری-یا-خالی>
ADMIN_PASSWORD=<رمز-قوی-حداقل-۱۲-کاراکتر>
```

نکات:
- شماره موبایل به‌صورت خودکار Normalize می‌شود: اعداد فارسی/عربی، فاصله، خط تیره، `+98`، `0098` و پیشوند `98` به فرمت `09XXXXXXXXX` تبدیل می‌شوند.
- رمز عبور باید حداقل ۱۲ کاراکتر باشد و اعتبارسنجی‌های Django (`validate_password`) را رد کند؛ در غیر این صورت Entrypoint با خطای واضح متوقف می‌شود.
- اگر از قبل هیچ Superuser وجود نداشته باشد، مدیر ساخته می‌شود. اگر Superuser وجود داشته باشد، هیچ تغییری در حساب آن ایجاد نمی‌شود و پیام Skip چاپ می‌شود.
- متغیر `CREATE_SUPERUSER` بدون حساسیت به حروف بزرگ/کوچک بررسی می‌شود (`True` یا `true`).

`[Server]` اعمال متغیرهای جدید و ساخت مدیر:

```bash
cd ~/katoni-pure
docker compose up -d backend
docker compose logs --tail=100 backend
```

در لاگ باید پیام `Superuser created successfully.` (یا در صورت وجود قبلی، پیام Skip) دیده شود.

`[Server]` **مهم:** بلافاصله پس از ساخت موفق مدیر، مقدار را برگردانید تا رمز در محیط سرویس باقی نماند:

```bash
nano .env
# CREATE_SUPERUSER=False
```

سپس Backend را دوباره ایجاد کنید تا Environment تازه اعمال شود:

```bash
docker compose up -d backend
```

> از این به بعد `CREATE_SUPERUSER` باید همیشه `False` بماند. برای تغییر رمز یا ساخت مدیر دیگر از پنل مدیریت یا دستور تعاملی زیر استفاده کنید.

### روش ب — ساخت تعاملی

`[Server]`:

```bash
cd ~/katoni-pure
docker compose exec backend python manage.py createsuperuser
```

ورودی‌ها بر اساس Custom User Model موبایل‌محور هستند (`mobile` به‌عنوان `USERNAME_FIELD`). شماره موبایل را به فرمت `09XXXXXXXXX` وارد کنید.

آدرس‌های مدیریت پس از ساخت مدیر:

- پنل مدیریت فروشگاه (Next.js): `http://213.176.21.199/admin/login`
- Django Admin: `http://213.176.21.199/django-admin/`
- مستندات API: `http://213.176.21.199/api/docs/`

---

## ۱۳. مشاهده Logs

`[Server]` مشاهده لاگ‌ها:

```bash
cd ~/katoni-pure
docker compose logs -f --tail=200
docker compose logs -f backend
docker compose logs -f worker
docker compose logs -f beat
docker compose logs -f nginx
docker compose logs -f db
docker compose logs -f redis
```

نکته درباره `beat`:
- دستور دوره‌ای هر ۶۰ ثانیه `python manage.py expire_unpaid_orders` را اجرا می‌کند.
- خطاها دیگر با `|| true` پنهان نمی‌شوند؛ در صورت خطا، پیام `ERROR: expire_unpaid_orders failed (exit=...)` همراه با زمان UTC در Docker Logs ثبت می‌شود و حلقه بعد از ۶۰ ثانیه ادامه می‌دهد.
- منطق `expire_stale_orders` سفارش‌های دارای رزرو منقضی را به‌صورت اتمیک و Idempotent آزاد می‌کند؛ اجرای هر ۶۰ ثانیه با مهلت پیش‌فرض ۳۰ دقیقه‌ای (`ORDER_RESERVATION_MINUTES=30`) سازگار است و با فراخوانی‌های داخل جریان سفارش/پرداخت تداخلی ندارد.
- در حال حاضر Schedule جداگانه‌ای در Django Q وجود ندارد؛ بنابراین دو سیستم زمان‌بندی موازی ایجاد نشده است.

---

## ۱۴. بررسی Frontend و Backend

`[Server]` بررسی سلامت Django و پیکربندی:

```bash
cd ~/katoni-pure
docker compose exec backend python manage.py check
docker compose exec backend python manage.py check --deploy
docker compose exec nginx nginx -t
```

`[Server]` بررسی مسیرهای کلیدی از طریق Nginx (روی خود سرور):

```bash
curl -fsS -o /dev/null -w "frontend / -> %{http_code}\n" http://127.0.0.1/
curl -fsS -o /dev/null -w "api health -> %{http_code}\n" http://127.0.0.1/api/health/
curl -fsS -o /dev/null -w "django-admin -> %{http_code}\n" http://127.0.0.1/django-admin/
curl -fsS -o /dev/null -w "api docs -> %{http_code}\n" http://127.0.0.1/api/docs/
```

`[Local]` بررسی از بیرون:

```bash
curl -fsS -o /dev/null -w "%{http_code}\n" http://213.176.21.199/
curl -fsS -o /dev/null -w "%{http_code}\n" http://213.176.21.199/admin/login
```

> در `check --deploy` ممکن است Warningهایی درباره HTTP-only بودن (مثل نبود HSTS یا Secure Cookie) ببینید؛ این‌ها در فاز اول HTTP مورد انتظار هستند و در بخش ۱۹ پس از HTTPS برطرف می‌شوند. خطای واقعی پیکربندی نباید وجود داشته باشد.

---

## ۱۵. Backup دیتابیس

> Backupها باید خارج از Repository یا در مسیر Ignore‌شده نگهداری شوند. پوشه `~/katoni-backups` خارج از `~/katoni-pure` است.

`[Server]` ساخت پوشه Backup:

```bash
mkdir -p ~/katoni-backups
chmod 700 ~/katoni-backups
```

`[Server]` Backup کامل PostgreSQL:

```bash
cd ~/katoni-pure
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > ~/katoni-backups/katoni-$(date +%F-%H%M).dump
ls -lh ~/katoni-backups/
```

`[Server]` Backup فایل‌های Media:

```bash
cd ~/katoni-pure
docker compose exec -T backend tar -czf - -C /app media \
  > ~/katoni-backups/media-$(date +%F).tar.gz
ls -lh ~/katoni-backups/
```

`[Server]` بازیابی (فقط در صورت نیاز؛ ابتدا سرویس‌های نویسنده را متوقف کنید):

```bash
cd ~/katoni-pure
docker compose stop backend worker beat
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < ~/katoni-backups/katoni-YYYY-MM-DD-HHMM.dump
docker compose start backend worker beat
```

> هرگز Backupها را در Git قرار ندهید و از حذف Volumeها خودداری کنید.

---

## ۱۶. به‌روزرسانی پروژه

`[Server]` همیشه ابتدا Backup بگیرید (بخش ۱۵)، سپس:

```bash
cd ~/katoni-pure
git fetch origin
git pull --ff-only origin main
docker compose build --pull
docker compose up -d
docker compose ps
docker compose logs -f --tail=100 backend
```

نکات:
- Migrationها در زمان Startup `backend` و با کنترل `RUN_MIGRATIONS=true` اجرا می‌شوند. برای اجرای دستی Migration:
  ```bash
  docker compose exec backend python manage.py migrate --noinput
  ```
- اگر نیاز است Migration در استقرار خودکار اجرا نشود، `RUN_MIGRATIONS=False` تنظیم کنید و Migration را جداگانه و کنترل‌شده اجرا کنید.
- بعد از به‌روزرسانی، بخش‌های ۱۱ و ۱۴ را دوباره بررسی کنید.
- در صورت بروز مشکل، می‌توانید کد را به Commit قبلی برگردانید و دوباره `docker compose up -d --build` اجرا کنید (بدون حذف Volume).

---

## ۱۷. اتصال دامنه `katoni-pure.ir`

> این بخش را زمانی انجام دهید که آماده فعال‌سازی دامنه هستید. تا قبل از آن استقرار روی IP و HTTP باقی می‌ماند.

### ۱۷.۱ تنظیم DNS

در پنل DNS دامنه `katoni-pure.ir` (شرکت registrar یا سرویس DNS) رکوردهای زیر را تنظیم کنید:

| نوع | نام | مقدار | TTL |
|-----|-----|-------|-----|
| A | `@` | `213.176.21.199` | 300 یا پیش‌فرض |
| A | `www` | `213.176.21.199` | 300 یا پیش‌فرض |

`[Local]` بررسی انتشار DNS:

```bash
dig +short katoni-pure.ir A
dig +short www.katoni-pure.ir A
```

هر دو باید `213.176.21.199` را برگردانند.

### ۱۷.۲ به‌روزرسانی `.env` برای دامنه (هنوز HTTP)

`[Server]` در `.env`:

```env
DOMAIN=katoni-pure.ir
NEXT_PUBLIC_SITE_URL=http://katoni-pure.ir
ALLOWED_HOSTS=katoni-pure.ir,www.katoni-pure.ir,213.176.21.199,localhost,127.0.0.1
CSRF_TRUSTED_ORIGINS=http://katoni-pure.ir,http://www.katoni-pure.ir,http://213.176.21.199
```

اعمال تغییرات (Frontend باید دوباره Build شود چون `NEXT_PUBLIC_SITE_URL` در Build قرار می‌گیرد):

```bash
cd ~/katoni-pure
docker compose up -d --build backend frontend
docker compose ps
```

`[Server]` بررسی دسترسی HTTP با دامنه (قبل از SSL):

```bash
curl -fsS http://katoni-pure.ir/health
curl -fsS http://katoni-pure.ir/api/health/
```

> کانفیگ فعلی `infrastructure/nginx/default.conf` دارای `server_name _;` است و دامنه و IP را می‌پذیرد. پس از فعال‌سازی HTTPS، کانفیگ HTTPS فقط دامنه‌های `katoni-pure.ir` و `www.katoni-pure.ir` را سرو می‌کند.

---

## ۱۸. نصب SSL و فعال کردن HTTPS

> پیش‌نیاز: DNS دامنه `katoni-pure.ir` و در صورت استفاده `www.katoni-pure.ir` به IP سرور اشاره کند و پورت 80 از بیرون باز باشد.

### ۱۸.۱ نصب Certbot و صدور گواهی

`[Server]` نصب Certbot:

```bash
apt-get update
apt-get install -y certbot
```

`[Server]` توقف موقت Nginx برای آزادسازی پورت 80 (فقط در روش standalone):

```bash
cd ~/katoni-pure
docker compose stop nginx
```

`[Server]` صدور گواهی برای دامنه (اگر `www` را در DNS تنظیم نکرده‌اید، فقط `-d katoni-pure.ir` را بگذارید):

```bash
certbot certonly --standalone \
  -d katoni-pure.ir -d www.katoni-pure.ir \
  --agree-tos -m admin@katoni-pure.ir --no-eff-email
```

> ایمیل `admin@katoni-pure.ir` را با ایمیل واقعی خودتان جایگزین کنید. اگر درخواست Certbot برای `www` خطا داد، ابتدا رکورد DNS آن را اصلاح کنید.

### ۱۸.۲ قرار دادن گواهی‌ها در مسیر Nginx

`[Server]` کپی گواهی‌ها به پوشه‌ای که در Compose به Nginx Mount شده است:

```bash
cd ~/katoni-pure
cp -L /etc/letsencrypt/live/katoni-pure.ir/fullchain.pem infrastructure/nginx/certs/fullchain.pem
cp -L /etc/letsencrypt/live/katoni-pure.ir/privkey.pem infrastructure/nginx/certs/privkey.pem
chmod 600 infrastructure/nginx/certs/privkey.pem
ls -l infrastructure/nginx/certs/
```

> این فایل‌ها در `.gitignore` هستند و نباید در Git ثبت شوند.

### ۱۸.۳ فعال کردن کانفیگ HTTPS در Nginx

`[Server]` جایگزینی کانفیگ فعلی با نمونه HTTPS (این نمونه از قبل برای `katoni-pure.ir` و `www.katoni-pure.ir` تنظیم شده است):

```bash
cd ~/katoni-pure
cp infrastructure/nginx/default.https.conf.example infrastructure/nginx/default.conf
```

`[Server]` انتشار پورت 443: در فایل `docker-compose.yml` خط Mapping پورت 443 را از حالت Comment خارج کنید:

```yaml
    ports:
      - "${NGINX_HTTP_PORT:-80}:80"
      - "${NGINX_HTTPS_PORT:-443}:443"
```

و در `.env` مطمئن شوید:

```env
NGINX_HTTPS_PORT=443
```

`[Server]` باز کردن پورت 443 در فایروال:

```bash
ufw allow 443/tcp
ufw status
```

`[Server]` اعمال تنظیمات و بررسی کانفیگ:

```bash
cd ~/katoni-pure
docker compose config --quiet
docker compose up -d --force-recreate nginx
docker compose exec nginx nginx -t
docker compose ps
```

`[Server]` بررسی HTTPS و Redirect:

```bash
curl -I http://katoni-pure.ir/
curl -fsS https://katoni-pure.ir/health
curl -fsS https://katoni-pure.ir/api/health/
curl -fsS https://katoni-pure.ir/nginx-health
```

انتظار:
- درخواست HTTP به HTTPS با کد `301` هدایت شود.
- مسیرهای `/api/`، `/ws/`، `/media/`، `/static/`، `/_next/`، `/admin/` و `/django-admin/` کار کنند.
- `/.well-known/acme-challenge/` در کانفیگ HTTPS برای روش webroot در نظر گرفته شده است؛ در روش standalone این راهنما به آن نیازی نیست. اگر در آینده تمدید را بدون توقف Nginx با webroot انجام می‌دهید، باید مسیر `/var/www/certbot` در `docker-compose.yml` به Nginx Mount شود.

### ۱۸.۴ تمدید خودکار گواهی

گواهی‌های Let's Encrypt باید قبل از انقضا تمدید شوند. چون Nginx پورت 80 را اشغال می‌کند، برای روش standalone باید قبل از تمدید متوقف و بعد از آن اجرا شود. یک نمونه تنظیم امن:

`[Server]` بررسی تمدید خشک‌رو (بدون تغییر واقعی):

```bash
certbot renew --dry-run --pre-hook "docker compose -f /root/katoni-pure/docker-compose.yml stop nginx" \
  --post-hook "docker compose -f /root/katoni-pure/docker-compose.yml up -d nginx"
```

> مسیر `/root/katoni-pure` را با مسیر واقعی پروژه روی سرور خود جایگزین کنید.
> پس از هر تمدید، فایل‌های گواهی تازه را با دستورات بخش ۱۸.۲ دوباره در `infrastructure/nginx/certs/` کپی کنید و Nginx را Recreate کنید (یا از `--deploy-hook` برای کپی خودکار استفاده کنید).

---

## ۱۹. تغییر مجدد تنظیمات Cookie، Redirect و HSTS پس از HTTPS

پس از اینکه HTTPS به‌درستی کار کرد و همه مسیرها بررسی شدند، `[Server]` مقادیر `.env` را به شکل زیر تغییر دهید:

```env
DOMAIN=katoni-pure.ir
NEXT_PUBLIC_SITE_URL=https://katoni-pure.ir
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://backend:8000

DEBUG=False
ALLOWED_HOSTS=katoni-pure.ir,www.katoni-pure.ir,213.176.21.199,localhost,127.0.0.1
CSRF_TRUSTED_ORIGINS=https://katoni-pure.ir,https://www.katoni-pure.ir

SECURE_SSL_REDIRECT=True
SESSION_COOKIE_SECURE=True
CSRF_COOKIE_SECURE=True
SECURE_HSTS_SECONDS=31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS=True
SECURE_HSTS_PRELOAD=True

PAYMENT_CALLBACK_URL=https://katoni-pure.ir/api/payments/callback/
PAYMENT_RETURN_URL=https://katoni-pure.ir/payment/result
```

توضیح موارد:
- `NEXT_PUBLIC_SITE_URL` در زمان Build داخل Frontend قرار می‌گیرد؛ حتماً Frontend را دوباره Build کنید.
- `ALLOWED_HOSTS` باید دامنه‌ها را داشته باشد؛ IP و `localhost` برای عیب‌یابی داخلی حفظ شده‌اند (می‌توانید بعداً در صورت نیاز حذفشان کنید).
- `CSRF_TRUSTED_ORIGINS` باید Originهای HTTPS را داشته باشد.
- `SECURE_PROXY_SSL_HEADER` از قبل در تنظیمات Django روی `X-Forwarded-Proto` تنظیم شده و Nginx این هدر را ارسال می‌کند؛ بنابراین Django درخواست‌های HTTPS پشت Nginx را امن تشخیص می‌دهد.
- `SECURE_SSL_REDIRECT=True` باعث Redirect HTTP به HTTPS می‌شود؛ مسیر `/api/health/` از این Redirect مستثنی است تا Health Check داخلی Docker همچنان کار کند.
- HSTS را می‌توانید ابتدا با `SECURE_HSTS_SECONDS=0` تست کنید و پس از اطمینان از پایداری HTTPS به `31536000` و مقادیر `True` برسانید. `SECURE_HSTS_PRELOAD=True` را فقط زمانی فعال کنید که مطمئن هستید همه زیردامنه‌ها HTTPS دارند.

`[Server]` اعمال تغییرات:

```bash
cd ~/katoni-pure
docker compose config --quiet
docker compose up -d --build backend frontend
docker compose up -d --force-recreate nginx
docker compose ps
docker compose logs --tail=100 backend
```

`[Server]` بررسی نهایی HTTPS، Secure Cookie و HSTS:

```bash
curl -I http://katoni-pure.ir/
curl -I https://katoni-pure.ir/
curl -fsS https://katoni-pure.ir/health
curl -fsS https://katoni-pure.ir/api/health/
curl -fsS https://katoni-pure.ir/django-admin/
```

انتظار:
- `http://katoni-pure.ir/` با `301` به `https://katoni-pure.ir/` هدایت شود.
- کوکی‌های نشست/CSRF دارای پرچم `Secure` باشند.
- هدر `Strict-Transport-Security` در پاسخ HTTPS وجود داشته باشد.
- `/api/health/` از داخل کانتینر همچنان بدون Redirect پاسخ دهد:
  ```bash
  docker compose exec backend curl -fsS http://127.0.0.1:8000/api/health/
  ```

### فعال‌سازی پرداخت واقعی (بعد از HTTPS)

تا زمانی که Merchant ID واقعی زرین‌پال ارائه نشده است، `PAYMENT_MERCHANT_ID` باید خالی بماند. پس از دریافت Merchant ID واقعی، در `.env` سرور قرار دهید:

```env
PAYMENT_MERCHANT_ID=<merchant-id-واقعی>
PAYMENT_CALLBACK_URL=https://katoni-pure.ir/api/payments/callback/
PAYMENT_RETURN_URL=https://katoni-pure.ir/payment/result
```

سپس Backend و Worker را Recreate کنید:

```bash
cd ~/katoni-pure
docker compose up -d backend worker
```

> در صورت خالی باقی ماندن `PAYMENT_MERCHANT_ID`، شروع پرداخت با `503` و آزادسازی رزرو موجودی متوقف می‌شود و هیچ پرداخت موفق جعلی ثبت نمی‌شود.

---

## پیوست: نکات امنیتی و عیب‌یابی سریع

- **Backend بالا نمی‌آید:** لاگ `docker compose logs backend` را ببینید. شایع‌ترین علت‌ها:
  - `SECRET_KEY` هنوز Placeholder است یا کمتر از ۳۲ کاراکتر است.
  - `ALLOWED_HOSTS` یا `CSRF_TRUSTED_ORIGINS` خالی یا نامعتبر است (مثلاً Origin بدون `http://` یا `https://`).
  - `POSTGRES_PASSWORD` تنظیم نشده است.
- **502 از Nginx:** `docker compose ps` و لاگ Backend/Frontend را بررسی کنید؛ ممکن است Backend در حال Migration یا Healthy نشدن باشد.
- **خطای CSRF در پنل مدیریت:** مقدار `CSRF_TRUSTED_ORIGINS` باید دقیقاً Origin فعلی (با Scheme و بدون `/` انتهایی) باشد: در فاز اول `http://213.176.21.199` و در فاز HTTPS `https://katoni-pure.ir` (و در صورت استفاده `https://www.katoni-pure.ir`).
- **Health Check:** `/nginx-health` در Nginx، `/health` در Next.js و `/api/health/` در Django (با بررسی اتصال دیتابیس) موجود هستند.
- **پورت‌های عمومی:** فقط Nginx روی پورت 80 (و بعداً 443) باید عمومی باشد؛ `db`، `redis`، `backend` و `frontend` هیچ پورت عمومی ندارند.
- **Volumeها:** `postgres_data`، `redis_data`، `media_volume` و `static_volume` هرگز با `down -v` حذف نشوند.
- **فایل‌های حساس:** `.env`، گواهی‌های SSL، کلیدها، Backupها و فایل‌های `node_modules`/Build در `.gitignore` قرار دارند.
