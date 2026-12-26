from django.contrib import admin
from django.utils.html import format_html

from .models import Banner, BasketballBanner, normalize_placement


@admin.register(Banner)
class BannerAdmin(admin.ModelAdmin):
    """مدیریت بنرهای صفحه اصلی."""

    list_display = (
        "title",
        "placement",
        "display_title",
        "start_date",
        "end_date",
        "is_active_badge",
        "sort_order",
        "slide_interval_ms",
        "image_preview",
    )
    list_filter = ("placement", "is_active", "start_date", "end_date")
    search_fields = ("title", "display_title", "description")
    ordering = ("sort_order", "-start_date")
    actions = ["activate_banners", "deactivate_banners"]
    readonly_fields = (
        "image_preview_desktop",
        "image_preview_mobile",
        "visibility_status",
    )

    fieldsets = (
        (
            "محتوای بنر",
            {
                "fields": (
                    "title",
                    "placement",
                    "display_title",
                    "description",
                    "button_text",
                    "destination_type",
                    "destination_page",
                    "destination_category",
                    "destination_product",
                    "destination_brand",
                    "link_url",
                )
            },
        ),
        (
            "تصاویر",
            {
                "fields": (
                    "image_desktop",
                    "image_mobile",
                    "image_preview_desktop",
                    "image_preview_mobile",
                )
            },
        ),
        (
            "زمان‌بندی، ترتیب و چرخش",
            {
                "fields": (
                    "start_date",
                    "end_date",
                    "is_active",
                    "sort_order",
                    "slide_interval_ms",
                    "visibility_status",
                )
            },
        ),
    )

    def image_preview(self, obj):
        if obj.image_desktop:
            return format_html(
                '<img src="{}" width="50" height="50" style="object-fit:cover;border-radius:4px;" />',
                obj.image_desktop.url,
            )
        return "—"

    image_preview.short_description = "پیش‌نمایش"

    def image_preview_desktop(self, obj):
        if obj.image_desktop:
            return format_html(
                '<img src="{}" width="180" height="100" style="object-fit:cover;border-radius:6px;" />',
                obj.image_desktop.url,
            )
        return "—"

    image_preview_desktop.short_description = "پیش‌نمایش دسکتاپ"

    def image_preview_mobile(self, obj):
        if obj.image_mobile:
            return format_html(
                '<img src="{}" width="90" height="140" style="object-fit:cover;border-radius:6px;" />',
                obj.image_mobile.url,
            )
        return "—"

    image_preview_mobile.short_description = "پیش‌نمایش موبایل"

    def is_active_badge(self, obj):
        color = "#28a745" if obj.is_active else "#dc3545"
        text = "فعال" if obj.is_active else "غیرفعال"
        return format_html('<span style="color:{}; font-weight:bold">{}</span>', color, text)

    is_active_badge.short_description = "وضعیت"

    def visibility_status(self, obj):
        if not obj.is_active:
            return "غیرفعال"
        return "در حال نمایش" if obj.is_visible() else "خارج از بازه زمانی"

    visibility_status.short_description = "وضعیت نمایش"

    def save_model(self, request, obj, form, change):
        try:
            obj.placement = normalize_placement(obj.placement)
        except ValueError:
            pass
        super().save_model(request, obj, form, change)
        Banner.objects.filter(placement=obj.canonical_placement).exclude(
            pk=obj.pk
        ).update(slide_interval_ms=obj.slide_interval_ms)

    @admin.action(description="فعال‌سازی بنرهای انتخاب‌شده")
    def activate_banners(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} بنر فعال شد.")

    @admin.action(description="غیرفعال‌سازی بنرهای انتخاب‌شده")
    def deactivate_banners(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} بنر غیرفعال شد.")


@admin.register(BasketballBanner)
class BasketballBannerAdmin(admin.ModelAdmin):
    """مدیریت بنر بخش دسته‌بندی تخصصی بسکتبال (تک‌رکوردی) در ادمین جنگو.

    رابط اصلی ویرایش این بنر، پنل مدیریت سایت (/admin/banners/basketball) است؛
    این ثبت برای دسترسی مستقیم از ادمین جنگو نگه داشته شده است.
    """

    fieldsets = (
        (
            "متن‌ها",
            {
                "fields": (
                    "eyebrow",
                    "title",
                    "description",
                    "tags",
                    "show_eyebrow",
                    "show_title",
                    "show_description",
                    "show_tags",
                )
            },
        ),
        (
            "دکمه‌ها",
            {
                "fields": (
                    "cta_text",
                    "cta_link",
                    "secondary_cta_text",
                    "secondary_cta_link",
                    "show_cta",
                    "show_secondary_cta",
                    "show_product_count",
                )
            },
        ),
        (
            "تصویر و لوگو",
            {
                "fields": (
                    "image",
                    "logo",
                    "logo_position",
                    "logo_height",
                    "logo_preview",
                )
            },
        ),
        (
            "ظاهر بنر",
            {
                "fields": (
                    "background_color",
                    "title_color",
                    "text_color",
                    "min_height",
                    "border_radius",
                    "content_align",
                    "media_position",
                    "is_active",
                )
            },
        ),
    )
    readonly_fields = ("logo_preview",)
    list_display = ("__str__", "is_active", "logo_preview")

    def logo_preview(self, obj):
        if obj and obj.logo:
            return format_html(
                '<img src="{}" height="44" style="object-fit:contain;background:#1D2430;padding:4px;border-radius:6px;" />',
                obj.logo.url,
            )
        return "—"

    logo_preview.short_description = "پیش‌نمایش لوگو"

    def has_add_permission(self, request):
        # این بنر تک‌نسخه‌ای است و نباید رکورد دوم ساخته شود.
        return not BasketballBanner.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False
