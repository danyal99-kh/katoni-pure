"""
سفارشی‌سازی سایت مدیریت Django برای KATONI PURE.
تنظیمات هدر، عنوان و داشبورد سفارشی.
این ماژول فقط توابع تعریف می‌کند؛ اجرا از طریق AppConfig.ready() انجام می‌شود.
"""

from django.contrib import admin
from django.template.response import TemplateResponse
from django.urls import path


# ==================== توابع سفارشی‌سازی ====================

def apply_admin_customization():
    """برندسازی و افزودن داشبورد به سایت مدیریتjango."""
    admin.site.site_header = "پنل مدیریت فروشگاه کاتونی پیور"
    admin.site.site_title = "KATONI PURE"
    admin.site.index_title = "داشبورد مدیریت"

    def farvin_dashboard_view(request):
        """دیشبورد اصلی مدیریت با آمار سریع و سفارش‌های اخیر."""
        from apps.orders.models import Order
        from apps.catalog.models import Product, ProductVariant
        from apps.accounts.models import User
        from django.db.models import Sum
        from django.utils import timezone
        from datetime import timedelta

        now = timezone.now()
        last_24h = now - timedelta(hours=24)
        last_7d = now - timedelta(days=7)

        context = {
            **admin.site.each_context(request),
            "title": "داشبورد مدیریت",
            "total_orders": Order.objects.count(),
            "orders_24h": Order.objects.filter(created_at__gte=last_24h).count(),
            "orders_7d": Order.objects.filter(created_at__gte=last_7d).count(),
            "pending_orders": Order.objects.filter(
                status="awaiting_payment", payment_status="pending"
            ).count(),
            "total_sales": Order.objects.filter(
                payment_status="successful"
            ).aggregate(total=Sum("total_amount"))["total"] or 0,
            "total_products": Product.objects.count(),
            "published_products": Product.objects.filter(status="published").count(),
            "total_variants": ProductVariant.objects.count(),
            "total_users": User.objects.count(),
            "recent_orders": Order.objects.select_related("user").order_by("-created_at")[:10],
            "low_stock_variants": ProductVariant.objects.filter(
                stock__lte=5, is_active=True
            ).select_related("product")[:10],
        }

        return TemplateResponse(request, "admin/farvin_dashboard.html", context)

    # اضافه کردن مسیر داشبورد به URLهای ادمین
    _original_get_urls = admin.site.get_urls

    def _custom_get_urls():
        urls = _original_get_urls()
        custom_urls = [
            path(
                "dashboard/",
                admin.site.admin_view(farvin_dashboard_view),
                name="farvin-dashboard",
            ),
        ]
        return custom_urls + urls

    admin.site.get_urls = _custom_get_urls