import django
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        migrations.CreateModel(
            name="User",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("password", models.CharField(max_length=128, verbose_name="password")),
                ("last_login", models.DateTimeField(blank=True, null=True, verbose_name="last login")),
                ("is_superuser", models.BooleanField(default=False, verbose_name="superuser status")),
                ("is_staff", models.BooleanField(default=False, verbose_name="staff status")),
                ("is_active", models.BooleanField(default=True, verbose_name="active")),
                ("date_joined", models.DateTimeField(default=django.utils.timezone.now, verbose_name="date joined")),
                ("email", models.EmailField(blank=True, max_length=254, verbose_name="ایمیل")),
                ("mobile", models.CharField(max_length=15, unique=True, verbose_name="شماره موبایل")),
                ("first_name", models.CharField(blank=True, max_length=100, verbose_name="نام")),
                ("last_name", models.CharField(blank=True, max_length=100, verbose_name="نام خانوادگی")),
                ("default_address", models.TextField(blank=True, verbose_name="آدرس پیش‌فارس ارسال")),
                ("postal_code", models.CharField(blank=True, max_length=20, verbose_name="کد پستی")),
                ("city", models.CharField(blank=True, max_length=100, verbose_name="شهر")),
                ("province", models.CharField(blank=True, max_length=100, verbose_name="استان")),
                ("phone_verified", models.BooleanField(default=False, verbose_name="تأیید شده")),
                ("is_customer", models.BooleanField(default=True, verbose_name="مشتری")),
                ("groups", models.ManyToManyField(blank=True, help_text="The groups this user belongs to.", related_name="user_set", related_query_name="user", to="auth.group", verbose_name="groups")),
                ("user_permissions", models.ManyToManyField(blank=True, help_text="Specific permissions for this user.", related_name="user_set", related_query_name="user", to="auth.permission", verbose_name="user permissions")),
            ],
            options={
                "verbose_name": "کاربر",
                "verbose_name_plural": "کاربران",
                "ordering": ["-date_joined"],
            },
            managers=[
                ("objects", django.contrib.auth.models.UserManager()),
            ],
        ),
    ]
