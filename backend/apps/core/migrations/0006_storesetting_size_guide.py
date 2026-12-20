# Generated manually for KATONI PURE — additive fields for size guide

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0005_storesetting_about_content_and_more"),
    ]

    operations = [
        migrations.AlterField(
            model_name="storesetting",
            name="store_name",
            field=models.CharField(
                default="KATONI PURE", max_length=120, verbose_name="نام فروشگاه"
            ),
        ),
        migrations.AddField(
            model_name="storesetting",
            name="size_guide_content",
            field=models.TextField(
                blank=True,
                default="",
                help_text='برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید. خالی بودن یعنی نمایش متن پیش‌فرض.',
                verbose_name="متن راهنمای انتخاب سایز",
            ),
        ),
        migrations.AddField(
            model_name="storesetting",
            name="size_chart",
            field=models.JSONField(
                blank=True,
                default=list,
                help_text="فهرستی از ردیف‌های سایز، طول پا (سانتی‌متر) و توضیح؛ فقط بر اساس منابع معتبر یا بررسی محصولات وارد شود.",
                verbose_name="جدول راهنمای سایزبندی",
            ),
        ),
    ]
