"""
مدل کد تخفیف KATONI PURE.
"""

from django.db import models
from django.utils import timezone


class DiscountCode(models.Model):
    TYPE_CHOICES = [
        ("percentage", "درصدی"),
        ("fixed", "مبلغ ثابت"),
    ]

    code = models.CharField(max_length=40, unique=True, db_index=True, verbose_name="کد تخفیف")
    type = models.CharField(max_length=20, choices=TYPE_CHOICES, verbose_name="نوع تخفیف")
    value = models.PositiveIntegerField(verbose_name="مقدار تخفیف")

    starts_at = models.DateTimeField(verbose_name="تاریخ شروع")
    ends_at = models.DateTimeField(verbose_name="تاریخ پایان")

    min_order_amount = models.PositiveBigIntegerField(default=0, verbose_name="حداقل مبلغ خرید")
    max_uses = models.PositiveIntegerField(null=True, blank=True, verbose_name="حداکثر تعداد استفاده")
    max_uses_per_user = models.PositiveIntegerField(default=1, verbose_name="حد استفاده برای هر کاربر")
    used_count = models.PositiveIntegerField(default=0, verbose_name="تعداد استفاده شده")

    is_active = models.BooleanField(default=True, verbose_name="فعال")
    applies_to_all = models.BooleanField(default=True, verbose_name="اعمال به همه محصولات")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "کد تخفیف"
        verbose_name_plural = "کدهای تخفیف"
        ordering = ["-created_at"]

    def __str__(self):
        return self.code

    def is_valid(self):
        now = timezone.now()
        return (
            self.is_active
            and self.starts_at <= now <= self.ends_at
            and (self.max_uses is None or self.used_count < self.max_uses)
        )