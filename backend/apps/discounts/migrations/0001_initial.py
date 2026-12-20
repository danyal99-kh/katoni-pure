from django.db import migrations, models
import django.utils.timezone


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="DiscountCode",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("code", models.CharField(db_index=True, max_length=40, unique=True, verbose_name="کد تخفیف")),
                ("type", models.CharField(choices=[("percentage", "درصدی"), ("fixed", "مبلغ ثابت")], max_length=20, verbose_name="نوع تخفیف")),
                ("value", models.PositiveIntegerField(verbose_name="مقدار تخفیف")),
                ("starts_at", models.DateTimeField(verbose_name="تاریخ شروع")),
                ("ends_at", models.DateTimeField(verbose_name="تاریخ پایان")),
                ("min_order_amount", models.PositiveBigIntegerField(default=0, verbose_name="حداقل مبلغ خرید")),
                ("max_uses", models.BigIntegerField(blank=True, null=True, verbose_name="حداکثر تعداد استفاده")),
                ("max_uses_per_user", models.PositiveIntegerField(default=1, verbose_name="حد استفاده برای هر کاربر")),
                ("used_count", models.PositiveIntegerField(default=0, verbose_name="تعداد استفاده شده")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("applies_to_all", models.BooleanField(default=True, verbose_name="اعمال به همه محصولات")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "verbose_name": "کد تخفیف",
                "verbose_name_plural": "کدهای تخفیف",
                "ordering": ["-created_at"],
            },
        ),
    ]