"""
مدل‌های سفارش KATONI PURE:
- Order: سفارش (مهمان یا کاربر)
- OrderItem: آیتم سفارش (ثبت قیمت و واریانت در زمان خرید)
"""

from django.db import models
from django.conf import settings


class Order(models.Model):
    STATUS_CHOICES = [
        ("awaiting_payment", "در انتظار پرداخت"),
        ("pending_review", "در انتظار بررسی"),
        ("approved", "تایید شده"),
        ("preparing", "در حال آماده‌سازی"),
        ("ready_to_ship", "آماده ارسال"),
        ("handed_to_post", "تحویل به شرکت حمل‌ونقل"),
        ("shipped", "ارسال شده"),
        ("delivered", "تحویل شده"),
        ("cancelled", "لغو شده"),
    ]

    PAYMENT_STATUS_CHOICES = [
        ("pending", "در انتظار"),
        ("successful", "موفق"),
        ("failed", "ناموفق"),
        ("cancelled", "لغو شده"),
        ("refunded", "بازپرداخت شده"),
    ]

    order_number = models.CharField(max_length=24, unique=True, db_index=True, verbose_name="شماره سفارش")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="orders",
        verbose_name="کاربر",
    )
    # Guest checkout fields
    guest_name = models.CharField(max_length=200, blank=True, verbose_name="نام گیرنده (مهمان)")
    guest_mobile = models.CharField(max_length=15, blank=True, verbose_name="شماره موبایل (مهمان)")
    guest_province = models.CharField(max_length=100, blank=True, verbose_name="استان")
    guest_city = models.CharField(max_length=100, blank=True, verbose_name="شهر")
    guest_address = models.TextField(blank=True, verbose_name="آدرس کامل")
    guest_postal_code = models.CharField(max_length=20, blank=True, verbose_name="کد پستی")

    shipping_cost = models.PositiveBigIntegerField(default=0, verbose_name="هزینه ارسال")
    discount_amount = models.PositiveBigIntegerField(default=0, verbose_name="مبلغ تخفیف")
    subtotal = models.PositiveBigIntegerField(default=0, verbose_name="جمع کالاها")
    total_amount = models.PositiveBigIntegerField(default=0, verbose_name="مبلغ نهایی")

    discount = models.ForeignKey(
        "discounts.DiscountCode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="orders",
        verbose_name="کد تخفیف",
    )
    inventory_state = models.CharField(
        max_length=20,
        choices=[
            ("none", "بدون رزرو"),
            ("reserved", "رزرو شده"),
            ("sold", "فروخته شده"),
            ("released", "آزاد شده"),
        ],
        default="none",
        verbose_name="وضعیت موجودی",
    )
    reservation_expires_at = models.DateTimeField(null=True, blank=True, verbose_name="انقضای رزرو")
    idempotency_key = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        unique=True,
        verbose_name="کلید یکتایی درخواست",
    )
    guest_token = models.CharField(
        max_length=64,
        blank=True,
        db_index=True,
        verbose_name="توکن پرداخت مهمان",
    )

    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="awaiting_payment", verbose_name="وضعیت سفارش")
    payment_status = models.CharField(max_length=20, choices=PAYMENT_STATUS_CHOICES, default="pending", verbose_name="وضعیت پرداخت")
    cancellation_reason = models.TextField(blank=True, verbose_name="دلیل لغو")
    paid_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تایید پرداخت")
    admin_note = models.TextField(blank=True, verbose_name="توضیحات مدیر")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "سفارش"
        verbose_name_plural = "سفارش‌ها"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["order_number"]),
            models.Index(fields=["user"]),
            models.Index(fields=["status", "payment_status"]),
        ]

    def save(self, *args, **kwargs):
        if not self.order_number:
            import uuid
            from django.utils import timezone
            self.order_number = f"FRV-{timezone.now():%y%m%d}-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.order_number


class OrderItem(models.Model):
    order = models.ForeignKey(Order, related_name="items", on_delete=models.CASCADE, verbose_name="سفارش")
    variant = models.ForeignKey("catalog.ProductVariant", on_delete=models.PROTECT, verbose_name="تنوع محصول")
    product_name_snapshot = models.CharField(max_length=200, verbose_name="نام محصول (ثبت‌شده در زمان خرید)")
    color = models.CharField(max_length=60, verbose_name="رنگ")
    size = models.CharField(max_length=20, verbose_name="سایز")
    quantity = models.PositiveIntegerField(default=1, verbose_name="تعداد")
    unit_price = models.PositiveBigIntegerField(verbose_name="قیمت واحد در زمان خرید")
    total_price = models.PositiveBigIntegerField(verbose_name="جمع قیمت آیتم")

    class Meta:
        verbose_name = "آیتم سفارش"
        verbose_name_plural = "آیتم‌های سفارش"

    def __str__(self):
        return f"{self.order.order_number} — {self.product_name_snapshot}"

class OrderStatusHistory(models.Model):
    """تاریخچه تغییر وضعیت سفارش؛ رکوردها هرگز بازنویسی نمی‌شوند."""

    order = models.ForeignKey(
        Order,
        related_name="status_history",
        on_delete=models.CASCADE,
        verbose_name="سفارش",
    )
    from_status = models.CharField(
        max_length=30, choices=Order.STATUS_CHOICES, blank=True, verbose_name="وضعیت قبلی"
    )
    to_status = models.CharField(
        max_length=30, choices=Order.STATUS_CHOICES, verbose_name="وضعیت جدید"
    )
    note = models.CharField(max_length=255, blank=True, verbose_name="توضیح")
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="order_status_changes",
        verbose_name="تغییردهنده",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="زمان ثبت")

    class Meta:
        verbose_name = "تاریخچه وضعیت سفارش"
        verbose_name_plural = "تاریخچه‌های وضعیت سفارش"
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.order.order_number}: {self.from_status or '—'} → {self.to_status}"


class Shipment(models.Model):
    """اطلاعات ارسال و رهگیری هر سفارش به‌صورت مستقل از سفارش."""

    CARRIER_CHOICES = [
        ("post", "پست ایران"),
        ("tipax", "تیپاکس"),
        ("chapar", "چاپار"),
        ("alopeyk", "الوپیک"),
        ("snapp", "اسنپ‌باکس"),
        ("other", "سایر"),
    ]

    TRACKING_URLS = {
        "post": "https://tracking.post.ir/?id={code}",
        "tipax": "https://www.tipax.ir/track?code={code}",
        "chapar": "https://chapar.ir/track/{code}",
        "alopeyk": "https://alopeyk.com/tracking/{code}",
        "snapp": "https://snappbox.com/track/{code}",
    }

    order = models.OneToOneField(
        Order,
        related_name="shipment",
        on_delete=models.CASCADE,
        verbose_name="سفارش",
    )
    carrier = models.CharField(
        max_length=30, choices=CARRIER_CHOICES, default="post", verbose_name="شرکت حمل‌ونقل"
    )
    tracking_code = models.CharField(max_length=100, blank=True, verbose_name="کد رهگیری پستی")
    shipped_at = models.DateTimeField(null=True, blank=True, verbose_name="تاریخ ارسال")
    notes = models.TextField(blank=True, verbose_name="توضیحات ارسال")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="ایجاد شده در")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="به‌روزرسانی شده در")

    class Meta:
        verbose_name = "اطلاعات ارسال"
        verbose_name_plural = "اطلاعات ارسال سفارش‌ها"

    def __str__(self):
        return f"{self.order.order_number} — {self.get_carrier_display()} — {self.tracking_code}"

    @property
    def tracking_url(self):
        code = (self.tracking_code or "").strip()
        template = self.TRACKING_URLS.get(self.carrier)
        if not code or not template:
            return ""
        from urllib.parse import quote_plus
        return template.format(code=quote_plus(code))
