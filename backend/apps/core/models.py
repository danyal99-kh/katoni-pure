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