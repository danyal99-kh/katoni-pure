from django.contrib import admin
from django.utils.html import format_html
from .models import (
    Category, Brand, ProductAttribute, ProductAttributeValue, Product,
    ProductVariant, ProductImage, HomeSection, ProductPlacement, ProductFavorite,
)


class ProductAttributeValueInline(admin.TabularInline):
    model = ProductAttributeValue
    extra = 1
    autocomplete_fields = ["attribute"]


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    """مدیریت دسته‌بندی‌ها."""

    list_display = ("name", "slug", "parent", "is_active", "sort_order", "product_count")
    list_filter = ("is_active", "parent")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}
    ordering = ("sort_order", "name")

    def product_count(self, obj):
        return obj.products.count()

    product_count.short_description = "تعداد محصولات"


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):
    """مدیریت برندها."""

    list_display = ("name", "slug", "is_active", "product_count")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}

    def product_count(self, obj):
        return obj.products.count()

    product_count.short_description = "تعداد محصولات"


@admin.register(ProductAttribute)
class ProductAttributeAdmin(admin.ModelAdmin):
    """مدیریت ویژگی‌های پویا."""

    list_display = ("name", "code", "data_type", "is_filterable")
    list_filter = ("data_type", "is_filterable")
    search_fields = ("name", "code")
    prepopulated_fields = {"code": ("name",)}


class ProductVariantInline(admin.TabularInline):
    """تنوع‌های محصول (رنگ، سایز، SKU، موجودی) در همان صفحه محصول."""
    model = ProductVariant
    extra = 1
    fields = ("color", "size", "sku", "stock", "price_modifier", "is_active")
    readonly_fields = ("created_at",)
    show_change_link = True


class ProductPlacementInline(admin.TabularInline):
    """جایگاه‌های نمایش محصول در بخش‌های صفحه اصلی."""
    model = ProductPlacement
    extra = 1
    fields = ("section", "sort_order")
    ordering = ("section", "sort_order")


@admin.register(HomeSection)
class HomeSectionAdmin(admin.ModelAdmin):
    """تنظیمات بخش‌های محصولات صفحه اصلی."""
    list_display = (
        "title", "key", "is_active", "display_limit", "sort_order",
        "show_view_all", "updated_at",
    )
    list_filter = ("is_active", "key")
    search_fields = ("title", "subtitle", "key")
    ordering = ("sort_order", "id")


@admin.register(ProductPlacement)
class ProductPlacementAdmin(admin.ModelAdmin):
    """مدیریت مستقیم جایگاه‌های نمایش محصولات."""
    list_display = ("product", "section", "sort_order", "created_at")
    list_filter = ("section",)
    search_fields = ("product__name", "product__slug")
    ordering = ("section", "sort_order", "id")
    autocomplete_fields = ("product",)


@admin.register(ProductFavorite)
class ProductFavoriteAdmin(admin.ModelAdmin):
    """علاقه‌مندی‌های واقعی ثبت‌شده محصولات."""
    list_display = ("product", "visitor_key", "user", "created_at")
    list_filter = ("created_at",)
    search_fields = ("product__name", "visitor_key", "user__mobile")
    readonly_fields = ("created_at",)
    ordering = ("-created_at",)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    """مدیریت محصولات — دسترسی کامل به inserted / ویرایش / نشر."""

    list_display = (
        "name",
        "slug",
        "category",
        "brand",
        "gender",
        "base_price",
        "status_badge",
        "discount_percent",
        "is_featured",
        "is_bestseller",
        "is_new",
        "created_at",
    )
    list_filter = (
        "status",
        "category",
        "brand",
        "gender",
        "is_featured",
        "is_bestseller",
        "is_new",
        "created_at",
    )
    search_fields = ("name", "slug", "category__name", "brand__name")
    prepopulated_fields = {"slug": ("name",)}
    inlines = [ProductAttributeValueInline, ProductVariantInline, ProductPlacementInline]
    readonly_fields = ("created_at", "updated_at")
    date_hierarchy = "created_at"
    actions = [
        "publish_selected",
        "unpublish_selected",
        "make_inactive",
        "mark_featured",
        "unmark_featured",
        "mark_bestseller",
        "unmark_bestseller",
        "mark_new",
        "unmark_new",
    ]

    fieldsets = (
        ("اساس", {"fields": ("name", "slug", "description", "short_description")}),
        ("دسته‌بندی و برند", {"fields": ("category", "brand", "gender")}),
        (
            "قیمت و تخفیف",
            {"fields": ("base_price", "discount_percent", "discount_starts_at", "discount_ends_at")},
        ),
        ("وضعیت انتشار", {"fields": ("status", "is_featured", "is_bestseller", "is_new")}),
        ("تاریخ‌ها", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    # --- Custom Actions ---
    @admin.action(description="انتشار محصولات انتخاب‌شده")
    def publish_selected(self, request, queryset):
        updated = queryset.update(status="published")
        self.message_user(request, f"{updated} محصول منتشر شد.")

    @admin.action(description="غیرفعال‌سازی انتشار (پیش‌نویس)")
    def unpublish_selected(self, request, queryset):
        updated = queryset.update(status="draft")
        self.message_user(request, f"{updated} محصول به حالت پیش‌نویس بازگشت.")

    @admin.action(description="وضعیت: غیرفعال")
    def make_inactive(self, request, queryset):
        updated = queryset.update(status="inactive")
        self.message_user(request, f"{updated} محصول غیرفعال شد.")

    @admin.action(description="علامت‌گذاری به عنوان منتخب مدیر")
    def mark_featured(self, request, queryset):
        updated = queryset.update(is_featured=True)
        self.message_user(request, f"{updated} محصول به عنوان منتخب مدیر علامت‌گذاری شد.")

    @admin.action(description="حذف علامت منتخب مدیر")
    def unmark_featured(self, request, queryset):
        updated = queryset.update(is_featured=False)
        self.message_user(request, f"علامت منتخب مدیر از {updated} محصول حذف شد.")

    @admin.action(description="علامت‌گذاری به عنوان پرفروش")
    def mark_bestseller(self, request, queryset):
        updated = queryset.update(is_bestseller=True)
        self.message_user(request, f"{updated} محصول به عنوان پرفروش علامت‌گذاری شد.")

    @admin.action(description="حذف علامت پرفروش")
    def unmark_bestseller(self, request, queryset):
        updated = queryset.update(is_bestseller=False)
        self.message_user(request, f"علامت پرفروش در {updated} محصول حذف شد.")

    @admin.action(description="علامت‌گذاری به عنوان جدید")
    def mark_new(self, request, queryset):
        updated = queryset.update(is_new=True)
        self.message_user(request, f"{updated} محصول به عنوان جدید علامت‌گذاری شد.")

    @admin.action(description="حذف علامت جدید")
    def unmark_new(self, request, queryset):
        updated = queryset.update(is_new=False)
        self.message_user(request, f"علامت جدید در {updated} محصول حذف شد.")

    def status_badge(self, obj):
        colors = {
            "draft": "#ffc107",
            "published": "#28a745",
            "inactive": "#dc3545",
        }
        return format_html(
            '<span style="color:{}; font-weight:bold">{}</span>',
            colors.get(obj.status, "#000"),
            obj.get_status_display(),
        )

    status_badge.short_description = "وضعیت"


class ProductImageInline(admin.StackedInline):
    """تصاویر هر واریانت در صفحه ویرایش واریانت."""
    model = ProductImage
    extra = 1
    readonly_fields = ("image_preview",)

    def image_preview(self, obj):
        if obj.image:
            return format_html('<img src="{}" width="60" height="60" style="object-fit:cover;border-radius:4px;" />', obj.image.url)
        return "—"

    image_preview.short_description = "پیش‌نمایش"


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    """مدیریت تنوع‌های محصول (رنگ، سایز، موجودی)."""

    list_display = (
        "product",
        "color",
        "size",
        "sku",
        "stock",
        "reserved_stock",
        "available_stock",
        "final_price",
        "is_active",
    )
    list_filter = ("is_active", "color", "size", "product__category")
    search_fields = ("sku", "product__name", "color", "size")
    ordering = ("product", "color", "size")
    inlines = [ProductImageInline]
    actions = ["activate_variants", "deactivate_variants"]

    @admin.action(description="فعال‌سازی تنوع‌های انتخاب‌شده")
    def activate_variants(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} تنوع فعال شد.")

    @admin.action(description="غیرفعال‌سازی تنوع‌های انتخاب‌شده")
    def deactivate_variants(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} تنوع غیرفعال شد.")


@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin):
    """مدیریت تصاویر محصول."""

    list_display = ("variant", "is_primary", "sort_order", "image_preview")
    list_filter = ("is_primary",)
    search_fields = ("variant__sku", "alt_text")
    ordering = ("variant", "sort_order")
    readonly_fields = ("image_preview",)

    def image_preview(self, obj):
        if obj.image:
            return format_html('<img src="{}" width="60" height="60" style="object-fit:cover;border-radius:4px;" />', obj.image.url)
        return "—"

    image_preview.short_description = "پیش‌نمایش"