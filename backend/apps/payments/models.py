"""
مدل‌های پرداخت KATONI PURE — تراکنش‌های درگاه پرداخت (زرین‌پال).
"""

from django.db import models
from apps.orders.models import Order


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