from django.db import transaction
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import (
    BASKETBALL_ALIGN_CHOICES,
    BASKETBALL_LOGO_POSITION_CHOICES,
    BASKETBALL_MEDIA_POSITION_CHOICES,
    DEFAULT_SLIDE_INTERVAL_MS,
    MAX_SLIDE_INTERVAL_MS,
    MIN_SLIDE_INTERVAL_MS,
    Banner,
    normalize_placement,
    safe_banner_link,
)
from apps.catalog.serializers import validate_uploaded_image


class BannerSerializer(serializers.ModelSerializer):
    priority = serializers.SerializerMethodField()
    is_visible = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Banner
        fields = [
            "id", "title", "display_title", "description", "button_text",
            "image_desktop", "image_mobile", "link_url", "destination_type",
            "destination_page", "destination_category", "destination_product",
            "destination_brand", "placement", "start_date", "end_date",
            "is_active", "sort_order", "priority", "slide_interval_ms",
            "is_visible",
        ]
        read_only_fields = ["priority", "is_visible"]

    @extend_schema_field(serializers.IntegerField())
    def get_priority(self, obj):
        return obj.sort_order

    @extend_schema_field(serializers.BooleanField())
    def get_is_visible(self, obj):
        return obj.is_visible()

    def validate_title(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("عنوان داخلی بنر الزامی است.")
        return value

    def validate_display_title(self, value):
        return str(value or "").strip()

    def validate_description(self, value):
        return str(value or "").strip()

    def validate_button_text(self, value):
        return str(value or "").strip()

    def validate_image_desktop(self, value):
        return validate_uploaded_image(value, "تصویر دسکتاپ بنر")

    def validate_image_mobile(self, value):
        return validate_uploaded_image(value, "تصویر موبایل بنر")

    def validate_link_url(self, value):
        value = str(value or "").strip()
        if not value:
            return ""
        if safe_banner_link(value) != value:
            raise serializers.ValidationError(
                "لینک دکمه باید با / یا http(s):// شروع شود."
            )
        return value

    def validate_slide_interval_ms(self, value):
        if value in (None, ""):
            return DEFAULT_SLIDE_INTERVAL_MS
        try:
            value = int(value)
        except (TypeError, ValueError):
            raise serializers.ValidationError("فاصله چرخش اسلایدها باید عدد باشد.")
        if value < MIN_SLIDE_INTERVAL_MS or value > MAX_SLIDE_INTERVAL_MS:
            raise serializers.ValidationError(
                f"فاصله چرخش اسلایدها باید بین {MIN_SLIDE_INTERVAL_MS} تا {MAX_SLIDE_INTERVAL_MS} میلی‌ثانیه باشد."
            )
        return value

    def validate_placement(self, value):
        try:
            return normalize_placement(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))

    def validate(self, attrs):
        starts = attrs.get("start_date", self.instance.start_date if self.instance else None)
        ends = attrs.get("end_date", self.instance.end_date if self.instance else None)
        if starts and ends and ends <= starts:
            raise serializers.ValidationError(
                {"end_date": "تاریخ پایان باید بعد از تاریخ شروع باشد."}
            )
        placement = attrs.get(
            "placement",
            self.instance.canonical_placement if self.instance else "HERO",
        )
        try:
            normalize_placement(placement)
        except ValueError:
            raise serializers.ValidationError({"placement": "مکان نمایش بنر نامعتبر است."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        return super().create(validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        return super().update(instance, validated_data)


class BannerSlideSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    display_title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    button_text = serializers.CharField(allow_blank=True)
    image_desktop = serializers.CharField(allow_blank=True)
    image_mobile = serializers.CharField(allow_blank=True)
    link_url = serializers.CharField(allow_blank=True)
    sort_order = serializers.IntegerField()
    priority = serializers.IntegerField()
    slide_interval_ms = serializers.IntegerField()


class ActiveBannerSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    display_title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    button_text = serializers.CharField(allow_blank=True)
    image_desktop = serializers.CharField(allow_blank=True)
    image_mobile = serializers.CharField(allow_blank=True)
    link_url = serializers.CharField(allow_blank=True)
    placement = serializers.CharField()
    start_date = serializers.DateTimeField()
    end_date = serializers.DateTimeField()
    sort_order = serializers.IntegerField()
    priority = serializers.IntegerField()
    interval_ms = serializers.IntegerField()
    slides = BannerSlideSerializer(many=True)


class ActiveBannersResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    banners = ActiveBannerSerializer(many=True)


class BasketballBannerSerializer(serializers.Serializer):
    """ساختار پاسخ بنر بخش دسته‌بندی تخصصی بسکتبال (مشترک بین API عمومی و پنل)."""

    id = serializers.IntegerField(allow_null=True)
    is_active = serializers.BooleanField()
    eyebrow = serializers.CharField(allow_blank=True)
    title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    tags = serializers.ListField(child=serializers.CharField())
    cta_text = serializers.CharField(allow_blank=True)
    cta_link = serializers.CharField(allow_blank=True)
    secondary_cta_text = serializers.CharField(allow_blank=True)
    secondary_cta_link = serializers.CharField(allow_blank=True)
    show_eyebrow = serializers.BooleanField()
    show_title = serializers.BooleanField()
    show_description = serializers.BooleanField()
    show_tags = serializers.BooleanField()
    show_cta = serializers.BooleanField()
    show_secondary_cta = serializers.BooleanField()
    show_product_count = serializers.BooleanField()
    image = serializers.CharField(allow_blank=True)
    logo = serializers.CharField(allow_blank=True)
    logo_position = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_LOGO_POSITION_CHOICES]
    )
    logo_height = serializers.IntegerField()
    background_color = serializers.CharField(allow_blank=True)
    title_color = serializers.CharField()
    text_color = serializers.CharField()
    min_height = serializers.IntegerField()
    border_radius = serializers.IntegerField()
    content_align = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_ALIGN_CHOICES]
    )
    media_position = serializers.ChoiceField(
        choices=[choice[0] for choice in BASKETBALL_MEDIA_POSITION_CHOICES]
    )
    updated_at = serializers.CharField(allow_blank=True)


class BasketballBannerResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    banner = BasketballBannerSerializer()
