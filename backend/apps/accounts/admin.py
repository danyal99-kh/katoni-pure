from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.utils.html import format_html
from .models import Address, User


class AddressInline(admin.TabularInline):
    model = Address
    extra = 0
    fields = ("title", "recipient_name", "recipient_mobile", "province", "city", "address", "postal_code", "is_default")


@admin.register(Address)
class AddressAdmin(admin.ModelAdmin):
    list_display = ("user", "title", "recipient_name", "province", "city", "postal_code", "is_default", "updated_at")
    list_filter = ("is_default", "province", "city")
    search_fields = ("user__mobile", "recipient_name", "recipient_mobile", "address", "postal_code")


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    """مدیریت کاربران فروشگاه کاتونی پیور."""

    list_display = (
        "mobile",
        "get_full_name",
        "email",
        "is_staff",
        "is_active",
        "is_customer",
        "date_joined",
    )
    list_filter = ("is_staff", "is_active", "is_customer", "date_joined")
    search_fields = ("mobile", "first_name", "last_name", "email")
    ordering = ("-date_joined",)
    readonly_fields = ("date_joined", "last_login")
    inlines = [AddressInline]

    fieldsets = (
        (None, {"fields": ("mobile", "password")}),
        ("اطلاعات شخصی", {"fields": ("first_name", "last_name", "email")}),
        ("آدرس و محل سکونت", {"fields": ("default_address", "city", "province", "postal_code")}),
        ("وضعیت", {"fields": ("is_active", "is_staff", "is_superuser", "is_customer", "phone_verified")}),
        ("تاریخ‌ها", {"fields": ("date_joined", "last_login"), "classes": ("collapse",)}),
    )

    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("mobile", "password1", "password2", "is_staff", "is_active"),
            },
        ),
    )

    def get_full_name(self, obj):
        return obj.get_full_name() or "—"

    get_full_name.short_description = "نام کامل"