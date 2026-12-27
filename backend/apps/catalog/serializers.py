import re
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from PIL import Image

from .homepage import (
    LEGACY_FLAG_BY_SECTION,
    SECTION_DEFINITIONS,
    SECTION_KEYS,
    derive_placements_from_legacy,
    normalize_placements,
    sync_legacy_flags_to_placements,
    sync_product_placements,
)
from .models import (
    Category, Brand, ProductAttribute, ProductAttributeValue,
    Product, ProductVariant, ProductImage,
)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}


def validate_uploaded_image(uploaded, label="تصویر"):
    if uploaded is None:
        return uploaded
    if getattr(uploaded, "size", 0) > MAX_IMAGE_BYTES:
        raise serializers.ValidationError(f"حجم «{label}» نباید بیشتر از ۵ مگابایت باشد.")
    try:
        image = Image.open(uploaded)
        fmt = (image.format or "").upper()
        image.verify()
    except Exception:
        raise serializers.ValidationError(f"فایل «{label}» تصویر معتبر نیست.")
    finally:
        try:
            uploaded.seek(0)
        except Exception:
            pass
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise serializers.ValidationError(
            f"فرمت «{label}» مجاز نیست (JPEG, PNG, WEBP, GIF)."
        )
    return uploaded


class RelativeImageField(serializers.ImageField):
    """آدرس تصویر را نسبی (/media/...) برمی‌گرداند تا از دامنه فعلی سایت لود شود."""

    def to_representation(self, value):
        if not value:
            return None
        try:
            return value.url
        except ValueError:
            return None


class CategorySerializer(serializers.ModelSerializer):
    image = RelativeImageField(required=False, allow_null=True)
    children = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Category
        fields = [
            "id", "name", "slug", "description", "image", "parent",
            "is_active", "sort_order", "children",
        ]
        extra_kwargs = {"slug": {"required": False, "allow_blank": True}}

    def validate_name(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("نام دسته‌بندی الزامی است.")
        return value

    def validate_slug(self, value):
        value = str(value or "").strip()
        if not value:
            return value
        queryset = Category.objects.filter(slug=value)
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError(
                "این نامک (slug) قبلاً برای دسته‌بندی دیگری استفاده شده است."
            )
        return value

    def validate(self, attrs):
        parent = attrs.get(
            "parent", self.instance.parent if self.instance is not None else None
        )
        if parent is not None:
            if self.instance is not None and parent.pk == self.instance.pk:
                raise serializers.ValidationError(
                    {"parent": "دسته‌بندی نمی‌تواند والد خودش باشد."}
                )
            node = parent
            visited = set()
            while node is not None:
                if node.pk in visited:
                    break
                visited.add(node.pk)
                if self.instance is not None and node.pk == self.instance.pk:
                    raise serializers.ValidationError(
                        {"parent": "دسته‌بندی نمی‌تواند زیرمجموعه خودش باشد."}
                    )
                node = node.parent
        return attrs

    def validate_image(self, value):
        return validate_uploaded_image(value, "تصویر دسته‌بندی")

    def _children_by_parent(self):
        """نقشهٔ فرزندان همهٔ دسته‌بندی‌ها با یک کوئری در طول هر درخواست.

        بدون این کش، سریالایز کردن درخت دسته‌بندی‌ها برای هر گره یک کوئری
        جداگانه به جدول دسته‌بندی‌ها می‌زد (N+1).
        """
        context = self.context
        cache = context.get("_category_children_by_parent")
        if cache is not None:
            return cache
        request = context.get("request")
        is_staff = bool(
            request and getattr(request.user, "is_staff", False)
        )
        queryset = Category.objects.all().order_by("sort_order", "name")
        if not is_staff:
            queryset = queryset.filter(is_active=True)
        cache = {}
        for category in queryset:
            cache.setdefault(category.parent_id, []).append(category)
        context["_category_children_by_parent"] = cache
        return cache

    @extend_schema_field({
        "type": "array",
        "items": {"$ref": "#/components/schemas/Category"},
    })
    def get_children(self, obj):
        children = self._children_by_parent().get(obj.pk, [])
        return CategorySerializer(children, many=True, context=self.context).data


class BrandSerializer(serializers.ModelSerializer):
    logo = RelativeImageField(required=False, allow_null=True)

    class Meta:
        model = Brand
        fields = ["id", "name", "slug", "logo", "is_active", "sort_order"]
        extra_kwargs = {"slug": {"required": False, "allow_blank": True}}

    def validate_name(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("نام برند الزامی است.")
        return value

    def validate_logo(self, value):
        return validate_uploaded_image(value, "لوگوی برند")


class ProductAttributeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductAttribute
        fields = ["id", "name", "code", "data_type", "is_filterable"]
        extra_kwargs = {"code": {"required": False, "allow_blank": True}}


class ProductAttributeValueSerializer(serializers.ModelSerializer):
    attribute_code = serializers.CharField(source="attribute.code", read_only=True)

    class Meta:
        model = ProductAttributeValue
        fields = ["id", "attribute", "attribute_code", "value"]


class ProductImageSerializer(serializers.ModelSerializer):
    image = RelativeImageField()
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = [
            "id", "variant", "image", "image_url", "alt_text",
            "is_primary", "sort_order",
        ]

    def validate_image(self, value):
        return validate_uploaded_image(value, "تصویر محصول")

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_image_url(self, obj):
        if not obj.image:
            return None
        try:
            return obj.image.url
        except ValueError:
            return None


def _serialize_images(variant):
    return ProductImageSerializer(variant.images.all(), many=True).data


class PublicProductVariantSerializer(serializers.ModelSerializer):
    """اطلاعات واریانت برای فروشگاه (بدون افشای موجودی رزروشده)."""
    images = serializers.SerializerMethodField()
    final_price = serializers.IntegerField(read_only=True)
    original_price = serializers.IntegerField(read_only=True)
    available_stock = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "color", "color_hex", "size", "available_stock", "final_price",
            "original_price", "is_active", "images",
        ]

    @extend_schema_field(ProductImageSerializer(many=True))
    def get_images(self, obj):
        return _serialize_images(obj)


class ProductVariantSerializer(serializers.ModelSerializer):
    """سریالایزر مدیریتی واریانت‌ها."""
    color_hex = serializers.CharField(required=False, allow_blank=True, max_length=7)
    images = ProductImageSerializer(many=True, read_only=True)
    final_price = serializers.IntegerField(read_only=True)
    original_price = serializers.IntegerField(read_only=True)
    available_stock = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "product", "color", "color_hex", "size", "sku", "stock",
            "reserved_stock", "available_stock", "price_modifier",
            "final_price", "original_price", "is_active", "images",
        ]
        read_only_fields = ["reserved_stock"]

    def validate_color_hex(self, value):
        value = str(value or "").strip()
        if not value:
            return "#CCCCCC"
        if not value.startswith("#"):
            value = f"#{value}"
        if not re.match(r"^#[0-9A-Fa-f]{6}$", value):
            raise serializers.ValidationError(
                "کد رنگ HEX باید به شکل #RRGGBB باشد."
            )
        return value.upper()

    def validate(self, attrs):
        product = attrs.get("product") or (self.instance.product if self.instance else None)
        color = attrs.get("color", self.instance.color if self.instance else "")
        size = attrs.get("size", self.instance.size if self.instance else "")
        stock = attrs.get("stock", self.instance.stock if self.instance else 0)
        reserved = self.instance.reserved_stock if self.instance else 0
        if stock < reserved:
            raise serializers.ValidationError(
                {"stock": "موجودی نمی‌تواند کمتر از مقدار رزروشده باشد."}
            )
        if product:
            base = attrs.get(
                "price_modifier",
                self.instance.price_modifier if self.instance else 0,
            )
            if product.base_price + base < 0:
                raise serializers.ValidationError(
                    {"price_modifier": "قیمت نهایی واریانت نمی‌تواند منفی باشد."}
                )
            qs = ProductVariant.objects.filter(product=product, color=color, size=size)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"color": "واریانت تکراری برای این رنگ و سایز وجود دارد."}
                )
        return attrs


def _primary_image_url(obj, request=None):
    """اولین تصویر اصلی از واریانت‌های فعال (یا همه واریانت‌ها در نبود فعال)."""
    variants = [v for v in obj.variants.all() if v.is_active]
    if not variants:
        variants = list(obj.variants.all())
    for variant in variants:
        images = list(variant.images.all())
        if not images:
            continue
        img = next((i for i in images if i.is_primary), images[0])
        if img.image:
            try:
                return img.image.url
            except ValueError:
                return None
    return None


class ProductListSerializer(serializers.ModelSerializer):
    """برای لیست محصولات — فقط اطلاعات لازم."""
    variants = serializers.SerializerMethodField()
    primary_image = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    brand_name = serializers.CharField(source="brand.name", read_only=True)
    brand_slug = serializers.CharField(source="brand.slug", read_only=True)
    final_price = serializers.SerializerMethodField()
    original_price = serializers.SerializerMethodField()
    discount_percent = serializers.SerializerMethodField()
    is_discounted = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()
    is_purchasable = serializers.SerializerMethodField()
    available_stock = serializers.SerializerMethodField()
    favorite_count = serializers.SerializerMethodField()
    sales_count = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "slug", "short_description", "base_price",
            "category", "category_name", "category_slug", "brand",
            "brand_name", "brand_slug", "gender", "status", "is_featured",
            "is_bestseller", "is_new", "discount_percent", "discount_starts_at",
            "discount_ends_at", "is_discounted", "final_price", "original_price",
            "in_stock", "is_purchasable", "available_stock", "favorite_count",
            "sales_count", "variants", "primary_image", "created_at",
        ]

    def _variants(self, obj):
        request = self.context.get("request")
        is_staff = bool(request and getattr(request.user, "is_staff", False))
        variants = list(obj.variants.all())
        if not is_staff:
            variants = [
                v for v in variants
                if v.is_active and v.available_stock > 0
            ]
        return variants

    def _price_stats(self, obj):
        cache = getattr(self, "_price_stats_cache", None)
        if cache is None:
            cache = {}
            self._price_stats_cache = cache
        cache_key = obj.pk
        if cache_key in cache:
            return cache[cache_key]
        now = timezone.now()
        active_variants = list(obj.variants.all())
        request = self.context.get("request")
        is_staff = bool(request and getattr(request.user, "is_staff", False))
        if is_staff:
            price_variants = [v for v in active_variants if v.is_active]
        else:
            price_variants = [
                v for v in active_variants
                if v.is_active and v.available_stock > 0
            ]
        if price_variants:
            originals = [
                max(int(obj.base_price or 0) + int(v.price_modifier or 0), 0)
                for v in price_variants
            ]
            original_price = min(originals)
            final_prices = [obj.apply_discount(price, now) for price in originals]
            final_price = min(final_prices)
            available_stock = sum(max(v.available_stock, 0) for v in price_variants)
            in_stock = available_stock > 0
        else:
            original_price = max(int(obj.base_price or 0), 0)
            final_price = obj.apply_discount(original_price, now)
            available_stock = 0
            in_stock = False
        stats = {
            "original_price": original_price,
            "final_price": final_price,
            "available_stock": available_stock,
            "in_stock": in_stock,
            "is_purchasable": bool(in_stock and final_price > 0),
            "discount_percent": obj.active_discount_percent(now),
            "is_discounted": final_price < original_price,
        }
        cache[cache_key] = stats
        return stats

    @extend_schema_field(serializers.IntegerField())
    def get_final_price(self, obj):
        return self._price_stats(obj)["final_price"]

    @extend_schema_field(serializers.IntegerField())
    def get_original_price(self, obj):
        return self._price_stats(obj)["original_price"]

    @extend_schema_field(serializers.IntegerField())
    def get_discount_percent(self, obj):
        return self._price_stats(obj)["discount_percent"]

    @extend_schema_field(serializers.BooleanField())
    def get_is_discounted(self, obj):
        return self._price_stats(obj)["is_discounted"]

    @extend_schema_field(serializers.BooleanField())
    def get_in_stock(self, obj):
        return self._price_stats(obj)["in_stock"]

    @extend_schema_field(serializers.BooleanField())
    def get_is_purchasable(self, obj):
        return self._price_stats(obj)["is_purchasable"]

    @extend_schema_field(serializers.IntegerField())
    def get_available_stock(self, obj):
        return self._price_stats(obj)["available_stock"]

    @extend_schema_field(serializers.IntegerField())
    def get_favorite_count(self, obj):
        value = getattr(obj, "favorite_count", None)
        if value is not None:
            return int(value)
        return obj.favorites.count()

    @extend_schema_field(serializers.IntegerField())
    def get_sales_count(self, obj):
        value = getattr(obj, "sales_count", None)
        if value is not None:
            return int(value)
        from apps.orders.models import OrderItem
        from django.db.models import Sum

        return (
            OrderItem.objects.filter(
                variant__product=obj,
                order__payment_status="successful",
            )
            .exclude(order__status="cancelled")
            .aggregate(total=Sum("quantity"))["total"]
            or 0
        )

    @extend_schema_field({
        "type": "array",
        "items": {
            "oneOf": [
                {"$ref": "#/components/schemas/PublicProductVariant"},
                {"$ref": "#/components/schemas/ProductVariant"},
            ]
        },
    })
    def get_variants(self, obj):
        variants = self._variants(obj)
        request = self.context.get("request")
        serializer_cls = (
            ProductVariantSerializer
            if request and getattr(request.user, "is_staff", False)
            else PublicProductVariantSerializer
        )
        return serializer_cls(variants, many=True, context=self.context).data

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_primary_image(self, obj):
        return _primary_image_url(obj, self.context.get("request"))


class ProductDetailSerializer(ProductListSerializer):
    """برای صفحه جزئیات محصول."""
    attribute_values = ProductAttributeValueSerializer(many=True, read_only=True)
    category = CategorySerializer(read_only=True)
    brand = BrandSerializer(read_only=True)

    class Meta(ProductListSerializer.Meta):
        fields = [
            "id", "name", "slug", "description", "short_description",
            "base_price", "category", "category_name", "category_slug",
            "brand", "brand_name", "brand_slug", "gender", "status",
            "is_featured", "is_bestseller", "is_new", "discount_percent",
            "discount_starts_at", "discount_ends_at", "is_discounted",
            "final_price", "original_price", "in_stock", "is_purchasable",
            "available_stock", "favorite_count", "sales_count", "variants",
            "attribute_values", "primary_image", "created_at",
        ]


class ProductVariantWriteSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    color_hex = serializers.CharField(required=False, allow_blank=True, max_length=7)
    sku = serializers.CharField(required=False, allow_blank=True, max_length=60)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "color", "color_hex", "size", "sku", "stock", "reserved_stock",
            "price_modifier", "is_active",
        ]
        read_only_fields = ["reserved_stock"]

    def validate_color_hex(self, value):
        value = str(value or "").strip()
        if not value:
            return "#CCCCCC"
        if not value.startswith("#"):
            value = f"#{value}"
        if not re.match(r"^#[0-9A-Fa-f]{6}$", value):
            raise serializers.ValidationError(
                "کد رنگ HEX باید به شکل #RRGGBB باشد."
            )
        return value.upper()

    def validate_sku(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("SKU واریانت الزامی است.")
        return value


class ProductCreateUpdateSerializer(serializers.ModelSerializer):
    variants = ProductVariantWriteSerializer(many=True, required=False)
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=220)
    placements = serializers.JSONField(required=False, write_only=True)
    discount_percent = serializers.IntegerField(required=False, min_value=0, max_value=100)

    class Meta:
        model = Product
        fields = [
            "name", "slug", "description", "short_description",
            "category", "brand", "gender", "base_price", "status",
            "is_featured", "is_bestseller", "is_new", "discount_percent",
            "discount_starts_at", "discount_ends_at", "variants", "placements",
        ]

    def validate_name(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("نام محصول الزامی است.")
        return value

    def validate_base_price(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError("قیمت پایه نمی‌تواند منفی باشد.")
        return value

    def validate(self, attrs):
        status_val = attrs.get(
            "status", self.instance.status if self.instance else "draft"
        )
        variants = attrs.get("variants")
        if status_val == "published":
            if variants is not None:
                active_exists = any(v.get("is_active", True) for v in variants)
                if not active_exists:
                    raise serializers.ValidationError(
                        {"variants": "برای انتشار محصول حداقل یک واریانت فعال لازم است."}
                    )
            elif self.instance is None or not self.instance.variants.filter(is_active=True).exists():
                raise serializers.ValidationError(
                    {"variants": "برای انتشار محصول حداقل یک واریانت فعال لازم است."}
                )
        starts = attrs.get(
            "discount_starts_at",
            self.instance.discount_starts_at if self.instance else None,
        )
        ends = attrs.get(
            "discount_ends_at",
            self.instance.discount_ends_at if self.instance else None,
        )
        if starts and ends and ends <= starts:
            raise serializers.ValidationError(
                {"discount_ends_at": "تاریخ پایان تخفیف باید بعد از تاریخ شروع باشد."}
            )
        if "placements" in attrs:
            try:
                attrs["placements"] = normalize_placements(attrs.get("placements"))
            except ValueError as exc:
                raise serializers.ValidationError({"placements": str(exc)})
        if variants:
            pairs = set()
            skus = set()
            existing_variants = (
                list(self.instance.variants.all()) if self.instance is not None else []
            )
            existing_by_id = {item.id: item for item in existing_variants}
            existing_by_pair = {
                (item.color, item.size): item for item in existing_variants
            }
            for v in variants:
                color = str(v.get("color") or "").strip()
                size = str(v.get("size") or "").strip()
                if not color or not size:
                    raise serializers.ValidationError(
                        {"variants": "رنگ و سایز برای هر واریانت الزامی است."}
                    )
                hex_value = str(v.get("color_hex") or "").strip()
                if hex_value:
                    if not hex_value.startswith("#"):
                        hex_value = f"#{hex_value}"
                    if not re.match(r"^#[0-9A-Fa-f]{6}$", hex_value):
                        raise serializers.ValidationError(
                            {"variants": f"کد رنگ HEX برای رنگ «{color}» نامعتبر است."}
                        )
                    v["color_hex"] = hex_value.upper()
                elif self.instance is None:
                    v["color_hex"] = "#CCCCCC"
                pair = (color, size)
                if pair in pairs:
                    raise serializers.ValidationError(
                        {"variants": f"واریانت تکراری برای رنگ «{color}» و سایز «{size}»."}
                    )
                pairs.add(pair)
                raw_id = v.get("id")
                try:
                    vid = int(raw_id) if raw_id not in (None, "") else None
                except (TypeError, ValueError):
                    vid = None
                inst = existing_by_id.get(vid) if vid else None
                if inst is None:
                    inst = existing_by_pair.get(pair)
                sku = str(v.get("sku") or "").strip()
                if not sku:
                    if inst is None:
                        raise serializers.ValidationError(
                            {"variants": "SKU واریانت الزامی است."}
                        )
                    sku = inst.sku
                if sku in skus:
                    raise serializers.ValidationError({"variants": f"SKU تکراری: {sku}"})
                skus.add(sku)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        variants_data = validated_data.pop("variants", [])
        placements_data = validated_data.pop("placements", None)
        product = Product.objects.create(**validated_data)
        try:
            self._save_variants(product, variants_data)
        except IntegrityError:
            raise serializers.ValidationError(
                {"slug": "اسلاگ محصول تکراری است."}
            )
        if placements_data is None:
            placements_data = derive_placements_from_legacy(product)
        sync_product_placements(product, placements_data)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        variants_data = validated_data.pop("variants", None)
        placements_data = validated_data.pop("placements", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        try:
            instance.save()
        except IntegrityError:
            raise serializers.ValidationError({"slug": "اسلاگ محصول تکراری است."})
        if variants_data is not None:
            try:
                self._save_variants(instance, variants_data)
            except IntegrityError:
                raise serializers.ValidationError(
                    {"variants": "SKU واریانت تکراری است."}
                )
        if placements_data is not None:
            sync_product_placements(instance, placements_data)
        else:
            changed_flags = [
                flag for flag in LEGACY_FLAG_BY_SECTION.values() if flag in validated_data
            ]
            if changed_flags:
                sync_legacy_flags_to_placements(instance, changed_flags)
        return instance

    @staticmethod
    def _save_variants(product, variants_data):
        """بروزرسانی واریانت‌ها با حفظ شناسه و تصاویر واریانت‌های موجود."""
        existing = {
            v.id: v
            for v in ProductVariant.objects.select_for_update()
            .select_related("product")
            .filter(product=product)
        }
        used_ids = set()
        seen_pairs = set()
        seen_skus = set()
        for v in variants_data:
            data = dict(v)
            vid = data.pop("id", None)
            inst = existing.get(vid) if vid and vid not in used_ids else None
            if inst is None:
                # تطبیق با رنگ+سایز قبلی برای جلوگیری از حذف ناخواسته تصاویر
                inst = next(
                    (
                        item for item in existing.values()
                        if item.id not in used_ids
                        and item.color == data.get("color")
                        and item.size == data.get("size")
                    ),
                    None,
                )
            color = data.get("color", inst.color if inst else "")
            size = data.get("size", inst.size if inst else "")
            if not color or not size:
                raise serializers.ValidationError(
                    {"variants": "رنگ و سایز برای هر واریانت الزامی است."}
                )
            if (color, size) in seen_pairs:
                raise serializers.ValidationError(
                    {"variants": f"واریانت تکراری برای رنگ «{color}» و سایز «{size}»."}
                )
            seen_pairs.add((color, size))
            sku = str(data.get("sku") or "").strip()
            if not sku:
                if inst is None:
                    raise serializers.ValidationError(
                        {"variants": "SKU واریانت الزامی است."}
                    )
                sku = inst.sku
            data["sku"] = sku
            if sku in seen_skus:
                raise serializers.ValidationError({"variants": f"SKU تکراری: {sku}"})
            seen_skus.add(sku)
            stock = data.get("stock", inst.stock if inst else 0)
            if stock is None or stock < 0:
                raise serializers.ValidationError(
                    {"variants": "موجودی نمی‌تواند منفی باشد."}
                )
            if inst is not None and stock < inst.reserved_stock:
                raise serializers.ValidationError(
                    {"variants": "موجودی نمی‌تواند کمتر از مقدار رزروشده باشد."}
                )
            price_mod = data.get("price_modifier", inst.price_modifier if inst else 0)
            if product.base_price + price_mod < 0:
                raise serializers.ValidationError(
                    {"variants": "قیمت نهایی واریانت نمی‌تواند منفی باشد."}
                )
            existing_sku = ProductVariant.objects.filter(sku=sku)
            if inst is not None:
                existing_sku = existing_sku.exclude(pk=inst.pk)
            if existing_sku.exists():
                raise serializers.ValidationError(
                    {"variants": f"SKU تکراری: {sku}"}
                )
            if inst is not None:
                for attr, value in data.items():
                    setattr(inst, attr, value)
                try:
                    inst.save()
                except IntegrityError:
                    raise serializers.ValidationError(
                        {"variants": f"SKU تکراری: {sku}"}
                    )
                used_ids.add(inst.id)
            else:
                created = ProductVariant.objects.create(product=product, **data)
                used_ids.add(created.id)
        # حذف یا غیرفعال‌سازی واریانت‌های حذف‌شده
        for variant in product.variants.exclude(id__in=used_ids):
            if variant.orderitem_set.exists() or variant.reserved_stock > 0:
                if variant.is_active:
                    variant.is_active = False
                    variant.save(update_fields=["is_active"])
            else:
                variant.delete()


class ProductFavoriteRequestSerializer(serializers.Serializer):
    visitor_key = serializers.CharField(required=False, allow_blank=True)
    visitor = serializers.CharField(required=False, allow_blank=True)
    action = serializers.ChoiceField(
        choices=["toggle", "add", "like", "remove", "unlike"],
        required=False,
        default="toggle",
    )


class ProductFavoriteResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    favorited = serializers.BooleanField()
    favorite_count = serializers.IntegerField()


class HomeSectionPayloadSerializer(serializers.Serializer):
    key = serializers.CharField()
    title = serializers.CharField()
    subtitle = serializers.CharField(allow_blank=True)
    is_active = serializers.BooleanField()
    is_manual = serializers.BooleanField()
    display_limit = serializers.IntegerField()
    sort_order = serializers.IntegerField()
    show_view_all = serializers.BooleanField()
    total_count = serializers.IntegerField()
    products = ProductListSerializer(many=True)


class HomeSectionListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    sections = HomeSectionPayloadSerializer(many=True)


class HomeSectionDetailResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    section = HomeSectionPayloadSerializer()


class PaginatedProductListResponseSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = ProductListSerializer(many=True)
