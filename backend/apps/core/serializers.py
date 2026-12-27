"""سریالایزرهای مستندسازی OpenAPI برای APIهای ادمین و فروشگاه.

این کلاس‌ها فقط برای تولید schema استفاده می‌شوند و منطق پاسخ‌دهی views
تغییر نمی‌کند.
"""

from rest_framework import serializers

from apps.accounts.serializers import AddressSerializer
from apps.banners.models import (
    BASKETBALL_ALIGN_CHOICES,
    BASKETBALL_LOGO_POSITION_CHOICES,
    BASKETBALL_MEDIA_POSITION_CHOICES,
)
from apps.banners.serializers import BasketballBannerSerializer
from apps.catalog.models import Product
from apps.catalog.serializers import ProductListSerializer
from apps.discounts.models import DiscountCode
from apps.orders.serializers import (
    AdminOrderShipmentSerializer,
    AdminOrderStatusHistorySerializer,
    OrderTimelineItemSerializer,
)


class DashboardStatsSerializer(serializers.Serializer):
    total_orders = serializers.IntegerField()
    orders_24h = serializers.IntegerField()
    orders_7d = serializers.IntegerField()
    pending_orders = serializers.IntegerField()
    total_sales = serializers.IntegerField()
    total_products = serializers.IntegerField()
    published_products = serializers.IntegerField()
    total_variants = serializers.IntegerField()
    total_users = serializers.IntegerField()
    active_discounts = serializers.IntegerField()
    active_banners = serializers.IntegerField()


class DashboardStatsResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    stats = DashboardStatsSerializer()


class AdminProductImageSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    image = serializers.CharField(allow_null=True)
    image_url = serializers.CharField(allow_null=True)
    is_primary = serializers.BooleanField()
    alt_text = serializers.CharField(allow_blank=True)
    sort_order = serializers.IntegerField()


class AdminProductVariantSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    color = serializers.CharField()
    color_hex = serializers.CharField()
    size = serializers.CharField()
    sku = serializers.CharField()
    stock = serializers.IntegerField()
    reserved_stock = serializers.IntegerField()
    price_modifier = serializers.IntegerField()
    is_active = serializers.BooleanField()
    images = AdminProductImageSerializer(many=True)


class AdminProductPlacementSerializer(serializers.Serializer):
    section = serializers.CharField()
    section_label = serializers.CharField()
    sort_order = serializers.IntegerField()


class AdminProductSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    slug = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    short_description = serializers.CharField(allow_blank=True)
    category = serializers.IntegerField()
    category_name = serializers.CharField()
    brand = serializers.IntegerField()
    brand_name = serializers.CharField()
    gender = serializers.ChoiceField(choices=Product.GENDER_CHOICES)
    base_price = serializers.IntegerField()
    status = serializers.ChoiceField(choices=Product.STATUS_CHOICES)
    is_featured = serializers.BooleanField()
    is_bestseller = serializers.BooleanField()
    is_new = serializers.BooleanField()
    discount_percent = serializers.IntegerField()
    active_discount_percent = serializers.IntegerField()
    discount_starts_at = serializers.DateTimeField(allow_null=True)
    discount_ends_at = serializers.DateTimeField(allow_null=True)
    is_discounted = serializers.BooleanField()
    final_price = serializers.IntegerField()
    original_price = serializers.IntegerField()
    placements = AdminProductPlacementSerializer(many=True)
    created_at = serializers.DateTimeField()
    variants = AdminProductVariantSerializer(many=True)


class AdminProductListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    count = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    results = AdminProductSerializer(many=True)


class AdminProductResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminProductSerializer()


class AdminProductWriteSerializer(serializers.Serializer):
    name = serializers.CharField(required=False, max_length=200)
    slug = serializers.CharField(required=False, allow_blank=True, max_length=220)
    description = serializers.CharField(required=False, allow_blank=True)
    short_description = serializers.CharField(required=False, allow_blank=True)
    category = serializers.IntegerField(required=False)
    brand = serializers.IntegerField(required=False)
    gender = serializers.ChoiceField(choices=Product.GENDER_CHOICES, required=False)
    base_price = serializers.IntegerField(required=False, min_value=0)
    status = serializers.ChoiceField(choices=Product.STATUS_CHOICES, required=False)
    is_featured = serializers.BooleanField(required=False)
    is_bestseller = serializers.BooleanField(required=False)
    is_new = serializers.BooleanField(required=False)
    discount_percent = serializers.IntegerField(required=False, min_value=0, max_value=100)
    discount_starts_at = serializers.DateTimeField(required=False, allow_null=True)
    discount_ends_at = serializers.DateTimeField(required=False, allow_null=True)
    variants = serializers.JSONField(required=False)
    placements = serializers.JSONField(required=False)


class AdminProductCreateRequestSerializer(AdminProductWriteSerializer):
    name = serializers.CharField(max_length=200)
    category = serializers.IntegerField()
    brand = serializers.IntegerField()
    base_price = serializers.IntegerField(min_value=0)


class AdminCategorySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    slug = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    image = serializers.CharField(allow_null=True)
    parent = serializers.IntegerField(allow_null=True)
    is_active = serializers.BooleanField()
    sort_order = serializers.IntegerField()
    product_count = serializers.IntegerField(required=False)
    children_count = serializers.IntegerField(required=False)


class AdminCategoryListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AdminCategorySerializer(many=True)


class AdminCategoryResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminCategorySerializer()


class AdminCategoryWriteSerializer(serializers.Serializer):
    name = serializers.CharField(required=False, max_length=100)
    slug = serializers.CharField(required=False, allow_blank=True, max_length=120)
    description = serializers.CharField(required=False, allow_blank=True)
    image = serializers.FileField(required=False, allow_null=True)
    remove_image = serializers.BooleanField(required=False)
    parent = serializers.IntegerField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(required=False, min_value=0)


class AdminCategoryCreateRequestSerializer(AdminCategoryWriteSerializer):
    name = serializers.CharField(max_length=100)


class AdminCategoryReorderItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    sort_order = serializers.IntegerField(min_value=0)


class AdminCategoryReorderRequestSerializer(serializers.Serializer):
    items = AdminCategoryReorderItemSerializer(many=True)


class AdminBrandSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    slug = serializers.CharField()
    logo = serializers.CharField(allow_null=True)
    is_active = serializers.BooleanField()
    sort_order = serializers.IntegerField()


class AdminBrandListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AdminBrandSerializer(many=True)


class AdminBrandResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminBrandSerializer()


class AdminBrandWriteSerializer(serializers.Serializer):
    name = serializers.CharField(required=False, max_length=100)
    slug = serializers.CharField(required=False, allow_blank=True, max_length=120)
    logo = serializers.FileField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(required=False, min_value=0)


class AdminBrandCreateRequestSerializer(AdminBrandWriteSerializer):
    name = serializers.CharField(max_length=100)


class AdminDiscountSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    code = serializers.CharField()
    type = serializers.ChoiceField(choices=DiscountCode.TYPE_CHOICES)
    value = serializers.IntegerField()
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    min_order_amount = serializers.IntegerField()
    max_uses = serializers.IntegerField(allow_null=True)
    max_uses_per_user = serializers.IntegerField()
    used_count = serializers.IntegerField()
    is_active = serializers.BooleanField()
    applies_to_all = serializers.BooleanField()


class AdminDiscountListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AdminDiscountSerializer(many=True)


class AdminDiscountResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminDiscountSerializer()


class AdminDiscountWriteSerializer(serializers.Serializer):
    code = serializers.CharField(required=False, max_length=40)
    type = serializers.ChoiceField(choices=DiscountCode.TYPE_CHOICES, required=False)
    value = serializers.IntegerField(required=False, min_value=1)
    starts_at = serializers.DateTimeField(required=False)
    ends_at = serializers.DateTimeField(required=False)
    min_order_amount = serializers.IntegerField(required=False, min_value=0)
    max_uses = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    max_uses_per_user = serializers.IntegerField(required=False, min_value=0)
    is_active = serializers.BooleanField(required=False)
    applies_to_all = serializers.BooleanField(required=False)


class AdminDiscountCreateRequestSerializer(AdminDiscountWriteSerializer):
    code = serializers.CharField(max_length=40)
    type = serializers.ChoiceField(choices=DiscountCode.TYPE_CHOICES)
    value = serializers.IntegerField(min_value=1)
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()


class AdminBannerSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    display_title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    button_text = serializers.CharField(allow_blank=True)
    image_desktop = serializers.CharField(allow_null=True)
    image_mobile = serializers.CharField(allow_null=True)
    link_url = serializers.CharField(allow_blank=True)
    destination_type = serializers.CharField()
    destination_page = serializers.CharField(allow_blank=True)
    destination_category = serializers.IntegerField(allow_null=True)
    destination_product = serializers.IntegerField(allow_null=True)
    destination_brand = serializers.IntegerField(allow_null=True)
    placement = serializers.CharField()
    is_active = serializers.BooleanField()
    is_visible = serializers.BooleanField()
    start_date = serializers.DateTimeField()
    end_date = serializers.DateTimeField()
    sort_order = serializers.IntegerField()
    priority = serializers.IntegerField()
    slide_interval_ms = serializers.IntegerField()


class AdminBannerListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AdminBannerSerializer(many=True)


class AdminBannerResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminBannerSerializer()


class AdminBannerWriteSerializer(serializers.Serializer):
    title = serializers.CharField(required=False, max_length=200)
    display_title = serializers.CharField(required=False, allow_blank=True, max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    button_text = serializers.CharField(required=False, allow_blank=True, max_length=60)
    image_desktop = serializers.FileField(required=False)
    image_mobile = serializers.FileField(required=False, allow_null=True)
    link_url = serializers.CharField(required=False, allow_blank=True, max_length=255)
    button_link = serializers.CharField(required=False, allow_blank=True, max_length=255)
    destination_type = serializers.CharField(required=False, max_length=20)
    destination_page = serializers.CharField(required=False, allow_blank=True, max_length=40)
    destination_category = serializers.IntegerField(required=False, allow_null=True)
    destination_product = serializers.IntegerField(required=False, allow_null=True)
    destination_brand = serializers.IntegerField(required=False, allow_null=True)
    placement = serializers.CharField(required=False, max_length=30)
    start_date = serializers.DateTimeField(required=False)
    end_date = serializers.DateTimeField(required=False)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(required=False, min_value=0)
    priority = serializers.IntegerField(required=False, min_value=0)
    slide_interval_ms = serializers.IntegerField(required=False, min_value=1000, max_value=60000)


class AdminBannerCreateRequestSerializer(AdminBannerWriteSerializer):
    title = serializers.CharField(max_length=200)
    start_date = serializers.DateTimeField()
    end_date = serializers.DateTimeField()


class AdminBasketballBannerResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = BasketballBannerSerializer()


class AdminBasketballBannerUpdateRequestSerializer(serializers.Serializer):
    eyebrow = serializers.CharField(required=False, allow_blank=True, max_length=120)
    title = serializers.CharField(required=False, allow_blank=True, max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    tags = serializers.ListField(child=serializers.CharField(), required=False)
    cta_text = serializers.CharField(required=False, allow_blank=True, max_length=60)
    cta_link = serializers.CharField(required=False, allow_blank=True, max_length=255)
    secondary_cta_text = serializers.CharField(required=False, allow_blank=True, max_length=60)
    secondary_cta_link = serializers.CharField(required=False, allow_blank=True, max_length=255)
    show_eyebrow = serializers.BooleanField(required=False)
    show_title = serializers.BooleanField(required=False)
    show_description = serializers.BooleanField(required=False)
    show_tags = serializers.BooleanField(required=False)
    show_cta = serializers.BooleanField(required=False)
    show_secondary_cta = serializers.BooleanField(required=False)
    show_product_count = serializers.BooleanField(required=False)
    image = serializers.FileField(required=False, allow_null=True)
    remove_image = serializers.BooleanField(required=False)
    logo = serializers.FileField(required=False, allow_null=True)
    remove_logo = serializers.BooleanField(required=False)
    logo_position = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_LOGO_POSITION_CHOICES], required=False
    )
    logo_height = serializers.IntegerField(required=False, min_value=24, max_value=240)
    background_color = serializers.CharField(required=False, allow_blank=True, max_length=7)
    title_color = serializers.CharField(required=False, allow_blank=True, max_length=7)
    text_color = serializers.CharField(required=False, allow_blank=True, max_length=7)
    min_height = serializers.IntegerField(required=False, min_value=240, max_value=900)
    border_radius = serializers.IntegerField(required=False, min_value=0, max_value=60)
    content_align = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_ALIGN_CHOICES], required=False
    )
    media_position = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_MEDIA_POSITION_CHOICES], required=False
    )
    is_active = serializers.BooleanField(required=False)


class AdminUserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    mobile = serializers.CharField()
    first_name = serializers.CharField(allow_blank=True)
    last_name = serializers.CharField(allow_blank=True)
    email = serializers.CharField(allow_blank=True)
    is_staff = serializers.BooleanField()
    is_superuser = serializers.BooleanField()
    is_active = serializers.BooleanField()
    date_joined = serializers.DateTimeField()


class AdminUserListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AdminUserSerializer(many=True)


class AdminUserResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminUserSerializer()


class AdminUserCreateRequestSerializer(serializers.Serializer):
    mobile = serializers.CharField()
    password = serializers.CharField(min_length=8)
    email = serializers.CharField(required=False, allow_blank=True)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    is_staff = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)


class AdminUserUpdateRequestSerializer(serializers.Serializer):
    mobile = serializers.CharField(required=False)
    password = serializers.CharField(required=False, min_length=8)
    email = serializers.CharField(required=False, allow_blank=True)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    is_staff = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)


class AdminOrderItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    variant = serializers.IntegerField()
    product_name_snapshot = serializers.CharField()
    product_name = serializers.CharField()
    color = serializers.CharField()
    size = serializers.CharField()
    quantity = serializers.IntegerField()
    unit_price = serializers.IntegerField()
    total_price = serializers.IntegerField()


class AdminOrderSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    order_number = serializers.CharField()
    user = serializers.IntegerField(allow_null=True)
    guest_name = serializers.CharField(allow_blank=True)
    guest_mobile = serializers.CharField(allow_blank=True)
    guest_province = serializers.CharField(allow_blank=True)
    guest_city = serializers.CharField(allow_blank=True)
    guest_address = serializers.CharField(allow_blank=True)
    guest_postal_code = serializers.CharField(allow_blank=True)
    shipping_cost = serializers.IntegerField()
    discount_amount = serializers.IntegerField()
    discount_code = serializers.CharField(allow_null=True)
    subtotal = serializers.IntegerField()
    total_amount = serializers.IntegerField()
    status = serializers.CharField()
    status_label = serializers.CharField()
    payment_status = serializers.CharField()
    payment_status_label = serializers.CharField()
    inventory_state = serializers.CharField()
    reservation_expires_at = serializers.DateTimeField(allow_null=True)
    cancellation_reason = serializers.CharField(allow_blank=True)
    paid_at = serializers.DateTimeField(allow_null=True)
    shipment = AdminOrderShipmentSerializer(allow_null=True)
    status_history = AdminOrderStatusHistorySerializer(many=True)
    timeline = OrderTimelineItemSerializer(many=True)
    items = AdminOrderItemSerializer(many=True)
    items_count = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    updated_at = serializers.DateTimeField()
    user_mobile = serializers.CharField(allow_null=True)
    user_name = serializers.CharField(allow_null=True)
    user_email = serializers.CharField(allow_null=True)
    admin_note = serializers.CharField(allow_blank=True)


class AdminOrderListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    results = AdminOrderSerializer(many=True)


class AdminOrderResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminOrderSerializer()


class AdminOrderUpdateRequestSerializer(serializers.Serializer):
    status = serializers.CharField(required=False)
    status_note = serializers.CharField(required=False, allow_blank=True, max_length=255)
    note = serializers.CharField(required=False, allow_blank=True, max_length=255)
    carrier = serializers.CharField(required=False)
    tracking_code = serializers.CharField(required=False, allow_blank=True, max_length=100)
    shipped_at = serializers.DateTimeField(required=False, allow_null=True)
    shipment_notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    cancellation_reason = serializers.CharField(required=False, allow_blank=True, max_length=500)
    admin_note = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    payment_status = serializers.CharField(required=False)


class AdminCustomerSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    mobile = serializers.CharField()
    first_name = serializers.CharField(allow_blank=True)
    last_name = serializers.CharField(allow_blank=True)
    full_name = serializers.CharField(allow_blank=True)
    email = serializers.CharField(allow_blank=True)
    is_active = serializers.BooleanField()
    is_staff = serializers.BooleanField()
    is_superuser = serializers.BooleanField()
    date_joined = serializers.DateTimeField()
    last_login = serializers.DateTimeField(allow_null=True)
    order_count = serializers.IntegerField()
    successful_orders = serializers.IntegerField()
    total_spent = serializers.IntegerField()
    last_order_at = serializers.DateTimeField(allow_null=True)
    addresses_count = serializers.IntegerField()
    addresses = AddressSerializer(many=True)


class AdminCustomerDetailSerializer(AdminCustomerSerializer):
    orders = AdminOrderSerializer(many=True)


class AdminCustomerListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    results = AdminCustomerSerializer(many=True)


class AdminCustomerResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AdminCustomerDetailSerializer()


class AdminCustomerUpdateRequestSerializer(serializers.Serializer):
    is_active = serializers.BooleanField(required=False)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)


class AdminHomeSectionProductSerializer(ProductListSerializer):
    placement_sort_order = serializers.IntegerField()
    placements = AdminProductPlacementSerializer(many=True)

    class Meta(ProductListSerializer.Meta):
        fields = list(ProductListSerializer.Meta.fields) + [
            "placement_sort_order",
            "placements",
        ]


class AdminHomeSectionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    key = serializers.CharField()
    title = serializers.CharField()
    subtitle = serializers.CharField(allow_blank=True)
    is_active = serializers.BooleanField()
    display_limit = serializers.IntegerField()
    sort_order = serializers.IntegerField()
    show_view_all = serializers.BooleanField()
    is_manual = serializers.BooleanField()
    updated_at = serializers.DateTimeField(allow_null=True)


class AdminHomeSectionListItemSerializer(AdminHomeSectionSerializer):
    product_count = serializers.IntegerField()


class AdminHomeSectionListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    sections = AdminHomeSectionListItemSerializer(many=True)


class AdminHomeSectionDetailResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    section = AdminHomeSectionSerializer()
    products = AdminHomeSectionProductSerializer(many=True)


class AdminHomeSectionUpdateRequestSerializer(serializers.Serializer):
    title = serializers.CharField(required=False, max_length=120)
    subtitle = serializers.CharField(required=False, allow_blank=True, max_length=255)
    is_active = serializers.BooleanField(required=False)
    display_limit = serializers.IntegerField(required=False, min_value=1, max_value=50)
    sort_order = serializers.IntegerField(required=False, min_value=0)
    show_view_all = serializers.BooleanField(required=False)


class AdminHomeSectionProductAddRequestSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    sort_order = serializers.IntegerField(required=False, min_value=0)


class AdminHomeSectionProductReorderItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    sort_order = serializers.IntegerField(min_value=0)


class AdminHomeSectionProductReorderRequestSerializer(serializers.Serializer):
    items = AdminHomeSectionProductReorderItemSerializer(many=True)


class AdminHomeSectionMessageResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    message = serializers.CharField()


class FAQItemSerializer(serializers.Serializer):
    question = serializers.CharField()
    answer = serializers.CharField()


class SizeChartRowSerializer(serializers.Serializer):
    size = serializers.CharField()
    foot_length_cm = serializers.CharField()
    note = serializers.CharField(allow_blank=True)


class CardPaymentSettingSerializer(serializers.Serializer):
    enabled = serializers.BooleanField()
    account_name = serializers.CharField(allow_blank=True)
    bank_name = serializers.CharField(allow_blank=True)
    card_number = serializers.CharField(allow_blank=True)
    instructions = serializers.CharField(allow_blank=True)


class StoreSettingSerializer(serializers.Serializer):
    store_name = serializers.CharField()
    phone = serializers.CharField(allow_blank=True)
    email = serializers.CharField(allow_blank=True)
    address = serializers.CharField(allow_blank=True)
    instagram = serializers.CharField(allow_blank=True)
    telegram = serializers.CharField(allow_blank=True)
    whatsapp = serializers.CharField(allow_blank=True)
    shipping_cost = serializers.IntegerField()
    free_shipping_threshold = serializers.IntegerField()
    announcement = serializers.CharField(allow_blank=True)
    support_hours = serializers.CharField(allow_blank=True)
    shipping_methods = serializers.CharField(allow_blank=True)
    delivery_time = serializers.CharField(allow_blank=True)
    about_content = serializers.CharField(allow_blank=True)
    terms_content = serializers.CharField(allow_blank=True)
    privacy_content = serializers.CharField(allow_blank=True)
    shipping_policy_content = serializers.CharField(allow_blank=True)
    return_policy_content = serializers.CharField(allow_blank=True)
    size_guide_content = serializers.CharField(allow_blank=True)
    size_chart = SizeChartRowSerializer(many=True)
    faq_items = FAQItemSerializer(many=True)
    card_payment_enabled = serializers.BooleanField(required=False)
    card_payment_account_name = serializers.CharField(required=False, allow_blank=True)
    card_payment_bank_name = serializers.CharField(required=False, allow_blank=True)
    card_payment_card_number = serializers.CharField(required=False, allow_blank=True)
    card_payment_instructions = serializers.CharField(required=False, allow_blank=True)
    card_payment_available = serializers.BooleanField(required=False)
    card_payment = CardPaymentSettingSerializer(required=False)


class AdminSettingsResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = StoreSettingSerializer()


class AdminSettingsUpdateRequestSerializer(serializers.Serializer):
    store_name = serializers.CharField(required=False, max_length=120)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=40)
    email = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    instagram = serializers.CharField(required=False, allow_blank=True, max_length=255)
    telegram = serializers.CharField(required=False, allow_blank=True, max_length=255)
    whatsapp = serializers.CharField(required=False, allow_blank=True, max_length=255)
    shipping_cost = serializers.IntegerField(required=False, min_value=0)
    free_shipping_threshold = serializers.IntegerField(required=False, min_value=0)
    announcement = serializers.CharField(required=False, allow_blank=True, max_length=255)
    support_hours = serializers.CharField(required=False, allow_blank=True, max_length=255)
    shipping_methods = serializers.CharField(required=False, allow_blank=True)
    delivery_time = serializers.CharField(required=False, allow_blank=True, max_length=255)
    about_content = serializers.CharField(required=False, allow_blank=True)
    terms_content = serializers.CharField(required=False, allow_blank=True)
    privacy_content = serializers.CharField(required=False, allow_blank=True)
    shipping_policy_content = serializers.CharField(required=False, allow_blank=True)
    return_policy_content = serializers.CharField(required=False, allow_blank=True)
    size_guide_content = serializers.CharField(required=False, allow_blank=True)
    size_chart = SizeChartRowSerializer(many=True, required=False)
    faq_items = FAQItemSerializer(many=True, required=False)
    card_payment_enabled = serializers.BooleanField(required=False)
    card_payment_account_name = serializers.CharField(
        required=False, allow_blank=True, max_length=120
    )
    card_payment_bank_name = serializers.CharField(
        required=False, allow_blank=True, max_length=120
    )
    card_payment_card_number = serializers.CharField(
        required=False, allow_blank=True, max_length=32
    )
    card_payment_instructions = serializers.CharField(required=False, allow_blank=True)


class PublicSettingsResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    settings = StoreSettingSerializer()


class NewsletterSubscribeRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()
    source = serializers.CharField(required=False, allow_blank=True, max_length=40)


class NewsletterSubscribeResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    already_subscribed = serializers.BooleanField()
    message = serializers.CharField()


class HealthResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    database = serializers.CharField()
