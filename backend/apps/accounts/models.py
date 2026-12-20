from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models, transaction


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, mobile, password=None, **extra_fields):
        if not mobile:
            raise ValueError("شماره موبایل الزامی است.")

        user = self.model(mobile=mobile, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, mobile, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("is_customer", False)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")

        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self.create_user(mobile, password, **extra_fields)


class User(AbstractUser):
    username = None

    email = models.EmailField(blank=True, verbose_name="ایمیل")
    mobile = models.CharField(max_length=15, unique=True, verbose_name="شماره موبایل")
    first_name = models.CharField(max_length=100, blank=True, verbose_name="نام")
    last_name = models.CharField(
        max_length=100, blank=True, verbose_name="نام خانوادگی"
    )
    default_address = models.TextField(blank=True, verbose_name="آدرس پیش‌فاکتور ارسال")
    postal_code = models.CharField(max_length=20, blank=True, verbose_name="کد پستی")
    city = models.CharField(max_length=100, blank=True, verbose_name="شهر")
    province = models.CharField(max_length=100, blank=True, verbose_name="استان")
    phone_verified = models.BooleanField(default=False, verbose_name="تأیید شده")
    is_customer = models.BooleanField(default=True, verbose_name="مشتری")

    objects = UserManager()

    USERNAME_FIELD = "mobile"
    REQUIRED_FIELDS = ["email", "first_name", "last_name"]

    class Meta:
        verbose_name = "کاربر"
        verbose_name_plural = "کاربران"
        ordering = ["-date_joined"]

    def __str__(self):
        return self.mobile

    def get_full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.mobile


class Address(models.Model):
    """آدرس‌های ذخیره‌شده مشتری (هر آدرس متعلق به یک کاربر مشخص است)."""

    user = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="addresses",
        verbose_name="کاربر",
    )
    title = models.CharField(max_length=60, blank=True, default="", verbose_name="عنوان آدرس")
    recipient_name = models.CharField(max_length=200, blank=True, verbose_name="نام گیرنده")
    recipient_mobile = models.CharField(max_length=15, blank=True, verbose_name="موبایل گیرنده")
    province = models.CharField(max_length=100, verbose_name="استان")
    city = models.CharField(max_length=100, verbose_name="شهر")
    address = models.TextField(verbose_name="نشانی کامل")
    postal_code = models.CharField(max_length=20, verbose_name="کد پستی")
    is_default = models.BooleanField(default=False, verbose_name="آدرس پیش‌فرض")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="ایجاد شده در")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="به‌روزرسانی شده در")

    class Meta:
        verbose_name = "آدرس"
        verbose_name_plural = "آدرس‌ها"
        ordering = ["-is_default", "-updated_at"]
        indexes = [
            models.Index(fields=["user", "-is_default"]),
        ]

    def __str__(self):
        return f"{self.title or self.city} — {self.address[:40]}"

    def save(self, *args, **kwargs):
        with transaction.atomic():
            has_other = (
                Address.objects.filter(user_id=self.user_id)
                .exclude(pk=self.pk)
                .exists()
            )
            if self.is_default or not has_other:
                self.is_default = True
                Address.objects.filter(
                    user_id=self.user_id, is_default=True
                ).exclude(pk=self.pk).update(is_default=False)
            super().save(*args, **kwargs)
            if self.is_default and self.user_id:
                User.objects.filter(pk=self.user_id).update(
                    default_address=self.address,
                    province=self.province,
                    city=self.city,
                    postal_code=self.postal_code,
                )
