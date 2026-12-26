"""
مدل بنرهای صفحه اصلی KATONI PURE.

هر رکورد Banner یک اسلاید است. اسلایدهای فعال و در بازه زمانیِ هر جایگاه
به ترتیب sort_order به صورت خودکار در همان جایگاه چرخانده می‌شوند:
- HERO: بنر اصلی تمام‌عرض
- PROMO_LEFT / PROMO_RIGHT: دو بنر تبلیغاتی مستقل کنار هم در دسکتاپ و زیر هم در موبایل
- EDITORIAL: بنر تحریریه با تصویر واقعی

مقادیر قدیمی home_hero و home_side برای سازگاری با داده‌ها و APIهای قبلی
پشتیبانی و به جایگاه‌های جدید نگاشت می‌شوند.
"""

import json
import re
from urllib.parse import quote

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from PIL import Image

PLACEMENT_HERO = "HERO"
PLACEMENT_PROMO_LEFT = "PROMO_LEFT"
PLACEMENT_PROMO_RIGHT = "PROMO_RIGHT"
PLACEMENT_EDITORIAL = "EDITORIAL"

PLACEMENT_CHOICES = [
    (PLACEMENT_HERO, "بنر اصلی (HERO)"),
    (PLACEMENT_PROMO_LEFT, "بنر تبلیغاتی چپ (PROMO_LEFT)"),
    (PLACEMENT_PROMO_RIGHT, "بنر تبلیغاتی راست (PROMO_RIGHT)"),
    (PLACEMENT_EDITORIAL, "بنر تحریریه (EDITORIAL)"),
]

LEGACY_PLACEMENT_CHOICES = [
    ("home_hero", "بنر اصلی — سازگاری قدیمی"),
    ("home_side", "بنر کنار — سازگاری قدیمی"),
]

ALL_PLACEMENT_CHOICES = PLACEMENT_CHOICES + LEGACY_PLACEMENT_CHOICES

LEGACY_PLACEMENT_MAP = {
    "home_hero": PLACEMENT_HERO,
    "hero": PLACEMENT_HERO,
    "home_side": PLACEMENT_PROMO_LEFT,
    "promo_left": PLACEMENT_PROMO_LEFT,
    "promo_right": PLACEMENT_PROMO_RIGHT,
    "editorial": PLACEMENT_EDITORIAL,
}

CANONICAL_PLACEMENTS = {key for key, _ in PLACEMENT_CHOICES}

DEFAULT_SLIDE_INTERVAL_MS = 5000
MIN_SLIDE_INTERVAL_MS = 1000
MAX_SLIDE_INTERVAL_MS = 60000

DESTINATION_TYPE_CUSTOM = "custom"
DESTINATION_TYPE_CHOICES = [
    (DESTINATION_TYPE_CUSTOM, "لینک دلخواه / خارجی"),
    ("home", "صفحه اصلی"),
    ("shop", "فروشگاه / همه محصولات"),
    ("categories", "فهرست دسته‌بندی‌ها"),
    ("category", "دسته‌بندی مشخص"),
    ("product", "محصول مشخص"),
    ("brand", "محصولات برند مشخص"),
    ("page", "صفحه داخلی ثابت"),
]
DESTINATION_TYPES = {key for key, _ in DESTINATION_TYPE_CHOICES}

STATIC_DESTINATION_PAGES = [
    ("about", "درباره ما"),
    ("contact", "تماس با ما"),
    ("faq", "سوالات متداول"),
    ("shipping", "شرایط ارسال"),
    ("returns", "شرایط مرجوعی"),
    ("size-guide", "راهنمای انتخاب سایز"),
    ("terms", "قوانین و مقررات"),
    ("privacy", "حریم خصوصی"),
    ("order-track", "پیگیری سفارش"),
    ("wishlist", "علاقه‌مندی‌ها"),
    ("compare", "مقایسه محصولات"),
    ("cart", "سبد خرید"),
]
STATIC_DESTINATION_PATHS = {key: f"/{key}" for key, _ in STATIC_DESTINATION_PAGES}

# ترتیب اسلات‌های صفحه اصلی (هر جایگاه حداکثر یک بنر فعال نمایش می‌دهد)
PLACEMENT_SLOT_ORDER = [
    PLACEMENT_HERO,
    PLACEMENT_PROMO_LEFT,
    PLACEMENT_PROMO_RIGHT,
    PLACEMENT_EDITORIAL,
]


def normalize_placement(value):
    """تبدیل جایگاه (شامل مقادیر قدیمی/حروف کوچک) به مقدار کانونیکال."""
    raw = str(value or "").strip()
    if not raw:
        return PLACEMENT_HERO
    if raw in CANONICAL_PLACEMENTS:
        return raw
    mapped = LEGACY_PLACEMENT_MAP.get(raw.lower())
    if mapped:
        return mapped
    raise ValueError("مکان نمایش بنر نامعتبر است.")


def safe_banner_link(value):
    """لینک امن برای دکمه بنر؛ لینک‌های نامعتبر خالی برگردانده می‌شوند."""
    url = str(value or "").strip()
    if not url:
        return ""
    if url.startswith("//") or url.startswith("/\\"):
        return ""
    if url.startswith("/") or url.startswith("https://") or url.startswith("http://"):
        return url
    return ""


class Banner(models.Model):
    PLACEMENT_CHOICES = PLACEMENT_CHOICES
    ALL_PLACEMENT_CHOICES = ALL_PLACEMENT_CHOICES

    title = models.CharField(max_length=200, verbose_name="عنوان داخلی بنر")
    display_title = models.CharField(
        max_length=200, blank=True, default="", verbose_name="عنوان نمایشی"
    )
    description = models.TextField(blank=True, default="", verbose_name="توضیح نمایشی")
    button_text = models.CharField(
        max_length=60, blank=True, default="", verbose_name="متن دکمه"
    )
    image_desktop = models.ImageField(upload_to="banners/", verbose_name="تصویر دسکتاپ")
    image_mobile = models.ImageField(
        upload_to="banners/", blank=True, null=True, verbose_name="تصویر موبایل"
    )
    link_url = models.CharField(
        max_length=255, blank=True, default="", verbose_name="لینک دکمه"
    )
    destination_type = models.CharField(
        max_length=20,
        choices=DESTINATION_TYPE_CHOICES,
        default=DESTINATION_TYPE_CUSTOM,
        verbose_name="نوع مقصد",
    )
    destination_page = models.CharField(
        max_length=40, blank=True, default="", verbose_name="صفحه داخلی مقصد"
    )
    destination_category = models.ForeignKey(
        "catalog.Category",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name="دسته‌بندی مقصد",
    )
    destination_product = models.ForeignKey(
        "catalog.Product",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name="محصول مقصد",
    )
    destination_brand = models.ForeignKey(
        "catalog.Brand",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name="برند مقصد",
    )
    placement = models.CharField(
        max_length=30,
        choices=ALL_PLACEMENT_CHOICES,
        default=PLACEMENT_HERO,
        verbose_name="مکان نمایش",
    )
    start_date = models.DateTimeField(verbose_name="تاریخ شروع نمایش")
    end_date = models.DateTimeField(verbose_name="تاریخ پایان نمایش")
    is_active = models.BooleanField(default=True, verbose_name="فعال")
    sort_order = models.PositiveIntegerField(
        default=0, verbose_name="ترتیب نمایش اسلاید (عدد کوچک‌تر = زودتر)"
    )
    slide_interval_ms = models.PositiveIntegerField(
        default=DEFAULT_SLIDE_INTERVAL_MS,
        validators=[
            MinValueValidator(MIN_SLIDE_INTERVAL_MS),
            MaxValueValidator(MAX_SLIDE_INTERVAL_MS),
        ],
        verbose_name="فاصله چرخش اسلایدها (میلی‌ثانیه)",
    )

    class Meta:
        verbose_name = "بنر"
        verbose_name_plural = "بنرها"
        ordering = ["sort_order", "-start_date"]
        indexes = [
            models.Index(fields=["placement", "is_active", "sort_order"]),
        ]

    def __str__(self):
        return self.title

    @property
    def canonical_placement(self):
        try:
            return normalize_placement(self.placement)
        except ValueError:
            return self.placement

    def resolve_destination_url(self):
        """تبدیل مقصد انتخابی مدیر به مسیر داخلی یا لینک خارجی معتبر."""
        dest = self.destination_type or DESTINATION_TYPE_CUSTOM
        if dest == DESTINATION_TYPE_CUSTOM:
            return safe_banner_link(self.link_url)
        if dest == "home":
            return "/"
        if dest == "shop":
            return "/shop"
        if dest == "categories":
            return "/categories"
        if dest == "category":
            category = self.destination_category
            if category is not None:
                slug = str(category.slug or "").strip()
                if slug:
                    return f"/categories/{quote(slug, safe='')}"
                return f"/shop?category_id={category.pk}"
        elif dest == "product":
            product = self.destination_product
            if product is not None and str(product.slug or "").strip():
                return f"/products/{quote(str(product.slug).strip(), safe='')}"
        elif dest == "brand":
            brand = self.destination_brand
            if brand is not None and str(brand.slug or "").strip():
                return f"/shop?brand={quote(str(brand.slug).strip(), safe='')}"
        elif dest == "page":
            return STATIC_DESTINATION_PATHS.get(self.destination_page, "")
        return ""

    def save(self, *args, **kwargs):
        # ذخیره رکوردهای قدیمی به مقدار کانونیکال نگاشت می‌شود.
        try:
            self.placement = normalize_placement(self.placement)
        except ValueError:
            pass
        dest = self.destination_type or DESTINATION_TYPE_CUSTOM
        self.destination_type = dest
        if dest == DESTINATION_TYPE_CUSTOM:
            self.link_url = safe_banner_link(self.link_url)
        else:
            self.link_url = self.resolve_destination_url()
        super().save(*args, **kwargs)

    def is_visible(self):
        now = timezone.now()
        return bool(self.is_active and self.start_date <= now <= self.end_date)


def deactivate_other_active_heroes(banner):
    """سازگاری با کدهای قبلی؛ اکنون چند اسلاید فعال در HERO مجاز است.

    اسلایدهای فعال یک جایگاه با هم اسلایدر همان جایگاه را می‌سازند و
    غیرفعال‌سازی خودکار اسلایدهای دیگر انجام نمی‌شود.
    """
    return 0


# ---------------------------------------------------------------------------
# بنر بخش «دسته‌بندی تخصصی بسکتبال» (زیر بخش دسته‌بندی‌ها در صفحه اصلی)
# ---------------------------------------------------------------------------
# این بنر یک رکورد تک‌نسخه‌ای (Singleton) است، همه محتوای آن از پنل مدیریت
# خوانده می‌شود و هیچ متنی در فرانت‌اند هاردکد نیست. مقادیر پیش‌فرض مدل همان
# طراحی فعلی سایت است تا در صورت خالی بودن دیتابیس همان ظاهر نمایش داده شود.

BASKETBALL_LOGO_POSITION_TOP = "top"
BASKETBALL_LOGO_POSITION_BOTTOM = "bottom"
BASKETBALL_LOGO_POSITION_MEDIA = "media"
BASKETBALL_LOGO_POSITION_CHOICES = [
    (BASKETBALL_LOGO_POSITION_TOP, "بالای متن"),
    (BASKETBALL_LOGO_POSITION_BOTTOM, "پایین متن"),
    (BASKETBALL_LOGO_POSITION_MEDIA, "روی تصویر بنر"),
]

BASKETBALL_ALIGN_START = "start"
BASKETBALL_ALIGN_CENTER = "center"
BASKETBALL_ALIGN_CHOICES = [
    (BASKETBALL_ALIGN_START, "شروع (راست‌چین در فارسی)"),
    (BASKETBALL_ALIGN_CENTER, "وسط‌چین"),
]

BASKETBALL_MEDIA_START = "start"
BASKETBALL_MEDIA_END = "end"
BASKETBALL_MEDIA_POSITION_CHOICES = [
    (BASKETBALL_MEDIA_START, "تصویر در ابتدا (سمت راست در فارسی)"),
    (BASKETBALL_MEDIA_END, "تصویر در انتها (سمت چپ در فارسی)"),
]

BASKETBALL_LOGO_EXTENSIONS = ("svg", "png", "webp")
BASKETBALL_LOGO_MAX_BYTES = 2 * 1024 * 1024
BASKETBALL_IMAGE_FORMATS = ("JPEG", "PNG", "WEBP", "GIF")
BASKETBALL_IMAGE_MAX_BYTES = 5 * 1024 * 1024
BASKETBALL_MAX_TAGS = 6
BASKETBALL_TAG_MAX_LENGTH = 40
BASKETBALL_MAX_LOGO_HEIGHT = 240
BASKETBALL_MIN_LOGO_HEIGHT = 24
BASKETBALL_MAX_MIN_HEIGHT = 900
BASKETBALL_MIN_MIN_HEIGHT = 240
BASKETBALL_MAX_RADIUS = 60
BASKETBALL_MIN_RADIUS = 0
BASKETBALL_SINGLETON_PK = 1

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
_UNSAFE_SVG_RE = re.compile(r"<script|javascript:|<!entity|\son[a-z]+\s*=", re.IGNORECASE)

DEFAULT_BASKETBALL_TITLE = "بازی رو [متفاوت] شروع کن."
DEFAULT_BASKETBALL_DESCRIPTION = (
    "کفش‌های بسکتبال کتونی پیور (KATONI PURE) با پشتیبانی مچ، زیره چسبنده و واکنش سریع "
    "ساخته شده‌اند تا در هر دریبل، پرش و شوت یک قدم جلوتر باشی."
)
DEFAULT_BASKETBALL_TAGS = ["پشتیبانی حرفه‌ای", "واکنش سریع", "چسبندگی بالا"]
DEFAULT_BASKETBALL_CTA_TEXT = "کالکشن بسکتبال"
DEFAULT_BASKETBALL_CTA_LINK = "/shop?search=%D8%A8%D8%B3%DA%A9%D8%AA%D8%A8%D8%A7%D9%84"
DEFAULT_BASKETBALL_SECONDARY_CTA_TEXT = "پرفروش‌ترین‌ها"
DEFAULT_BASKETBALL_SECONDARY_CTA_LINK = "/shop?section=bestsellers"
DEFAULT_BASKETBALL_TITLE_COLOR = "#FFFFFF"
DEFAULT_BASKETBALL_TEXT_COLOR = "#C2CEE0"
DEFAULT_BASKETBALL_MIN_HEIGHT = 420
DEFAULT_BASKETBALL_BORDER_RADIUS = 22
DEFAULT_BASKETBALL_LOGO_HEIGHT = 56


def default_basketball_tags():
    return list(DEFAULT_BASKETBALL_TAGS)


def normalize_hex_color(value, label="رنگ", allow_blank=False):
    """اعتبارسنجی رنگ به فرمت #RRGGBB (پیش‌فرض: خروجی نرمال‌شده)."""
    raw = str(value or "").strip()
    if not raw:
        if allow_blank:
            return ""
        raise ValueError(f"«{label}» باید یک رنگ HEX شش‌رقمی مانند #FFFFFF باشد.")
    if not HEX_COLOR_RE.match(raw):
        raise ValueError(f"«{label}» باید یک رنگ HEX شش‌رقمی مانند #FFFFFF باشد.")
    return raw.upper()


def normalize_basketball_tags(value):
    """تبدیل ورودی تگ‌ها (لیست، متن خط‌به‌خط/ویرگول‌دار یا JSON) به لیست تمیز."""
    if value in (None, ""):
        return []
    if isinstance(value, str):
        raw_text = value.strip()
        if raw_text.startswith("["):
            try:
                parsed = json.loads(raw_text)
            except ValueError:
                raise ValueError("فرمت تگ‌ها نامعتبر است.")
            if not isinstance(parsed, list):
                raise ValueError("فرمت تگ‌ها نامعتبر است.")
            raw_items = parsed
        else:
            raw_items = re.split(r"[\n,،]+", raw_text)
    elif isinstance(value, (list, tuple)):
        raw_items = list(value)
    else:
        raise ValueError("فرمت تگ‌ها نامعتبر است.")
    result = []
    for item in raw_items:
        text = str(item or "").strip()
        if not text:
            continue
        if len(text) > BASKETBALL_TAG_MAX_LENGTH:
            raise ValueError(
                f"هر تگ نباید بیشتر از {BASKETBALL_TAG_MAX_LENGTH} کاراکتر باشد."
            )
        if text in result:
            continue
        result.append(text)
    if len(result) > BASKETBALL_MAX_TAGS:
        raise ValueError(f"حداکثر {BASKETBALL_MAX_TAGS} تگ می‌توانید ثبت کنید.")
    return result


def validate_basketball_logo(uploaded):
    """اعتبارسنجی لوگوی بنر بسکتبال (SVG، PNG یا WebP) پیش از ذخیره."""
    if uploaded is None:
        return
    name = str(getattr(uploaded, "name", "") or "")
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in BASKETBALL_LOGO_EXTENSIONS:
        raise ValueError("فرمت لوگو مجاز نیست (فقط SVG، PNG یا WebP).")
    size = getattr(uploaded, "size", 0) or 0
    if size > BASKETBALL_LOGO_MAX_BYTES:
        raise ValueError("حجم لوگو نباید بیشتر از ۲ مگابایت باشد.")
    if ext == "svg":
        try:
            raw = uploaded.read()
        finally:
            try:
                uploaded.seek(0)
            except Exception:
                pass
        try:
            text = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
        except UnicodeDecodeError:
            raise ValueError("فایل SVG معتبر نیست.")
        lowered = text.lower()
        if "<svg" not in lowered:
            raise ValueError("فایل SVG معتبر نیست.")
        if _UNSAFE_SVG_RE.search(text):
            raise ValueError("فایل SVG شامل کد ناامن است و قابل قبول نیست.")
        return
    expected_format = {"png": "PNG", "webp": "WEBP"}[ext]
    try:
        image = Image.open(uploaded)
        detected = (image.format or "").upper()
        image.verify()
    except Exception:
        raise ValueError("فایل لوگو تصویر معتبر نیست.")
    finally:
        try:
            uploaded.seek(0)
        except Exception:
            pass
    if detected != expected_format:
        raise ValueError("فرمت فایل لوگو با پسوند آن مطابقت ندارد.")


def validate_basketball_image(uploaded):
    """اعتبارسنجی تصویر بنر بسکتبال (JPEG، PNG، WebP یا GIF) پیش از ذخیره."""
    if uploaded is None:
        return
    if getattr(uploaded, "size", 0) > BASKETBALL_IMAGE_MAX_BYTES:
        raise ValueError("حجم تصویر بنر نباید بیشتر از ۵ مگابایت باشد.")
    try:
        image = Image.open(uploaded)
        detected = (image.format or "").upper()
        image.verify()
    except Exception:
        raise ValueError("فایل تصویر بنر تصویر معتبر نیست.")
    finally:
        try:
            uploaded.seek(0)
        except Exception:
            pass
    if detected not in BASKETBALL_IMAGE_FORMATS:
        raise ValueError("فرمت تصویر بنر مجاز نیست (JPEG، PNG، WebP یا GIF).")


class BasketballBanner(models.Model):
    """بنر بخش دسته‌بندی تخصصی بسکتبال (تک‌رکوردی و کاملاً مدیریت‌شده از پنل)."""

    singleton_pk = models.PositiveSmallIntegerField(
        default=BASKETBALL_SINGLETON_PK,
        unique=True,
        editable=False,
        verbose_name="کلید یکتایی رکورد",
    )

    # متن‌ها
    eyebrow = models.CharField(
        max_length=120,
        blank=True,
        default="BASKETBALL COLLECTION",
        verbose_name="عنوان کوچک بالای بنر",
    )
    title = models.CharField(
        max_length=200,
        default=DEFAULT_BASKETBALL_TITLE,
        verbose_name="عنوان اصلی",
        help_text="برای رنگی شدن یک کلمه با رنگ تأکیدی، آن را داخل [] قرار دهید؛ مانند: بازی رو [متفاوت] شروع کن.",
    )
    description = models.TextField(
        blank=True,
        default=DEFAULT_BASKETBALL_DESCRIPTION,
        verbose_name="متن توضیحات",
        help_text="هر متن فارسی یا انگلیسی پشتیبانی می‌شود.",
    )
    tags = models.JSONField(
        default=default_basketball_tags,
        blank=True,
        verbose_name="برچسب‌ها",
    )

    # دکمه‌ها
    cta_text = models.CharField(
        max_length=60,
        blank=True,
        default=DEFAULT_BASKETBALL_CTA_TEXT,
        verbose_name="متن دکمه اصلی",
    )
    cta_link = models.CharField(
        max_length=255,
        blank=True,
        default=DEFAULT_BASKETBALL_CTA_LINK,
        verbose_name="لینک دکمه اصلی",
    )
    secondary_cta_text = models.CharField(
        max_length=60,
        blank=True,
        default=DEFAULT_BASKETBALL_SECONDARY_CTA_TEXT,
        verbose_name="متن دکمه دوم",
    )
    secondary_cta_link = models.CharField(
        max_length=255,
        blank=True,
        default=DEFAULT_BASKETBALL_SECONDARY_CTA_LINK,
        verbose_name="لینک دکمه دوم",
    )

    # نمایش/مخفی کردن هر بخش متنی به صورت مستقل
    show_eyebrow = models.BooleanField(default=True, verbose_name="نمایش عنوان کوچک")
    show_title = models.BooleanField(default=True, verbose_name="نمایش عنوان اصلی")
    show_description = models.BooleanField(default=True, verbose_name="نمایش توضیحات")
    show_tags = models.BooleanField(default=True, verbose_name="نمایش برچسب‌ها")
    show_cta = models.BooleanField(default=True, verbose_name="نمایش دکمه اصلی")
    show_secondary_cta = models.BooleanField(default=True, verbose_name="نمایش دکمه دوم")
    show_product_count = models.BooleanField(default=True, verbose_name="نمایش تعداد محصولات")

    # تصویر پس‌زمینه بنر
    image = models.FileField(
        upload_to="banners/basketball/",
        blank=True,
        null=True,
        verbose_name="تصویر بنر",
        help_text="فرمت‌های مجاز: JPEG، PNG، WebP یا GIF — حداکثر ۵ مگابایت. خالی بودن یعنی تصویر پیش‌فرض کالکشن بسکتبال.",
    )

    # لوگو
    logo = models.FileField(
        upload_to="banners/basketball/",
        blank=True,
        null=True,
        verbose_name="لوگو",
        help_text="فرمت‌های مجاز: SVG، PNG، WebP — حداکثر ۲ مگابایت.",
    )
    logo_position = models.CharField(
        max_length=20,
        choices=BASKETBALL_LOGO_POSITION_CHOICES,
        default=BASKETBALL_LOGO_POSITION_TOP,
        verbose_name="موقعیت لوگو",
    )
    logo_height = models.PositiveSmallIntegerField(
        default=DEFAULT_BASKETBALL_LOGO_HEIGHT,
        validators=[
            MinValueValidator(BASKETBALL_MIN_LOGO_HEIGHT),
            MaxValueValidator(BASKETBALL_MAX_LOGO_HEIGHT),
        ],
        verbose_name="ارتفاع لوگو (پیکسل)",
        help_text="عرض لوگو به صورت خودکار و با حفظ نسبت ابعاد محاسبه می‌شود.",
    )

    # ظاهر بنر
    background_color = models.CharField(
        max_length=7,
        blank=True,
        default="",
        verbose_name="رنگ پس‌زمینه",
        help_text="خالی بودن یعنی استفاده از پس‌زمینه پیش‌فرض تیره سایت.",
    )
    title_color = models.CharField(
        max_length=7,
        default=DEFAULT_BASKETBALL_TITLE_COLOR,
        verbose_name="رنگ عنوان",
    )
    text_color = models.CharField(
        max_length=7,
        default=DEFAULT_BASKETBALL_TEXT_COLOR,
        verbose_name="رنگ توضیحات",
    )
    min_height = models.PositiveSmallIntegerField(
        default=DEFAULT_BASKETBALL_MIN_HEIGHT,
        validators=[
            MinValueValidator(BASKETBALL_MIN_MIN_HEIGHT),
            MaxValueValidator(BASKETBALL_MAX_MIN_HEIGHT),
        ],
        verbose_name="حداقل ارتفاع بنر (پیکسل)",
    )
    border_radius = models.PositiveSmallIntegerField(
        default=DEFAULT_BASKETBALL_BORDER_RADIUS,
        validators=[
            MinValueValidator(BASKETBALL_MIN_RADIUS),
            MaxValueValidator(BASKETBALL_MAX_RADIUS),
        ],
        verbose_name="گردی گوشه‌ها (پیکسل)",
    )
    content_align = models.CharField(
        max_length=10,
        choices=BASKETBALL_ALIGN_CHOICES,
        default=BASKETBALL_ALIGN_START,
        verbose_name="چینش متن",
    )
    media_position = models.CharField(
        max_length=10,
        choices=BASKETBALL_MEDIA_POSITION_CHOICES,
        default=BASKETBALL_MEDIA_START,
        verbose_name="موقعیت تصویر",
    )

    is_active = models.BooleanField(default=True, verbose_name="فعال")

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="ایجاد شده در")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="به‌روزرسانی شده در")

    class Meta:
        verbose_name = "بنر دسته‌بندی بسکتبال"
        verbose_name_plural = "بنر دسته‌بندی بسکتبال"

    def __str__(self):
        return "بنر دسته‌بندی بسکتبال"

    def save(self, *args, **kwargs):
        # همیشه تک‌رکورد باقی بماند تا رکورد تکراری ساخته نشود.
        self.singleton_pk = BASKETBALL_SINGLETON_PK
        if not isinstance(self.tags, list):
            self.tags = default_basketball_tags()
        super().save(*args, **kwargs)

    def logo_url(self):
        if not self.logo:
            return ""
        try:
            return self.logo.url
        except ValueError:
            return ""

    def image_url(self):
        if not self.image:
            return ""
        try:
            return self.image.url
        except ValueError:
            return ""

    @classmethod
    def load(cls):
        """خواندن رکورد فعلی؛ اگر هنوز ذخیره نشده باشد نمونه پیش‌فرض (بدون نوشتن در DB)."""
        instance = cls.objects.filter(singleton_pk=BASKETBALL_SINGLETON_PK).first()
        return instance or cls()

    @classmethod
    def get_solo(cls):
        """خواندن یا ساخت تنها رکورد مجاز بنر برای ذخیره تغییرات مدیر."""
        instance = cls.objects.filter(singleton_pk=BASKETBALL_SINGLETON_PK).first()
        if instance is None:
            try:
                instance = cls.objects.create(singleton_pk=BASKETBALL_SINGLETON_PK)
            except Exception:
                instance = cls.objects.get(singleton_pk=BASKETBALL_SINGLETON_PK)
        return instance

    def serialized(self):
        """نمایش استاندارد بنر برای API عمومی و پنل مدیریت."""
        return {
            "id": self.pk,
            "is_active": bool(self.is_active),
            "eyebrow": self.eyebrow,
            "title": self.title,
            "description": self.description,
            "tags": self.tags if isinstance(self.tags, list) else [],
            "cta_text": self.cta_text,
            "cta_link": safe_banner_link(self.cta_link),
            "secondary_cta_text": self.secondary_cta_text,
            "secondary_cta_link": safe_banner_link(self.secondary_cta_link),
            "show_eyebrow": bool(self.show_eyebrow),
            "show_title": bool(self.show_title),
            "show_description": bool(self.show_description),
            "show_tags": bool(self.show_tags),
            "show_cta": bool(self.show_cta),
            "show_secondary_cta": bool(self.show_secondary_cta),
            "show_product_count": bool(self.show_product_count),
            "image": self.image_url(),
            "logo": self.logo_url(),
            "logo_position": self.logo_position,
            "logo_height": self.logo_height,
            "background_color": self.background_color or "",
            "title_color": self.title_color,
            "text_color": self.text_color,
            "min_height": self.min_height,
            "border_radius": self.border_radius,
            "content_align": self.content_align,
            "media_position": self.media_position,
            "updated_at": self.updated_at.isoformat() if self.pk and self.updated_at else "",
        }
