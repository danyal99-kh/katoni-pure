from django.db import migrations, models
import django.utils.timezone


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Banner",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200, verbose_name="عنوان بنر")),
                ("image_desktop", models.ImageField(upload_to="banners/", verbose_name="تصویر دسکتاپ")),
                ("image_mobile", models.ImageField(blank=True, null=True, upload_to="banners/", verbose_name="تصویر موبایل")),
                ("link_url", models.CharField(blank=True, max_length=255, verbose_name="لینک مقصد")),
                ("placement", models.CharField(choices=[("home_hero", "بنر اصلی صفحه اول"), ("home_side", "بنر کنار صفحه اول")], default="home_hero", max_length=30, verbose_name="مکان نمایش")),
                ("start_date", models.DateTimeField(verbose_name="تاریخ شروع نمایش")),
                ("end_date", models.DateTimeField(verbose_name="تاریخ پایان نمایش")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("sort_order", models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش")),
            ],
            options={
                "verbose_name": "بنر",
                "verbose_name_plural": "بنرها",
                "ordering": ["sort_order", "-start_date"],
            },
        ),
    ]