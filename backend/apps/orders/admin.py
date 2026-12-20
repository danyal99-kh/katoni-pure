from django.contrib import admin
from django.utils.html import format_html
from .models import Order, OrderItem, OrderStatusHistory, Shipment
from .services import cancel_order, record_order_status


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ("product_name_snapshot", "color", "size", "quantity", "unit_price", "total_price")
    can_delete = False


class ShipmentInline(admin.StackedInline):
    model = Shipment
    extra = 0
    max_num = 1
    fields = ("carrier", "tracking_code", "shipped_at", "notes")


class OrderStatusHistoryInline(admin.TabularInline):
    model = OrderStatusHistory
    extra = 0
    can_delete = False
    readonly_fields = ("from_status", "to_status", "note", "changed_by", "created_at")
    ordering = ("created_at", "id")

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    """مدیریت سفارش‌ها — تغییر وضعیت با ثبت تاریخچه و اطلاعات ارسال."""

    list_display = (
        "order_number",
        "get_customer",
        "guest_mobile",
        "status_badge",
        "payment_status_badge",
        "total_amount",
        "created_at",
    )
    list_filter = ("status", "payment_status", "created_at")
    search_fields = ("order_number", "guest_mobile", "user__mobile", "guest_name")
    readonly_fields = ("order_number", "created_at", "updated_at", "paid_at")
    date_hierarchy = "created_at"
    inlines = [OrderItemInline, ShipmentInline, OrderStatusHistoryInline]
    actions = [
        "mark_preparing",
        "mark_ready_to_ship",
        "mark_handed_to_post",
        "mark_shipped",
        "mark_delivered",
        "cancel_selected_orders",
    ]

    fieldsets = (
        ("شماره و مشتری", {"fields": ("order_number", "user", "guest_name", "guest_mobile")}),
        ("آدرس ارسال", {"fields": ("guest_province", "guest_city", "guest_address", "guest_postal_code")}),
        ("مبالغ", {"fields": ("subtotal", "discount_amount", "shipping_cost", "total_amount")}),
        ("وضعیت‌ها", {"fields": ("status", "payment_status", "paid_at", "cancellation_reason", "admin_note")}),
        ("تاریخ‌ها", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def save_model(self, request, obj, form, change):
        old_status = None
        if change and obj.pk:
            old_status = Order.objects.filter(pk=obj.pk).values_list("status", flat=True).first()
        super().save_model(request, obj, form, change)
        if old_status is None:
            OrderStatusHistory.objects.get_or_create(
                order=obj, to_status=obj.status, from_status="", defaults={"note": "ثبت سفارش"}
            )
        elif old_status != obj.status:
            record_order_status(obj, old_status, obj.status, note="تغییر وضعیت از پنل جنگو", changed_by=request.user)

    def get_customer(self, obj):
        if obj.user:
            return f"{obj.user.get_full_name() or obj.user.mobile} (کاربری)"
        return f"{obj.guest_name or 'ناشناس'} (مهمان)"

    get_customer.short_description = "مشتری"

    def status_badge(self, obj):
        colors = {
            "awaiting_payment": "#ffc107",
            "pending_review": "#17a2b8",
            "approved": "#28a745",
            "preparing": "#6f42c1",
            "ready_to_ship": "#0d6efd",
            "handed_to_post": "#fd7e14",
            "shipped": "#20c997",
            "delivered": "#198754",
            "cancelled": "#dc3545",
        }
        return format_html(
            '<span style="color:{}; font-weight:bold">{}</span>',
            colors.get(obj.status, "#000"),
            obj.get_status_display(),
        )

    status_badge.short_description = "وضعیت سفارش"

    def payment_status_badge(self, obj):
        colors = {
            "pending": "#ffc107",
            "successful": "#28a745",
            "failed": "#dc3545",
            "cancelled": "#6c757d",
            "refunded": "#6610f2",
        }
        return format_html(
            '<span style="color:{}; font-weight:bold">{}</span>',
            colors.get(obj.payment_status, "#000"),
            obj.get_payment_status_display(),
        )

    payment_status_badge.short_description = "وضعیت پرداخت"

    def _set_status(self, request, queryset, status, label):
        updated = 0
        for order in queryset.select_related():
            if order.payment_status != "successful" or order.status == "cancelled":
                continue
            if status != order.status:
                old = order.status
                order.status = status
                order.save(update_fields=["status", "updated_at"])
                record_order_status(order, old, status, note=label, changed_by=request.user)
                updated += 1
        self.message_user(request, f"{updated} سفارش به وضعیت «{label}» تغییر کرد.")

    @admin.action(description="تغییر وضعیت به: در حال آماده‌سازی")
    def mark_preparing(self, request, queryset):
        self._set_status(request, queryset, "preparing", "در حال آماده‌سازی")

    @admin.action(description="تغییر وضعیت به: آماده ارسال")
    def mark_ready_to_ship(self, request, queryset):
        self._set_status(request, queryset, "ready_to_ship", "آماده ارسال")

    @admin.action(description="تغییر وضعیت به: تحویل به شرکت حمل‌ونقل")
    def mark_handed_to_post(self, request, queryset):
        self._set_status(request, queryset, "handed_to_post", "تحویل به شرکت حمل‌ونقل")

    @admin.action(description="تغییر وضعیت به: ارسال‌شده")
    def mark_shipped(self, request, queryset):
        self._set_status(request, queryset, "shipped", "ارسال‌شده")

    @admin.action(description="تغییر وضعیت به: تحویل‌شده")
    def mark_delivered(self, request, queryset):
        self._set_status(request, queryset, "delivered", "تحویل‌شده")

    @admin.action(description="لغو سفارش‌های انتخاب‌شده")
    def cancel_selected_orders(self, request, queryset):
        updated = 0
        for order in queryset:
            if order.status != "cancelled":
                cancel_order(order, reason="لغو توسط مدیر از پنل مدیریت", changed_by=request.user)
                updated += 1
        self.message_user(request, f"{updated} سفارش لغو شد.")


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    """مدیریت آیتم‌های سفارش."""

    list_display = ("order", "product_name_snapshot", "color", "size", "quantity", "unit_price", "total_price")
    list_filter = ("order__status", "color", "size")
    search_fields = ("order__order_number", "product_name_snapshot")
    readonly_fields = ("order", "product_name_snapshot", "color", "size", "quantity", "unit_price", "total_price")


@admin.register(Shipment)
class ShipmentAdmin(admin.ModelAdmin):
    list_display = ("order", "carrier", "tracking_code", "shipped_at", "updated_at")
    search_fields = ("order__order_number", "tracking_code")
    list_filter = ("carrier",)


@admin.register(OrderStatusHistory)
class OrderStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ("order", "from_status", "to_status", "note", "changed_by", "created_at")
    search_fields = ("order__order_number", "note", "changed_by__mobile")
    list_filter = ("to_status", "from_status")
    readonly_fields = ("order", "from_status", "to_status", "note", "changed_by", "created_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
