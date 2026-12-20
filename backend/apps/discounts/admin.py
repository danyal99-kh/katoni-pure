from django.contrib import admin
from django.utils.html import format_html
from .models import DiscountCode


@admin.register(DiscountCode)
class DiscountCodeAdmin(admin.ModelAdmin):
    """مدیریت کدهای تخفیف."""

    list_display = (
        "code",
        "type_badge",
        "value",
        "starts_at",
        "ends_at",
        "min_order_amount",
        "max_uses",
        "used_count",
        "is_active_badge",
    )
    list_filter = ("type", "is_active", "starts_at", "ends_at")
    search_fields = ("code",)
    ordering = ("-created_at",)
    date_hierarchy = "created_at"
    actions = ["activate_discounts", "deactivate_discounts"]

    fieldsets = (
        ("کد و نوع", {"fields": ("code", "type", "value")}),
        ("مدت زمان", {"fields": ("starts_at", "ends_at")}),
        ("محدودیت‌ها", {"fields": ("min_order_amount", "max_uses", "max_uses_per_user", "used_count")}),
        ("حلقة اثر", {"fields": ("is_active", "applies_to_all")}),
    )

    def type_badge(self, obj):
        color = "#28a745" if obj.type == "percentage" else "#17a2b8"
        return format_html(
            '<span style="color:{}; font-weight:bold">{}</span>',
            color,
            obj.get_type_display(),
        )

    type_badge.short_description = "نوع تخفیف"

    def is_active_badge(self, obj):
        color = "#28a745" if obj.is_active else "#dc3545"
        text = "فعال" if obj.is_active else "غیرفعال"
        return format_html('<span style="color:{}; font-weight:bold">{}</span>', color, text)

    is_active_badge.short_description = "وضعیت"

    @admin.action(description="فعال‌سازی کدهای تخفیف انتخاب‌شده")
    def activate_discounts(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} کد تخفیف فعال شد.")

    @admin.action(description="غیرفعال‌سازی کدهای تخفیف انتخاب‌شده")
    def deactivate_discounts(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} کد تخفیف غیرفعال شد.")