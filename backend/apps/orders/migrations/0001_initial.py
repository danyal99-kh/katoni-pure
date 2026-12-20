from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("catalog", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Order",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("order_number", models.CharField(db_index=True, max_length=24, unique=True, verbose_name="شماره سفارش")),
                ("guest_name", models.CharField(blank=True, max_length=200, verbose_name="نام گیرنده (مهمان)")),
                ("guest_mobile", models.CharField(blank=True, max_length=15, verbose_name="شماره موبایل (مهمان)")),
                ("guest_province", models.CharField(blank=True, max_length=100, verbose_name="استان")),
                ("guest_city", models.CharField(blank=True, max_length=100, verbose_name="شهر")),
                ("guest_address", models.TextField(blank=True, verbose_name="آدرس کامل")),
                ("guest_postal_code", models.CharField(blank=True, max_length=20, verbose_name="کد پستی")),
                ("shipping_cost", models.PositiveBigIntegerField(default=0, verbose_name="هزینه ارسال")),
                ("discount_amount", models.PositiveBigIntegerField(default=0, verbose_name="مبلغ تخفیف")),
                ("subtotal", models.PositiveBigIntegerField(default=0, verbose_name="جمع کالاها")),
                ("total_amount", models.PositiveBigIntegerField(default=0, verbose_name="مبلغ نهایی")),
                ("status", models.CharField(choices=[("awaiting_payment", "در انتظار پرداخت"), ("pending_review", "در انتظار بررسی"), ("approved", "تایید شده"), ("preparing", "در حال آماده‌سازی"), ("handed_to_post", "تحویل به پست"), ("shipped", "ارسال شده"), ("delivered", "تحویل شده"), ("cancelled", "لغو شده")], default="awaiting_payment", max_length=30, verbose_name="وضعیت سفارش")),
                ("payment_status", models.CharField(choices=[("pending", "در انتظار"), ("successful", "موفق"), ("failed", "ناموفق"), ("cancelled", "لغو شده"), ("refunded", "بازپرداخت شده")], default="pending", max_length=20, verbose_name="وضعیت پرداخت")),
                ("cancellation_reason", models.TextField(blank=True, verbose_name="دلیل لغو")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("user", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="orders", to="accounts.user", verbose_name="کاربر")),
            ],
            options={
                "verbose_name": "سفارش",
                "verbose_name_plural": "سفارش‌ها",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="OrderItem",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("product_name_snapshot", models.CharField(max_length=200, verbose_name="نام محصول (سناشپوت)")),
                ("color", models.CharField(max_length=60, verbose_name="رنگ")),
                ("size", models.CharField(max_length=20, verbose_name="سایز")),
                ("quantity", models.PositiveIntegerField(default=1, verbose_name="تعداد")),
                ("unit_price", models.PositiveBigIntegerField(verbose_name="قیمت واحد در زمان خرید")),
                ("total_price", models.PositiveBigIntegerField(verbose_name="جمع قیمت آیتم")),
                ("order", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="orders.order", verbose_name="سفارش")),
                ("variant", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="catalog.productvariant", verbose_name="تنوع محصول")),
            ],
            options={
                "verbose_name": "آیتم سفارش",
                "verbose_name_plural": "آیتم‌های سفارش",
            },
        ),
    ]