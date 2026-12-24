"""
مدل‌های مشترک و پایه استفاده‌شده در تمام اپ‌ها.
"""

from django.db import models
from django.conf import settings


class TimeStampedModel(models.Model):
    """مدل پایه دارای تاریخ ایجاد و آخرین به‌روزرسانی برای مدل‌های دیگر."""

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="ایجاد شده در")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="به‌روزرسانی شده در")

    class Meta:
        abstract = True


class AuditLog(TimeStampedModel):
    """
    ثبت عملیات مهم مدیر برای پاسخگویی امنیتی (Audit Trail).
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="کاربر",
    )
    action = models.CharField(max_length=100, verbose_name="عملیات")
    target_model = models.CharField(max_length=100, verbose_name="مدل هدف", blank=True)
    target_id = models.PositiveBigIntegerField(null=True, blank=True, verbose_name="شناسه هدف")
    details = models.JSONField(null=True, blank=True, verbose_name="جزئیات")
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name="آدرس IP")

    class Meta:
        verbose_name = "ثبت فعالیت مدیر"
        verbose_name_plural = "ثبت فعالیت‌های مدیر"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action} — {self.user} — {self.created_at}"


class StoreSetting(TimeStampedModel):
    """تنظیمات فروشگاه (تک‌رکوردی) برای ارسال، اطلاعات تماس و پیکربندی نمایش."""

    store_name = models.CharField(max_length=120, default="KATONI PURE", verbose_name="نام فروشگاه")
    phone = models.CharField(max_length=40, blank=True, default="", verbose_name="تلفن")
    email = models.EmailField(blank=True, default="", verbose_name="ایمیل")
    address = models.TextField(blank=True, default="", verbose_name="نشانی")
    instagram = models.CharField(max_length=255, blank=True, default="", verbose_name="اینستاگرام")
    telegram = models.CharField(max_length=255, blank=True, default="", verbose_name="تلگرام")
    whatsapp = models.CharField(max_length=255, blank=True, default="", verbose_name="واتساپ")
    shipping_cost = models.PositiveBigIntegerField(default=0, verbose_name="هزینه ارسال (تومان)")
    free_shipping_threshold = models.PositiveBigIntegerField(
        default=3_000_000,
        verbose_name="سقف ارسال رایگان (تومان)",
    )
    announcement = models.CharField(
        max_length=255,
        blank=True,
        default="ارسال رایگان برای سفارش‌های بالای ۳ میلیون تومان",
        verbose_name="متن نوار اعلان",
    )
    support_hours = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name="ساعات پاسخگویی پشتیبانی",
    )
    shipping_methods = models.TextField(
        blank=True,
        default="",
        verbose_name="روش‌های ارسال",
        help_text="هر روش ارسال را در یک خط بنویسید.",
    )
    delivery_time = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name="زمان تقریبی تحویل",
    )
    about_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن صفحه درباره ما",
        help_text="در صورت خالی بودن، متن پیش‌فرض صفحه درباره ما نمایش داده می‌شود.",
    )
    terms_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن قوانین و مقررات",
        help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید. خالی بودن یعنی نمایش متن پیش‌فرض.',
    )
    privacy_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن حریم خصوصی",
        help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید.',
    )
    shipping_policy_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن شرایط ارسال سفارش",
        help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید.',
    )
    return_policy_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن شرایط تعویض و مرجوعی",
        help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید.',
    )
    faq_items = models.JSONField(
        blank=True,
        default=list,
        verbose_name="سوالات متداول",
        help_text="فهرستی از سوال و پاسخ‌ها؛ در صورت خالی بودن، سوالات پیش‌فرض نمایش داده می‌شود.",
    )
    size_guide_content = models.TextField(
        blank=True,
        default="",
        verbose_name="متن راهنمای انتخاب سایز",
        help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید. خالی بودن یعنی نمایش متن پیش‌فرض.',
    )
    size_chart = models.JSONField(
        blank=True,
        default=list,
        verbose_name="جدول راهنمای سایزبندی",
        help_text="فهرستی از ردیف‌های سایز، طول پا (سانتی‌متر) و توضیح؛ فقط بر اساس منابع معتبر یا بررسی محصولات وارد شود.",
    )
    # پرداخت کارت‌به‌کارت (تایید مدیر) — تمام اطلاعات از پنل مدیریت تنظیم می‌شود.
    card_payment_enabled = models.BooleanField(
        default=False,
        verbose_name="فعال بودن پرداخت کارت‌به‌کارت",
    )
    card_payment_account_name = models.CharField(
        max_length=120,
        blank=True,
        default="",
        verbose_name="نام صاحب حساب",
    )
    card_payment_bank_name = models.CharField(
        max_length=120,
        blank=True,
        default="",
        verbose_name="نام بانک",
    )
    card_payment_card_number = models.CharField(
        max_length=32,
        blank=True,
        default="",
        verbose_name="شماره کارت",
    )
    card_payment_instructions = models.TextField(
        blank=True,
        default="",
        verbose_name="راهنمای پرداخت کارت‌به‌کارت",
    )

    class Meta:
        verbose_name = "تنظیمات فروشگاه"
        verbose_name_plural = "تنظیمات فروشگاه"

    def __str__(self):
        return self.store_name

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def calculate_shipping(self, subtotal):
        subtotal = int(subtotal or 0)
        if subtotal <= 0:
            return 0
        if self.free_shipping_threshold and subtotal >= self.free_shipping_threshold:
            return 0
        return int(self.shipping_cost or 0)

    def card_payment_available(self):
        """آیا پرداخت کارت‌به‌کارت از طرف مدیر فعال و به‌طور کامل پیکربندی شده است؟"""
        raw = str(self.card_payment_card_number or "").translate(
            str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
        )
        card_number = "".join(ch for ch in raw if ch not in " -")
        return bool(
            self.card_payment_enabled
            and str(self.card_payment_account_name or "").strip()
            and str(self.card_payment_bank_name or "").strip()
            and len(card_number) == 16
            and card_number.isdigit()
        )


class NewsletterSubscriber(TimeStampedModel):
    """عضو خبرنامه فروشگاه (ثبت واقعی از فرم صفحه اصلی)."""

    email = models.EmailField(unique=True, verbose_name="ایمیل")
    is_active = models.BooleanField(default=True, verbose_name="فعال")
    source = models.CharField(
        max_length=40, blank=True, default="homepage", verbose_name="منبع عضویت"
    )

    class Meta:
        verbose_name = "عضو خبرنامه"
        verbose_name_plural = "اعضای خبرنامه"
        ordering = ["-created_at"]

    def __str__(self):
        return self.email

class CustomerNotification(TimeStampedModel):
    """اعلان درون‌پنلی مشتری درباره رویدادهای مهم سفارش و پرداخت."""

    KIND_CHOICES = [
        ("card_payment_submitted", "رسید کارت‌به‌کارت ثبت شد"),
        ("card_payment_approved", "پرداخت کارت‌به‌کارت تایید شد"),
        ("card_payment_rejected", "رسید کارت‌به‌کارت رد شد"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        verbose_name="کاربر",
    )
    order = models.ForeignKey(
        "orders.Order",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="notifications",
        verbose_name="سفارش",
    )
    kind = models.CharField(max_length=40, choices=KIND_CHOICES, verbose_name="نوع اعلان")
    title = models.CharField(max_length=160, verbose_name="عنوان")
    message = models.TextField(verbose_name="متن اعلان")
    metadata = models.JSONField(null=True, blank=True, verbose_name="اطلاعات تکمیلی")
    is_read = models.BooleanField(default=False, verbose_name="خوانده شده")

    class Meta:
        verbose_name = "اعلان مشتری"
        verbose_name_plural = "اعلان‌های مشتریان"
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["user", "is_read", "-created_at"]),
        ]

    def __str__(self):
        return f"{self.user} — {self.title}"
