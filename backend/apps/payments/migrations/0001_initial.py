from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("orders", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="PaymentTransaction",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("transaction_id", models.CharField(db_index=True, max_length=100, unique=True, verbose_name="شناسه تراکنش")),
                ("reference_id", models.CharField(blank=True, max_length=100, verbose_name="참조/مرجع درگاه")),
                ("amount", models.PositiveBigIntegerField(verbose_name="مبلغ تراکنش (تومان)")),
                ("status", models.CharField(choices=[("pending", "در انتظار"), ("successful", "موفق"), ("failed", "ناموفق"), ("cancelled", "لغو شده"), ("refunded", "بازپرداخت شده")], default="pending", max_length=20, verbose_name="وضعیت پرداخت")),
                ("provider", models.CharField(default="placeholder", max_length=50, verbose_name="ducible پرداخت")),
                ("callback_data", models.JSONField(blank=True, null=True, verbose_name="پاسخ درگاه")),
                ("error_message", models.TextField(blank=True, verbose_name="پیام خطا")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("order", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="transactions", to="orders.order", verbose_name="سفارش")),
            ],
            options={
                "verbose_name": "تراکنش پرداخت",
                "verbose_name_plural": "تراکنش‌های پرداخت",
                "ordering": ["-created_at"],
            },
        ),
    ]