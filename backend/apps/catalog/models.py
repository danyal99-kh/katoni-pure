"""
مدل‌های کاتالوگ KATONI PURE:
- Category: دسته‌بندی (درختی، فعال/غیرفعال)
- Brand: برند
- ProductAttribute / ProductAttributeValue: ویژگی‌های پویا (Dynamic Attributes)
- Product: محصول (Draft, Published, Inactive)
- ProductVariant: تنوع محصول (رنگ، سایز، موجودی مستقل، SKU)
- ProductImage: تصاویر محصول (متصل به Variant، تصویر اصلی، مرتب‌سازی)
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models, transaction
from django.db.models import F
from django.db.models.functions import Greatest
from django.utils import timezone
from django.utils.text import slugify
import re


class Category(models.Model):
    name = models.CharField(max_length=100, verbose_name="نام دسته‌بندی")
    slug = models.SlugField(max_length=120, unique=True, verbose_name="شناسه URLs")
    description = models.TextField(blank=True, verbose_name="توضیحات")
    image = models.ImageField(upload_to="categories/", blank=True, null=True, verbose_name="تصویر دسته‌بندی")
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        related_name="children",
        on_delete=models.SET_NULL,
        verbose_name="دسته‌بندی والد",
    )
    is_active = models.BooleanField(default=True, verbose_name="فعال")
    sort_order = models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "دسته‌بندی"
        verbose_name_plural = "دسته‌بندی‌ها"
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name

    def _unique_slug(self, base):
        base = base or "category"
        candidate = base
        suffix = 2
        queryset = Category.objects.filter(slug=candidate)
        if self.pk:
            queryset = queryset.exclude(pk=self.pk)
        while queryset.exists():
            candidate = f"{base}-{suffix}"
            suffix += 1
            queryset = Category.objects.filter(slug=candidate)
            if self.pk:
                queryset = queryset.exclude(pk=self.pk)
        return candidate

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = self._unique_slug(slugify(self.name or "", allow_unicode=True))
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if not self.parent_id:
            return
        if self.pk and self.parent_id == self.pk:
            raise ValidationError({"parent": "دسته‌بندی نمی‌تواند والد خودش باشد."})
        node = self.parent
        visited = set()
        while node is not None:
            if node.pk in visited:
                break
            visited.add(node.pk)
            if self.pk and node.pk == self.pk:
                raise ValidationError(
                    {"parent": "دسته‌بندی نمی‌تواند زیرمجموعه خودش باشد."}
                )
            node = node.parent


class Brand(models.Model):
    name = models.CharField(max_length=100, verbose_name="نام برند")
    slug = models.SlugField(max_length=120, unique=True, verbose_name="شناسه URLs")
    logo = models.ImageField(upload_to="brands/", blank=True, null=True, verbose_name="لوگو برند")
    is_active = models.BooleanField(default=True, verbose_name="فعال")
    sort_order = models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "برند"
        verbose_name_plural = "برندها"
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)


class ProductAttribute(models.Model):
    """
    ویژگی پویای تعریف‌شده توسط مدیر (مثلاً: جنس رویه، جنس زیره، نوع کفش، جنسیت، فصل).
    """

    DATA_TYPE_CHOICES = [
        ("text", "متن"),
        ("number", "عدد"),
        ("select", "انتخاب یک گزینه"),
        ("multiselect", "انتخاب چند گزینه"),
        ("boolean", "بله/خیر"),
    ]

    name = models.CharField(max_length=100, verbose_name="نام ویژگی")
    code = models.SlugField(max_length=100, unique=True, verbose_name="کد ویژگی")
    data_type = models.CharField(max_length=20, choices=DATA_TYPE_CHOICES, default="text", verbose_name="نوع داده")
    is_filterable = models.BooleanField(default=True, verbose_name="قابل فیلتر در فروشگاه")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "ویژگی پویا"
        verbose_name_plural = "ویژگی‌های پویا"
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)


class ProductAttributeValue(models.Model):
    """
    مقدار یک ویژگی برای یک محصول خاص.
    """

    product = models.ForeignKey(
        "Product",
        related_name="attribute_values",
        on_delete=models.CASCADE,
        verbose_name="محصول",
    )
    attribute = models.ForeignKey(
        ProductAttribute,
        on_delete=models.CASCADE,
        verbose_name="ویژگی",
    )
    value = models.CharField(max_length=255, verbose_name="مقدار")

    class Meta:
        verbose_name = "مقدار ویژگی محصول"
        verbose_name_plural = "مقادیر ویژگی‌های محصول"
        unique_together = ("product", "attribute")

    def __str__(self):
        return f"{self.product} — {self.attribute}: {self.value}"


class Product(models.Model):
    STATUS_CHOICES = [
        ("draft", "پیش‌نویس"),
        ("published", "منتشر شده"),
        ("inactive", "غیرفعال"),
    ]

    GENDER_CHOICES = [
        ("male", "مردانه"),
        ("female", "زنانه"),
        ("unisex", "یونیسکس"),
    ]

    name = models.CharField(max_length=200, verbose_name="نام محصول")
    slug = models.SlugField(max_length=220, unique=True, verbose_name="شناسه URLs")
    description = models.TextField(verbose_name="توضیحات کامل")
    short_description = models.TextField(blank=True, verbose_name="توضیحات کوتاه")

    category = models.ForeignKey(
        Category,
        related_name="products",
        on_delete=models.PROTECT,
        verbose_name="دسته‌بندی",
    )
    brand = models.ForeignKey(
        Brand,
        related_name="products",
        on_delete=models.PROTECT,
        verbose_name="برند",
    )

    gender = models.CharField(max_length=20, choices=GENDER_CHOICES, default="unisex", verbose_name="جنسیت")
    base_price = models.PositiveBigIntegerField(verbose_name="قیمت پایه (تومان)")

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft", verbose_name="وضعیت")
    # این سه پرچم برای سازگاری با فیلترها و رابط‌های قبلی حفظ شده‌اند و هنگام
    # ذخیره جایگاه‌های صفحه اصلی با بخش‌های متناظر همگام می‌شوند.
    is_featured = models.BooleanField(default=False, verbose_name="منتخب مدیر")
    is_bestseller = models.BooleanField(default=False, verbose_name="پرفروش")
    is_new = models.BooleanField(default=False, verbose_name="جدید")

    discount_percent = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        verbose_name="درصد تخفیف محصول",
    )
    discount_starts_at = models.DateTimeField(
        null=True, blank=True, verbose_name="شروع تخفیف محصول"
    )
    discount_ends_at = models.DateTimeField(
        null=True, blank=True, verbose_name="پایان تخفیف محصول"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "محصول"
        verbose_name_plural = "محصولات"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["slug"]),
            models.Index(fields=["status", "is_featured"]),
            models.Index(fields=["category", "brand"]),
        ]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)

    @property
    def is_published(self):
        return self.status == "published"

    def get_absolute_url(self):
        return f"/products/{self.slug}/"

    def clean(self):
        super().clean()
        if self.discount_percent < 0 or self.discount_percent > 100:
            raise ValidationError({"discount_percent": "درصد تخفیف باید بین ۰ تا ۱۰۰ باشد."})
        if (
            self.discount_starts_at
            and self.discount_ends_at
            and self.discount_ends_at <= self.discount_starts_at
        ):
            raise ValidationError(
                {"discount_ends_at": "تاریخ پایان تخفیف باید بعد از تاریخ شروع باشد."}
            )

    def active_discount_percent(self, now=None):
        """درصد تخفیف معتبر در لحظه فعلی (۰ یعنی تخفیف فعال نیست)."""
        percent = int(self.discount_percent or 0)
        if percent <= 0:
            return 0
        now = now or timezone.now()
        if self.discount_starts_at and now < self.discount_starts_at:
            return 0
        if self.discount_ends_at and now > self.discount_ends_at:
            return 0
        return min(percent, 100)

    @property
    def has_active_discount(self):
        return self.active_discount_percent() > 0

    def apply_discount(self, amount, now=None):
        amount = max(int(amount or 0), 0)
        percent = self.active_discount_percent(now)
        if not percent:
            return amount
        return max(amount - (amount * percent // 100), 0)


class HomeSection(models.Model):
    """تنظیمات نمایش هر بخش محصولات در صفحه اصلی.

    هر بخش یک ردیف تنظیمات دارد (عنوان، توضیح، فعال/غیرفعال، تعداد نمایش و
    ترتیب قرارگیری در صفحه اصلی) و محصولات از طریق ProductPlacement به آن
    متصل می‌شوند.
    """

    SECTION_CHOICES = [
        ("editor_pick", "پیشنهاد ویژه مدیر"),
        ("bestsellers", "پرفروش‌ترین محصولات"),
        ("newest", "جدیدترین محصولات"),
        ("cheapest", "ارزان‌ترین محصولات"),
        ("discounted", "محصولات تخفیف‌دار"),
        ("special", "محصولات ویژه"),
        ("popular", "محبوب‌ترین محصولات"),
    ]

    key = models.CharField(
        max_length=32,
        choices=SECTION_CHOICES,
        unique=True,
        verbose_name="کلید بخش",
    )
    title = models.CharField(max_length=120, verbose_name="عنوان بخش")
    subtitle = models.CharField(max_length=255, blank=True, verbose_name="توضیح کوتاه")
    is_active = models.BooleanField(default=True, verbose_name="فعال در صفحه اصلی")
    display_limit = models.PositiveSmallIntegerField(default=8, verbose_name="تعداد نمایش")
    sort_order = models.PositiveSmallIntegerField(default=0, verbose_name="ترتیب در صفحه اصلی")
    show_view_all = models.BooleanField(default=True, verbose_name="نمایش لینک مشاهده همه")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="آخرین بروزرسانی")

    class Meta:
        verbose_name = "بخش صفحه اصلی"
        verbose_name_plural = "بخش‌های صفحه اصلی"
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.title


class ProductPlacement(models.Model):
    """اتصال محصول به یک یا چند بخش صفحه اصلی (بدون تکرار اطلاعات محصول)."""

    SECTION_CHOICES = HomeSection.SECTION_CHOICES

    product = models.ForeignKey(
        Product,
        related_name="placements",
        on_delete=models.CASCADE,
        verbose_name="محصول",
    )
    section = models.CharField(
        max_length=32, choices=SECTION_CHOICES, verbose_name="بخش صفحه اصلی"
    )
    sort_order = models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش دستی")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ایجاد")

    class Meta:
        verbose_name = "جایگاه نمایش محصول"
        verbose_name_plural = "جایگاه‌های نمایش محصولات"
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "section"], name="unique_product_home_section"
            )
        ]
        indexes = [
            models.Index(fields=["section", "sort_order"]),
            models.Index(fields=["product", "section"]),
        ]

    def __str__(self):
        return f"{self.product} — {self.get_section_display()}"


class ProductFavorite(models.Model):
    """علاقه‌مندی واقعی محصول برای محاسبه بخش «محبوب‌ترین محصولات»."""

    product = models.ForeignKey(
        Product,
        related_name="favorites",
        on_delete=models.CASCADE,
        verbose_name="محصول",
    )
    visitor_key = models.CharField(max_length=100, verbose_name="شناسه بازدیدکننده")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="favorite_products",
        verbose_name="کاربر",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ثبت")

    class Meta:
        verbose_name = "علاقه‌مندی محصول"
        verbose_name_plural = "علاقه‌مندی‌های محصولات"
        constraints = [
            models.UniqueConstraint(
                fields=["product", "visitor_key"],
                name="unique_product_favorite_visitor",
            )
        ]
        indexes = [
            models.Index(fields=["product"]),
            models.Index(fields=["visitor_key"]),
        ]

    def __str__(self):
        return f"{self.product} — {self.visitor_key}"


class ProductVariant(models.Model):
    """
    تنوع محصول: رنگ + سایز + موجودی مستقل + SKU.
    """

    product = models.ForeignKey(
        Product,
        related_name="variants",
        on_delete=models.CASCADE,
        verbose_name="محصول",
    )
    color = models.CharField(max_length=60, verbose_name="رنگ")
    color_hex = models.CharField(
        max_length=7,
        default="#CCCCCC",
        validators=[
            RegexValidator(
                regex=r"^#[0-9A-Fa-f]{6}$",
                message="کد رنگ HEX باید به شکل #RRGGBB باشد.",
            )
        ],
        verbose_name="کد رنگ HEX",
    )
    size = models.CharField(max_length=20, verbose_name="سایز")
    sku = models.CharField(max_length=60, unique=True, verbose_name="شناسه کالا (SKU)")
    stock = models.PositiveIntegerField(default=0, verbose_name="موجودی")
    reserved_stock = models.PositiveIntegerField(default=0, verbose_name="رزرو شده")
    price_modifier = models.BigIntegerField(default=0, verbose_name="تغییر قیمت (تومان)")
    is_active = models.BooleanField(default=True, verbose_name="فعال")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "تنوع محصول (رنگ و سایز)"
        verbose_name_plural = "تنوع‌های محصول"
        unique_together = ("product", "color", "size")
        indexes = [
            models.Index(fields=["sku"]),
            models.Index(fields=["product", "color", "size"]),
        ]

    def __str__(self):
        return f"{self.product.name} — {self.color} — {self.size}"

    def clean(self):
        super().clean()
        if not re.match(r"^#[0-9A-Fa-f]{6}$", str(self.color_hex or "")):
            raise ValidationError(
                {"color_hex": "کد رنگ HEX باید به شکل #RRGGBB باشد."}
            )
        if self.stock < self.reserved_stock:
            raise ValidationError({"stock": "موجودی کل نمی‌تواند کمتر از موجودی رزروشده باشد."})
        if self.product_id and self.product.base_price + self.price_modifier < 0:
            raise ValidationError({"price_modifier": "قیمت نهایی واریانت نمی‌تواند منفی باشد."})

    @property
    def available_stock(self):
        """موجودی قابل فروش = موجودی کل − رزرو شده."""
        return max(self.stock - self.reserved_stock, 0)

    @property
    def original_price(self):
        return max(self.product.base_price + self.price_modifier, 0)

    @property
    def final_price(self):
        """قیمت نهایی فروش با اعمال آخرین قیمت پایه/واریانت و تخفیف فعال محصول."""
        return self.product.apply_discount(self.original_price)

    def reserve(self, quantity):
        """رزرو اتمیک موجودی با شرط در خود کوئری (بدون race condition)."""
        quantity = int(quantity)
        if quantity <= 0:
            return False
        with transaction.atomic():
            updated = ProductVariant.objects.filter(
                pk=self.pk,
                stock__gte=F("reserved_stock") + quantity,
            ).update(reserved_stock=F("reserved_stock") + quantity)
            if updated != 1:
                self.refresh_from_db(fields=["stock", "reserved_stock"])
                return False
            self.refresh_from_db(fields=["stock", "reserved_stock"])
            return True

    def release_reservation(self, quantity):
        """آزادسازی اتمیک رزرو موجودی (هرگز منفی نمی‌شود)."""
        quantity = int(quantity)
        if quantity <= 0:
            return True
        with transaction.atomic():
            updated = ProductVariant.objects.filter(
                pk=self.pk,
                reserved_stock__gte=quantity,
            ).update(reserved_stock=F("reserved_stock") - quantity)
            if updated != 1:
                # هرگز رزرو بیش از مقدار موجود را منفی نکن؛ مقدار را در صفر نگه دار
                # بدون دست‌زدن به سهم رزروهای دیگر.
                ProductVariant.objects.filter(pk=self.pk).update(
                    reserved_stock=Greatest(F("reserved_stock") - quantity, 0)
                )
            self.refresh_from_db(fields=["stock", "reserved_stock"])
            return True

    def confirm_sale(self, quantity):
        """تبدیل اتمیک رزرو به فروش قطعی (کاهش موجودی کل و رزرو)."""
        quantity = int(quantity)
        if quantity <= 0:
            return False
        with transaction.atomic():
            updated = ProductVariant.objects.filter(
                pk=self.pk,
                stock__gte=quantity,
                reserved_stock__gte=quantity,
            ).update(
                stock=F("stock") - quantity,
                reserved_stock=F("reserved_stock") - quantity,
            )
            self.refresh_from_db(fields=["stock", "reserved_stock"])
            return updated == 1


class ProductImage(models.Model):
    """
    تصاویر محصول. هر تصویر به یک Variant (رنگ) متصل است.
    """

    variant = models.ForeignKey(
        ProductVariant,
        related_name="images",
        on_delete=models.CASCADE,
        verbose_name="تنوع محصول",
    )
    image = models.ImageField(upload_to="products/", verbose_name="تصویر")
    alt_text = models.CharField(max_length=200, blank=True, verbose_name="متن جایگزین (Alt)")
    is_primary = models.BooleanField(default=False, verbose_name="تصویر اصلی")
    sort_order = models.PositiveIntegerField(default=0, verbose_name="ترتیب")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "تصویر محصول"
        verbose_name_plural = "تصاویر محصول"
        ordering = ["sort_order", "-created_at"]

    def __str__(self):
        return f"تصویر {self.variant}"