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

from urllib.parse import quote

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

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
