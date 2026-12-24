"""
مدل‌های پرداخت KATONI PURE:
- PaymentTransaction: تراکنش‌های درگاه آنلاین (زرین‌پال)
- CardTransferPayment: درخواست پرداخت کارت‌به‌کارت با تایید مدیر
- CardTransferPaymentStatusHistory: تاریخچه تغییر وضعیت درخواست‌های کارت‌به‌کارت
"""

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.orders.models import Order
from .storage import private_receipt_storage


def receipt_upload_path(instance, filename):
    """نام تصادفی و امن برای رسید؛ نام اصلی کاربر هرگز استفاده نمی‌شود."""
    return f"receipts/{timezone.now():%Y/%m}/{uuid.uuid4().hex}.jpg"


class PaymentTransaction(models.Model):
    STATUS_CHOICES = [
        ("pending", "در انتظار"),
        ("successful", "موفق"),
        ("failed", "ناموفق"),
        ("cancelled", "لغو شده"),
        ("refunded", "بازپرداخت شده"),
    ]

    order = models.ForeignKey(Order, related_name="transactions", on_delete=models.CASCADE, verbose_name="سفارش")
    transaction_id = models.CharField(max_length=100, unique=True, db_index=True, verbose_name="شناسه تراکنش")
    reference_id = models.CharField(max_length=100, blank=True, verbose_name="شناسه مرجع درگاه")
    amount = models.PositiveBigIntegerField(verbose_name="مبلغ تراکنش (تومان)")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending", verbose_name="وضعیت پرداخت")
    provider = models.CharField(max_length=50, default="unconfigured", verbose_name="درگاه پرداخت")
    callback_data = models.JSONField(null=True, blank=True, verbose_name="پاسخ درگاه")
    error_message = models.TextField(blank=True, verbose_name="پیام خطا")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "تراکنش پرداخت"
        verbose_name_plural = "تراکنش‌های پرداخت"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.transaction_id} — {self.amount} تومان"


class CardTransferPayment(models.Model):
    """درخواست پرداخت کارت‌به‌کارت؛ وضعیت فقط از طریق سرویس‌های سمت سرور تغییر می‌کند."""

    STATUS_AWAITING_PAYMENT = "awaiting_payment"
    STATUS_PENDING_REVIEW = "pending_review"
    STATUS_APPROVED = "approved"
    STATUS_REJECTED = "rejected"
    STATUS_CANCELLED = "cancelled"

    STATUS_CHOICES = [
        (STATUS_AWAITING_PAYMENT, "در انتظار پرداخت"),
        (STATUS_PENDING_REVIEW, "در انتظار بررسی"),
        (STATUS_APPROVED, "تایید شده"),
        (STATUS_REJECTED, "رد شده"),
        (STATUS_CANCELLED, "لغو شده"),
    ]
    ACTIVE_STATUSES = (
        STATUS_AWAITING_PAYMENT,
        STATUS_PENDING_REVIEW,
        STATUS_APPROVED,
    )

    order = models.ForeignKey(
        Order,
        related_name="card_payments",
        on_delete=models.CASCADE,
        verbose_name="سفارش",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="card_payments",
        verbose_name="کاربر",
    )
    payment_code = models.CharField(
        max_length=40,
        unique=True,
        editable=False,
        verbose_name="کد پیگیری درخواست",
    )
    status = models.CharField(
        max_length=24,
        choices=STATUS_CHOICES,
        default=STATUS_AWAITING_PAYMENT,
        db_index=True,
        verbose_name="وضعیت",
    )
    expected_amount = models.PositiveBigIntegerField(verbose_name="مبلغ مورد انتظار سفارش (تومان)")
    paid_amount = models.PositiveBigIntegerField(null=True, blank=True, verbose_name="مبلغ واریز شده (تومان)")
    amount_mismatch = models.BooleanField(default=False, verbose_name="عدم تطابق مبلغ")
    tracking_code = models.CharField(max_length=100, blank=True, default="", verbose_name="شماره پیگیری / کد مرجع")
    paid_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان واریز اعلامی مشتری")
    receipt_image = models.FileField(
        upload_to=receipt_upload_path,
        storage=private_receipt_storage,
        blank=True,
        max_length=255,
        verbose_name="تصویر رسید",
    )
    receipt_width = models.PositiveIntegerField(null=True, blank=True, verbose_name="عرض تصویر")
    receipt_height = models.PositiveIntegerField(null=True, blank=True, verbose_name="ارتفاع تصویر")
    submitted_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان ارسال رسید")
    rejection_reason = models.TextField(blank=True, default="", verbose_name="دلیل رد")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_card_payments",
        verbose_name="بررسی‌کننده",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان بررسی")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "پرداخت کارت‌به‌کارت"
        verbose_name_plural = "پرداخت‌های کارت‌به‌کارت"
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["status", "-created_at"]),
            models.Index(fields=["order", "status"]),
            models.Index(fields=["tracking_code"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["order"],
                condition=Q(status__in=["awaiting_payment", "pending_review", "approved"]),
                name="unique_active_card_payment_per_order",
            )
        ]

    def save(self, *args, **kwargs):
        if not self.payment_code:
            for _ in range(5):
                candidate = f"CP-{timezone.now():%y%m%d}-{uuid.uuid4().hex[:10].upper()}"
                if not CardTransferPayment.objects.filter(payment_code=candidate).exists():
                    self.payment_code = candidate
                    break
        super().save(*args, **kwargs)

    @property
    def is_active(self):
        return self.status in self.ACTIVE_STATUSES

    @property
    def has_receipt(self):
        return bool(self.receipt_image and self.receipt_image.name)

    def __str__(self):
        return f"{self.payment_code} — {self.order.order_number} — {self.get_status_display()}"


class CardTransferPaymentStatusHistory(models.Model):
    """تاریخچه غیرقابل بازنویسی تغییر وضعیت درخواست کارت‌به‌کارت."""

    payment = models.ForeignKey(
        CardTransferPayment,
        related_name="status_history",
        on_delete=models.CASCADE,
        verbose_name="درخواست پرداخت",
    )
    from_status = models.CharField(max_length=24, choices=CardTransferPayment.STATUS_CHOICES, blank=True)
    to_status = models.CharField(max_length=24, choices=CardTransferPayment.STATUS_CHOICES)
    note = models.CharField(max_length=500, blank=True, default="")
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="card_payment_status_changes",
        verbose_name="تغییردهنده",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="زمان ثبت")

    class Meta:
        verbose_name = "تاریخچه وضعیت پرداخت کارت‌به‌کارت"
        verbose_name_plural = "تاریخچه‌های وضعیت پرداخت کارت‌به‌کارت"
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.payment.payment_code}: {self.from_status or '—'} → {self.to_status}"
