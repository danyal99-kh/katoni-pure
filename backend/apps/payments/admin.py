from django.contrib import admin
from django.utils.html import format_html
from .models import PaymentTransaction


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    """مدیریت تراکنش‌های پرداخت."""

    list_display = (
        "transaction_id",
        "order",
        "amount",
        "status_badge",
        "provider",
        "created_at",
    )
    list_filter = ("status", "provider", "created_at")
    search_fields = ("transaction_id", "order__order_number", "reference_id")
    readonly_fields = (
        "transaction_id",
        "order",
        "amount",
        "provider",
        "callback_data",
        "error_message",
        "created_at",
        "updated_at",
    )
    date_hierarchy = "created_at"
    actions = ["mark_successful", "mark_failed", "mark_refunded"]

    def status_badge(self, obj):
        colors = {
            "pending": "#ffc107",
            "successful": "#28a745",
            "failed": "#dc3545",
            "cancelled": "#6c757d",
            "refunded": "#6610f2",
        }

        return format_html(
            '<span style="color:{}; font-weight:bold">{}</span>',
            colors.get(obj.status, "#000"),
            obj.get_status_display(),
        )

    status_badge.short_description = "وضعیت پرداخت"

    @admin.action(description="علامت‌گذاری به عنوان موفق")
    def mark_successful(self, request, queryset):
        updated = queryset.filter(status="pending").update(status="successful")
        self.message_user(request, f"{updated} تراکنش به حالت موفق تغییر کرد.")

    @admin.action(description="علامت‌گذاری به عنوان ناموفق")
    def mark_failed(self, request, queryset):
        updated = queryset.filter(status="pending").update(status="failed")
        self.message_user(request, f"{updated} تراکنش به حالت ناموفق تغییر کرد.")

    @admin.action(description="علامت‌گذاری به عنوان بازپرداخت شده")
    def mark_refunded(self, request, queryset):
        updated = queryset.update(status="refunded")
        self.message_user(request, f"{updated} تراکنش به حالت بازپرداخت شده تغییر کرد.")