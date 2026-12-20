import re
import secrets
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import Address
from apps.catalog.models import ProductVariant
from apps.core.models import StoreSetting
from apps.discounts.models import DiscountCode
from .models import Order, OrderItem, OrderStatusHistory
from .presentation import serialize_order_core
from .services import expire_stale_orders

MOBILE_RE = re.compile(r"^09\d{9}$")
POSTAL_RE = re.compile(r"^\d{10}$")


def normalize_mobile(value):
    value = str(value or "").strip()
    value = value.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    value = value.replace(" ", "").replace("-", "")
    if value.startswith("+98"):
        value = "0" + value[3:]
    elif value.startswith("0098"):
        value = "0" + value[4:]
    elif value.startswith("98") and len(value) == 12:
        value = "0" + value[2:]
    return value


class OrderShipmentSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    carrier = serializers.CharField()
    carrier_label = serializers.CharField()
    tracking_code = serializers.CharField(allow_blank=True)
    shipped_at = serializers.DateTimeField(allow_null=True)
    tracking_url = serializers.CharField(allow_blank=True)
    notes = serializers.CharField(allow_blank=True)
    updated_at = serializers.DateTimeField(allow_null=True)


class AdminOrderShipmentSerializer(OrderShipmentSerializer):
    created_at = serializers.DateTimeField(allow_null=True)


class OrderStatusHistorySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    from_status = serializers.CharField(allow_blank=True)
    from_status_label = serializers.CharField(allow_blank=True)
    to_status = serializers.CharField()
    to_status_label = serializers.CharField()
    note = serializers.CharField(allow_blank=True)
    created_at = serializers.DateTimeField()


class AdminOrderStatusHistorySerializer(OrderStatusHistorySerializer):
    changed_by_name = serializers.CharField(allow_null=True)
    changed_by_mobile = serializers.CharField(allow_null=True)


class OrderTimelineItemSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    completed = serializers.BooleanField()
    current = serializers.BooleanField()
    at = serializers.DateTimeField(allow_null=True)


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = [
            "id", "variant", "product_name_snapshot", "color", "size",
            "quantity", "unit_price", "total_price",
        ]


class OrderSerializer(serializers.ModelSerializer):
    """سریالایزر سفارش مشتری: شامل اقلام، ارسال، تاریخچه و تایم‌لاین."""

    items = OrderItemSerializer(many=True, read_only=True)
    discount_code = serializers.SerializerMethodField()
    shipment = serializers.SerializerMethodField()
    status_history = serializers.SerializerMethodField()
    timeline = serializers.SerializerMethodField()
    status_label = serializers.SerializerMethodField()
    payment_status_label = serializers.SerializerMethodField()
    items_count = serializers.SerializerMethodField()
    paid_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = Order
        fields = [
            "id", "order_number", "user", "guest_name", "guest_mobile", "guest_province",
            "guest_city", "guest_address", "guest_postal_code", "shipping_cost", "discount_amount",
            "discount_code", "subtotal", "total_amount", "status", "status_label",
            "payment_status", "payment_status_label", "inventory_state",
            "reservation_expires_at", "cancellation_reason", "guest_token", "paid_at",
            "shipment", "status_history", "timeline", "items", "items_count",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "order_number", "user", "status", "payment_status", "inventory_state",
            "reservation_expires_at", "guest_token", "paid_at", "created_at", "updated_at",
        ]

    def _core(self, obj):
        # از ساختار مشترک استفاده می‌کنیم تا منطق تایم‌لاین و تاریخچه یکسان بماند.
        if not hasattr(obj, "_serialized_core_cache"):
            obj._serialized_core_cache = serialize_order_core(obj, include_internal=False)
        return obj._serialized_core_cache

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_discount_code(self, obj):
        return self._core(obj)["discount_code"]

    @extend_schema_field(OrderShipmentSerializer(allow_null=True))
    def get_shipment(self, obj):
        return self._core(obj)["shipment"]

    @extend_schema_field(OrderStatusHistorySerializer(many=True))
    def get_status_history(self, obj):
        return self._core(obj)["status_history"]

    @extend_schema_field(OrderTimelineItemSerializer(many=True))
    def get_timeline(self, obj):
        return self._core(obj)["timeline"]

    @extend_schema_field(serializers.CharField())
    def get_status_label(self, obj):
        return self._core(obj)["status_label"]

    @extend_schema_field(serializers.CharField())
    def get_payment_status_label(self, obj):
        return self._core(obj)["payment_status_label"]

    @extend_schema_field(serializers.IntegerField())
    def get_items_count(self, obj):
        return self._core(obj)["items_count"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        core = self._core(instance)
        # فیلدهای محاسبه‌شده مشترک
        data["status_label"] = core["status_label"]
        data["payment_status_label"] = core["payment_status_label"]
        data["timeline"] = core["timeline"]
        data["status_history"] = core["status_history"]
        data["shipment"] = core["shipment"]
        data["discount_code"] = core["discount_code"]
        data["items_count"] = core["items_count"]
        return data


class OrderItemInputSerializer(serializers.Serializer):
    variant = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=100, default=1)


class OrderCreateSerializer(serializers.Serializer):
    guest_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    guest_mobile = serializers.CharField(max_length=20, required=False, allow_blank=True)
    guest_province = serializers.CharField(max_length=100, required=False, allow_blank=True)
    guest_city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    guest_address = serializers.CharField(required=False, allow_blank=True)
    guest_postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    items = OrderItemInputSerializer(many=True, allow_empty=False)
    address_id = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    coupon_code = serializers.CharField(required=False, allow_blank=True, max_length=40)
    idempotency_key = serializers.CharField(required=False, allow_blank=True, max_length=100)

    def validate_guest_mobile(self, value):
        return normalize_mobile(value)

    def validate_guest_postal_code(self, value):
        return str(value or "").translate(
            str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")
        ).strip()

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None) if request else None
        if not getattr(user, "is_authenticated", False):
            user = None

        if user is not None:
            address = None
            address_id = attrs.get("address_id")
            if address_id:
                address = Address.objects.filter(pk=address_id, user=user).first()
                if address is None:
                    raise serializers.ValidationError(
                        {"address_id": "آدرس انتخاب‌شده یافت نشد یا متعلق به شما نیست."}
                    )
            attrs["guest_name"] = (
                attrs.get("guest_name")
                or (address.recipient_name if address else "")
                or user.get_full_name()
                or ""
            ).strip()
            attrs["guest_mobile"] = normalize_mobile(
                attrs.get("guest_mobile")
                or (address.recipient_mobile if address else "")
                or user.mobile
            )
            attrs["guest_province"] = (
                attrs.get("guest_province")
                or (address.province if address else "")
                or user.province
                or ""
            ).strip()
            attrs["guest_city"] = (
                attrs.get("guest_city")
                or (address.city if address else "")
                or user.city
                or ""
            ).strip()
            attrs["guest_address"] = (
                attrs.get("guest_address")
                or (address.address if address else "")
                or user.default_address
                or ""
            ).strip()
            attrs["guest_postal_code"] = (
                attrs.get("guest_postal_code")
                or (address.postal_code if address else "")
                or user.postal_code
                or ""
            ).strip()
        else:
            if attrs.get("address_id"):
                raise serializers.ValidationError(
                    {"address_id": "ثبت آدرس ذخیره‌شده فقط برای کاربران واردشده امکان‌پذیر است."}
                )
            attrs["guest_name"] = (attrs.get("guest_name") or "").strip()
            attrs["guest_mobile"] = normalize_mobile(attrs.get("guest_mobile", ""))
            attrs["guest_province"] = (attrs.get("guest_province") or "").strip()
            attrs["guest_city"] = (attrs.get("guest_city") or "").strip()
            attrs["guest_address"] = (attrs.get("guest_address") or "").strip()
            attrs["guest_postal_code"] = (attrs.get("guest_postal_code") or "").strip()

        missing = []
        labels = {
            "guest_name": "نام گیرنده",
            "guest_mobile": "شماره موبایل",
            "guest_province": "استان",
            "guest_city": "شهر",
            "guest_address": "نشانی کامل",
            "guest_postal_code": "کد پستی",
        }
        for field, label in labels.items():
            if not attrs.get(field):
                missing.append(label)
        if missing:
            raise serializers.ValidationError(
                {"guest_info": f"فیلدهای الزامی ارسال ناقص است: {'، '.join(missing)}"}
            )
        if not MOBILE_RE.match(attrs["guest_mobile"]):
            raise serializers.ValidationError(
                {"guest_mobile": "شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود."}
            )
        if not POSTAL_RE.match(attrs["guest_postal_code"]):
            raise serializers.ValidationError(
                {"guest_postal_code": "کد پستی باید ۱۰ رقم باشد."}
            )
        return attrs

    def create(self, validated_data):
        self.reused = False
        items_data = validated_data.pop("items")
        validated_data.pop("address_id", None)
        coupon_code = (validated_data.pop("coupon_code", "") or "").strip()
        idempotency_key = (validated_data.pop("idempotency_key", "") or "").strip() or None
        user = validated_data.pop("user", None)
        guest_mobile = validated_data.get("guest_mobile")

        def _same_owner(existing):
            return (
                (user is not None and existing.user_id == user.id)
                or (
                    user is None
                    and existing.user_id is None
                    and existing.guest_mobile == guest_mobile
                )
            )

        try:
            return self._create_locked(
                validated_data,
                items_data=items_data,
                coupon_code=coupon_code,
                idempotency_key=idempotency_key,
                user=user,
                same_owner=_same_owner,
            )
        except IntegrityError:
            # درخواست هم‌زمان با همان کلید idempotency؛ سفارش برنده را برگردان.
            if idempotency_key:
                existing = Order.objects.filter(idempotency_key=idempotency_key).first()
                if existing is not None and _same_owner(existing):
                    self.reused = True
                    return existing
            raise serializers.ValidationError(
                {"idempotency_key": "ثبت سفارش هم‌زمان انجام شد؛ لطفاً دوباره تلاش کنید."}
            )

    def _create_locked(
        self, validated_data, *, items_data, coupon_code, idempotency_key, user, same_owner
    ):
        with transaction.atomic():
            if idempotency_key:
                existing = (
                    Order.objects.select_for_update()
                    .filter(idempotency_key=idempotency_key)
                    .first()
                )
                if existing is not None:
                    if not same_owner(existing):
                        raise serializers.ValidationError(
                            {"idempotency_key": "این کلید درخواست قبلاً استفاده شده است."}
                        )
                    self.reused = True
                    return existing

            # آزادسازی رزروهای منقضی پیش از بررسی موجودی
            expire_stale_orders(limit=50)

            # ادغام آیتم‌های تکراری همان واریانت
            merged_items = {}
            for item in items_data:
                vid = item["variant"]
                merged_items[vid] = merged_items.get(vid, 0) + item["quantity"]

            locked_variants = {}
            order_lines = []
            subtotal = 0
            for variant_id, quantity in merged_items.items():
                try:
                    variant = (
                        ProductVariant.objects.select_for_update()
                        .select_related("product", "product__category", "product__brand")
                        .get(pk=variant_id)
                    )
                except ProductVariant.DoesNotExist:
                    raise serializers.ValidationError(
                        {"items": "یکی از واریانت‌های انتخاب‌شده یافت نشد."}
                    )
                if (
                    not variant.is_active
                    or variant.product.status != "published"
                    or not variant.product.category.is_active
                    or not variant.product.brand.is_active
                ):
                    raise serializers.ValidationError(
                        {"items": "یکی از محصولات انتخاب‌شده غیرفعال است."}
                    )
                if variant.available_stock < quantity:
                    raise serializers.ValidationError(
                        {
                            "items": (
                                f"موجودی «{variant.product.name}» با رنگ {variant.color} "
                                f"و سایز {variant.size} کافی نیست."
                            )
                        }
                    )
                unit_price = variant.final_price
                if unit_price <= 0:
                    raise serializers.ValidationError(
                        {"items": "قیمت یکی از محصولات انتخاب‌شده نامعتبر است."}
                    )
                total_price = unit_price * quantity
                subtotal += total_price
                locked_variants[variant_id] = variant
                order_lines.append((variant, quantity, unit_price, total_price))

            discount = None
            discount_amount = 0
            if coupon_code:
                try:
                    discount = DiscountCode.objects.select_for_update().get(code__iexact=coupon_code)
                except DiscountCode.DoesNotExist:
                    raise serializers.ValidationError({"coupon_code": "کد تخفیف نامعتبر است."})
                if not discount.is_valid():
                    raise serializers.ValidationError(
                        {"coupon_code": "کد تخفیف منقضی شده یا غیرفعال است."}
                    )
                if subtotal < discount.min_order_amount:
                    raise serializers.ValidationError(
                        {
                            "coupon_code": (
                                f"حداقل مبلغ برای استفاده {discount.min_order_amount} تومان است."
                            )
                        }
                    )
                usage_qs = Order.objects.filter(discount=discount).exclude(
                    status="cancelled"
                ).exclude(payment_status__in=["failed", "cancelled"])
                if user is not None:
                    usage_qs = usage_qs.filter(user=user)
                else:
                    usage_qs = usage_qs.filter(
                        user__isnull=True, guest_mobile=validated_data.get("guest_mobile")
                    )
                per_user_limit = discount.max_uses_per_user or 0
                if per_user_limit > 0 and usage_qs.count() >= per_user_limit:
                    raise serializers.ValidationError(
                        {"coupon_code": "سقف استفاده از این کد تخفیف برای شما تکمیل شده است."}
                    )
                if discount.type == "percentage":
                    discount_amount = int(subtotal * discount.value / 100)
                else:
                    discount_amount = discount.value
                discount_amount = min(discount_amount, subtotal)

            # رزرو اتمیک تک‌تک واریانت‌ها
            for variant, quantity, _unit_price, _total_price in order_lines:
                if not variant.reserve(quantity):
                    raise serializers.ValidationError(
                        {"items": "موجودی محصول هم‌زمان توسط خرید دیگری تکمیل شد؛ لطفاً دوباره تلاش کنید."}
                    )

            settings_obj = StoreSetting.load()
            shipping_cost = settings_obj.calculate_shipping(subtotal)
            total_amount = max(subtotal + shipping_cost - discount_amount, 0)

            order_number = ""
            for _ in range(10):
                order_number = f"FRV-{timezone.now():%y%m%d}-{uuid.uuid4().hex[:8].upper()}"
                if not Order.objects.filter(order_number=order_number).exists():
                    break

            reservation_minutes = int(getattr(settings, "ORDER_RESERVATION_MINUTES", 30) or 30)
            order = Order.objects.create(
                order_number=order_number,
                user=user,
                guest_name=validated_data.get("guest_name", "") or "",
                guest_mobile=validated_data.get("guest_mobile", "") or "",
                guest_province=validated_data.get("guest_province", "") or "",
                guest_city=validated_data.get("guest_city", "") or "",
                guest_address=validated_data.get("guest_address", "") or "",
                guest_postal_code=validated_data.get("guest_postal_code", "") or "",
                shipping_cost=shipping_cost,
                discount_amount=discount_amount,
                subtotal=subtotal,
                total_amount=total_amount,
                discount=discount,
                inventory_state="reserved",
                reservation_expires_at=timezone.now() + timedelta(minutes=reservation_minutes),
                idempotency_key=idempotency_key,
                guest_token=secrets.token_urlsafe(32),
                status="awaiting_payment",
                payment_status="pending",
            )
            for variant, quantity, unit_price, total_price in order_lines:
                OrderItem.objects.create(
                    order=order,
                    variant=variant,
                    product_name_snapshot=variant.product.name,
                    color=variant.color,
                    size=variant.size,
                    quantity=quantity,
                    unit_price=unit_price,
                    total_price=total_price,
                )
            OrderStatusHistory.objects.create(
                order=order,
                from_status="",
                to_status="awaiting_payment",
                note="ثبت سفارش",
            )
            if discount is not None:
                discount.used_count = (discount.used_count or 0) + 1
                discount.save(update_fields=["used_count"])

        return order



class OrderTrackResponseSerializer(OrderSerializer):
    class Meta(OrderSerializer.Meta):
        fields = [f for f in OrderSerializer.Meta.fields if f != "guest_token"]
        read_only_fields = [
            f for f in OrderSerializer.Meta.read_only_fields if f != "guest_token"
        ]


class OrderTrackRequestSerializer(serializers.Serializer):
    order_number = serializers.CharField()
    mobile = serializers.CharField()


class OrderCancelRequestSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)


class OrderCancelResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    order = OrderSerializer()


class NewOrdersResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    orders = OrderSerializer(many=True)
