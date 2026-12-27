"""
VNهای ادمین پنل مدیریت KATONI PURE.
آمار دیشبورد و عملیات کامل CRUD برای داشبورد مدیر.
"""

import json
import re
import uuid
from urllib.parse import quote

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAdminUser, AllowAny
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework import status
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum, ProtectedError
from django.utils.dateparse import parse_date, parse_datetime
from django.utils import timezone
from django.shortcuts import get_object_or_404
from datetime import timedelta
from PIL import Image

from apps.orders.models import Order, OrderStatusHistory, Shipment
from apps.orders.presentation import serialize_order_core, STATUS_LABELS
from apps.orders.services import cancel_order, record_order_status
from apps.catalog.models import (
    Product, ProductVariant, Category, Brand, ProductImage, HomeSection, ProductPlacement,
)
from apps.catalog.homepage import (
    MANUAL_SECTIONS,
    SECTION_DEFINITIONS,
    SECTION_KEYS,
    annotate_final_price,
    annotate_product_metrics,
    derive_placements_from_legacy,
    ensure_home_sections,
    get_section_products,
    normalize_placements,
    section_label,
    sync_legacy_flag_for_section,
    sync_legacy_flags_to_placements,
    sync_product_placements,
)
from apps.catalog.serializers import ProductListSerializer
from apps.accounts.models import Address, User
from apps.accounts.serializers import AddressSerializer
from apps.discounts.models import DiscountCode
from apps.banners.models import (
    BASKETBALL_ALIGN_CHOICES,
    BASKETBALL_LOGO_POSITION_CHOICES,
    BASKETBALL_MAX_LOGO_HEIGHT,
    BASKETBALL_MAX_MIN_HEIGHT,
    BASKETBALL_MAX_RADIUS,
    BASKETBALL_MEDIA_POSITION_CHOICES,
    BASKETBALL_MIN_LOGO_HEIGHT,
    BASKETBALL_MIN_MIN_HEIGHT,
    BASKETBALL_MIN_RADIUS,
    DEFAULT_BASKETBALL_BORDER_RADIUS,
    DEFAULT_BASKETBALL_LOGO_HEIGHT,
    DEFAULT_BASKETBALL_MIN_HEIGHT,
    DEFAULT_BASKETBALL_TEXT_COLOR,
    DEFAULT_BASKETBALL_TITLE_COLOR,
    DEFAULT_SLIDE_INTERVAL_MS,
    DESTINATION_TYPE_CUSTOM,
    DESTINATION_TYPES,
    MAX_SLIDE_INTERVAL_MS,
    MIN_SLIDE_INTERVAL_MS,
    STATIC_DESTINATION_PATHS,
    Banner,
    BasketballBanner,
    normalize_basketball_tags,
    normalize_hex_color,
    normalize_placement,
    validate_basketball_image,
    validate_basketball_logo,
)
from .models import NewsletterSubscriber, StoreSetting
from .schema import APIErrorSerializer
from .serializers import (
    AdminBannerCreateRequestSerializer,
    AdminBannerListResponseSerializer,
    AdminBannerResponseSerializer,
    AdminBannerWriteSerializer,
    AdminBasketballBannerResponseSerializer,
    AdminBasketballBannerUpdateRequestSerializer,
    AdminBrandCreateRequestSerializer,
    AdminBrandListResponseSerializer,
    AdminBrandResponseSerializer,
    AdminBrandWriteSerializer,
    AdminCategoryCreateRequestSerializer,
    AdminCategoryListResponseSerializer,
    AdminCategoryReorderRequestSerializer,
    AdminCategoryResponseSerializer,
    AdminCategoryWriteSerializer,
    AdminCustomerListResponseSerializer,
    AdminCustomerResponseSerializer,
    AdminCustomerUpdateRequestSerializer,
    AdminDiscountCreateRequestSerializer,
    AdminDiscountListResponseSerializer,
    AdminDiscountResponseSerializer,
    AdminDiscountWriteSerializer,
    AdminHomeSectionDetailResponseSerializer,
    AdminHomeSectionListResponseSerializer,
    AdminHomeSectionMessageResponseSerializer,
    AdminHomeSectionProductAddRequestSerializer,
    AdminHomeSectionProductReorderRequestSerializer,
    AdminHomeSectionUpdateRequestSerializer,
    AdminOrderListResponseSerializer,
    AdminOrderResponseSerializer,
    AdminOrderUpdateRequestSerializer,
    AdminProductCreateRequestSerializer,
    AdminProductListResponseSerializer,
    AdminProductResponseSerializer,
    AdminProductWriteSerializer,
    AdminSettingsResponseSerializer,
    AdminSettingsUpdateRequestSerializer,
    AdminUserCreateRequestSerializer,
    AdminUserListResponseSerializer,
    AdminUserResponseSerializer,
    AdminUserUpdateRequestSerializer,
    DashboardStatsResponseSerializer,
    HealthResponseSerializer,
    NewsletterSubscribeRequestSerializer,
    NewsletterSubscribeResponseSerializer,
    PublicSettingsResponseSerializer,
)


MOBILE_RE = re.compile(r"^09\d{9}$")
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _normalize_mobile(value):
    value = str(value or "").strip()
    value = value.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    value = value.replace(" ", "").replace("-", "")
    if value.startswith("+98"):
        value = "0" + value[3:]
    return value


def _validate_image_upload(uploaded, label="تصویر"):
    """اعتبارسنجی امن فایل تصویر (نوع واقعی، حجم) قبل از ذخیره."""
    if uploaded is None:
        return
    if getattr(uploaded, "size", 0) > MAX_IMAGE_BYTES:
        raise ValueError(f"حجم «{label}» نباید بیشتر از ۵ مگابایت باشد.")
    try:
        image = Image.open(uploaded)
        image_format = (image.format or "").upper()
        image.verify()
    except Exception:
        raise ValueError(f"فایل «{label}» تصویر معتبر نیست.")
    finally:
        try:
            uploaded.seek(0)
        except Exception:
            pass
    if image_format not in ALLOWED_IMAGE_FORMATS:
        raise ValueError(f"فرمت «{label}» مجاز نیست (JPEG, PNG, WEBP, GIF).")


def _validate_link_url(value):
    value = str(value or "").strip()
    if not value:
        return ""
    if value.startswith("//") or value.startswith("/\\"):
        raise ValueError("لینک مقصد نامعتبر است.")
    if value.startswith("/") or value.startswith("https://") or value.startswith("http://"):
        return value
    raise ValueError("لینک مقصد باید با / یا http(s):// شروع شود.")


def _page_params(request, default_size=20):
    try:
        page = max(int(request.query_params.get("page", 1)), 1)
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = int(request.query_params.get("page_size", default_size))
    except (TypeError, ValueError):
        page_size = default_size
    page_size = min(max(page_size, 1), 100)
    return page, page_size


def _validate_password_value(password):
    password = str(password or "")
    if len(password) < 8:
        raise ValueError("رمز عبور باید حداقل ۸ کاراکتر باشد.")
    try:
        validate_password(password)
    except DjangoValidationError as exc:
        raise ValueError(" ".join(exc.messages))


def _require_fields(data, fields):
    missing = [f for f in fields if f not in data or data[f] in (None, "")]
    if missing:
        return f"فیلدهای الزامی وارد نشده‌اند: {', '.join(missing)}"
    return None


def _validate_email_value(value):
    value = str(value or "").strip()
    if value:
        try:
            validate_email(value)
        except DjangoValidationError:
            raise ValueError("آدرس ایمیل نامعتبر است.")
    return value


def _ensure_nonnegative(value, label):
    if value is not None and value < 0:
        raise ValueError(f"«{label}» نمی‌تواند منفی باشد.")
    return value


def _parse_datetime_value(value, label):
    """تبدیل رشته datetime-local یا ISO به datetime آگاه از تایم‌زون."""
    if value in (None, ""):
        return None
    if hasattr(value, "tzinfo"):
        dt = value
    else:
        dt = parse_datetime(str(value))
        if dt is None:
            raise ValueError(f"فرمت تاریخ «{label}» نامعتبر است.")
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt)
    return dt


def _int_value(value, label, default=0, allow_none=False):
    if value in (None, ""):
        return None if allow_none else default
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValueError(f"مقدار «{label}» باید عدد باشد.")


class DashboardStatsView(APIView):
    """آمار دیشبورد مدیریت."""

    permission_classes = [IsAdminUser]

    @extend_schema(responses=DashboardStatsResponseSerializer)
    def get(self, request):
        now = timezone.now()
        last_24h = now - timedelta(hours=24)
        last_7d = now - timedelta(days=7)

        data = {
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
            "active_discounts": DiscountCode.objects.filter(is_active=True).count(),
            "active_banners": Banner.objects.filter(is_active=True).count(),
        }
        return Response({"success": True, "stats": data})


# ---------------------------------------------------------------------------
# Products
# ---------------------------------------------------------------------------

def _truthy(value, default=False):
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


def _parse_variants(data):
    """خواندن JSON واریانت‌ها از درخواست (multipart یا JSON)."""
    raw = data.get("variants") if hasattr(data, "get") else None
    if raw is None:
        return None
    if isinstance(raw, str):
        if not raw.strip():
            return []
        try:
            raw = json.loads(raw)
        except (ValueError, TypeError):
            raise ValueError("فرمت اطلاعات واریانت‌ها نامعتبر است.")
    if raw in (None, ""):
        return []
    if not isinstance(raw, list):
        raise ValueError("اطلاعات واریانت‌ها باید یک لیست باشد.")
    return raw


def _media_url(request, file_field):
    """آدرس نسبی فایل را برمی‌گرداند تا در هر دامنه/پروکسی درست نمایش داده شود."""
    if not file_field:
        return None
    try:
        return file_field.url
    except ValueError:
        return None


def _parse_placements(data):
    """خواندن و اعتبارسنجی جایگاه‌های صفحه اصلی از درخواست ادمین."""
    if "placements" not in data:
        return None
    raw = data.get("placements")
    if isinstance(raw, str):
        if not raw.strip():
            raw = []
        else:
            try:
                raw = json.loads(raw)
            except (TypeError, ValueError):
                raise ValueError("فرمت اطلاعات جایگاه‌های نمایش نامعتبر است.")
    try:
        return normalize_placements(raw)
    except ValueError as exc:
        raise ValueError(str(exc))


def _apply_product_discount(product, data):
    if "discount_percent" in data:
        percent = _int_value(data.get("discount_percent"), "درصد تخفیف", 0)
        if percent < 0 or percent > 100:
            raise ValueError("درصد تخفیف محصول باید بین ۰ تا ۱۰۰ باشد.")
        product.discount_percent = percent
    if "discount_starts_at" in data:
        product.discount_starts_at = _parse_datetime_value(
            data.get("discount_starts_at"), "شروع تخفیف محصول"
        )
    if "discount_ends_at" in data:
        product.discount_ends_at = _parse_datetime_value(
            data.get("discount_ends_at"), "پایان تخفیف محصول"
        )
    if (
        product.discount_starts_at
        and product.discount_ends_at
        and product.discount_ends_at <= product.discount_starts_at
    ):
        raise ValueError("تاریخ پایان تخفیف محصول باید بعد از تاریخ شروع باشد.")


def _serialize_admin_product(request, product):
    variants = []
    variants_list = sorted(product.variants.all(), key=lambda v: v.id)
    for v in variants_list:
        images = [
            {
                "id": img.id,
                "image": _media_url(request, img.image),
                "image_url": _media_url(request, img.image),
                "is_primary": img.is_primary,
                "alt_text": img.alt_text,
                "sort_order": img.sort_order,
            }
            for img in v.images.all()
        ]
        variants.append(
            {
                "id": v.id,
                "color": v.color,
                "color_hex": v.color_hex,
                "size": v.size,
                "sku": v.sku,
                "stock": v.stock,
                "reserved_stock": v.reserved_stock,
                "price_modifier": v.price_modifier,
                "is_active": v.is_active,
                "images": images,
            }
        )
    placements = sorted(
        product.placements.all(),
        key=lambda p: (
            SECTION_DEFINITIONS.get(p.section, {}).get("sort_order", 999),
            p.sort_order,
            p.id,
        ),
    )
    active_percent = product.active_discount_percent()
    now = timezone.now()
    original_prices = [
        max(int(product.base_price or 0) + int(v.price_modifier or 0), 0)
        for v in variants_list
        if v.is_active
    ]
    if not original_prices:
        original_prices = [max(int(product.base_price or 0), 0)]
    original_min = min(original_prices)
    final_min = min(product.apply_discount(price, now) for price in original_prices)
    return {
        "id": product.id,
        "name": product.name,
        "slug": product.slug,
        "description": product.description,
        "short_description": product.short_description,
        "category": product.category_id,
        "category_name": product.category.name,
        "brand": product.brand_id,
        "brand_name": product.brand.name,
        "gender": product.gender,
        "base_price": product.base_price,
        "status": product.status,
        "is_featured": product.is_featured,
        "is_bestseller": product.is_bestseller,
        "is_new": product.is_new,
        "discount_percent": product.discount_percent,
        "active_discount_percent": active_percent,
        "discount_starts_at": (
            product.discount_starts_at.isoformat() if product.discount_starts_at else None
        ),
        "discount_ends_at": (
            product.discount_ends_at.isoformat() if product.discount_ends_at else None
        ),
        "is_discounted": final_min < original_min,
        "final_price": final_min,
        "original_price": original_min,
        "placements": [
            {
                "section": p.section,
                "section_label": section_label(p.section),
                "sort_order": p.sort_order,
            }
            for p in placements
        ],
        "created_at": product.created_at.isoformat(),
        "variants": variants,
    }


def _generate_sku(product, used):
    while True:
        sku = f"SKU-{product.id}-{uuid.uuid4().hex[:8].upper()}"
        if sku not in used and not ProductVariant.objects.filter(sku=sku).exists():
            return sku


def _sync_product_variants(product, request, variants_data):
    """
    واریانت‌ها را بدون حذف یک‌جا بروزرسانی می‌کند تا شناسه‌ها و تصاویر قبلی حفظ شوند.
    تصاویر جدید با کلید variant_image_<index> به واریانت همان ردیف متصل می‌شوند.
    """
    if variants_data is None:
        return

    existing = list(
        ProductVariant.objects.select_for_update()
        .filter(product=product)
        .prefetch_related("images")
        .order_by("id")
    )
    existing_by_id = {v.id: v for v in existing}
    existing_by_sku = {v.sku: v for v in existing}
    existing_by_pair = {(v.color, v.size): v for v in existing}

    normalized = []
    matches = []
    used_ids = set()
    seen_skus = set()
    seen_pairs = set()

    for raw in variants_data:
        if not isinstance(raw, dict):
            raise ValueError("اطلاعات هر واریانت نامعتبر است.")
        raw_id = raw.get("id")
        try:
            vid = int(raw_id) if raw_id not in (None, "") else None
        except (TypeError, ValueError):
            vid = None
        inst = None
        if vid in existing_by_id and vid not in used_ids:
            inst = existing_by_id[vid]

        # در PATCH جزئی، اگر فیلدهای هویتی واریانت موجود ارسال نشده باشند
        # همان مقادیر قبلی حفظ می‌شوند.
        color = str(raw.get("color") or "").strip()
        if not color and inst is not None:
            color = inst.color
        size = str(raw.get("size") or "").strip()
        if not size and inst is not None:
            size = inst.size
        if not color or not size:
            raise ValueError("رنگ و سایز برای هر واریانت الزامی است.")
        pair = (color, size)
        if pair in seen_pairs:
            raise ValueError(f"واریانت تکراری برای رنگ «{color}» و سایز «{size}».")
        seen_pairs.add(pair)

        color_hex = str(raw.get("color_hex") or "").strip()
        if color_hex:
            if not color_hex.startswith("#"):
                color_hex = f"#{color_hex}"
            if not re.match(r"^#[0-9A-Fa-f]{6}$", color_hex):
                raise ValueError(
                    f"کد رنگ HEX برای رنگ «{color or '—'}» باید به شکل #RRGGBB باشد."
                )
            color_hex = color_hex.upper()
        elif inst is None:
            color_hex = "#CCCCCC"

        raw_sku = str(raw.get("sku") or "").strip()
        if inst is None and raw_sku:
            candidate = existing_by_sku.get(raw_sku)
            if candidate is not None and candidate.id not in used_ids:
                inst = candidate
        if inst is None:
            candidate = existing_by_pair.get(pair)
            if candidate is not None and candidate.id not in used_ids:
                inst = candidate
        if inst is not None:
            used_ids.add(inst.id)

        if raw_sku:
            sku = raw_sku
        elif inst is not None:
            sku = inst.sku
        else:
            sku = _generate_sku(product, seen_skus)
        if sku in seen_skus:
            raise ValueError(f"SKU تکراری: {sku}")
        seen_skus.add(sku)
        if ProductVariant.objects.filter(sku=sku).exclude(product=product).exists():
            raise ValueError(f"SKU «{sku}» قبلاً برای محصول دیگری ثبت شده است.")

        try:
            if "stock" in raw and raw.get("stock") not in (None, ""):
                stock = int(raw.get("stock"))
            else:
                stock = inst.stock if inst is not None else 0
            if "price_modifier" in raw and raw.get("price_modifier") not in (None, ""):
                price_modifier = int(raw.get("price_modifier"))
            else:
                price_modifier = inst.price_modifier if inst is not None else 0
        except (TypeError, ValueError):
            raise ValueError("موجودی و تغییر قیمت واریانت باید عدد صحیح باشند.")
        if stock < 0:
            raise ValueError("موجودی واریانت نمی‌تواند منفی باشد.")
        if product.base_price + price_modifier < 0:
            raise ValueError("قیمت نهایی واریانت نمی‌تواند منفی باشد.")
        if "is_active" in raw and raw.get("is_active") is not None:
            is_active = _truthy(raw.get("is_active"), True)
        else:
            is_active = inst.is_active if inst is not None else True
        normalized.append(
            {
                "id": raw_id,
                "color": color,
                "color_hex": color_hex,
                "size": size,
                "sku": sku,
                "stock": stock,
                "price_modifier": price_modifier,
                "is_active": is_active,
                "remove_image": _truthy(raw.get("remove_image"), False),
            }
        )
        matches.append(inst)

    # حذف واریانت‌هایی که در فرم ادمین حذف شده‌اند؛ اگر در سفارش استفاده شده‌اند
    # فقط غیرفعال می‌شوند تا سابقه سفارش‌ها از بین نرود.
    for variant in existing:
        if variant.id not in used_ids:
            if (
                variant.orderitem_set.exists()
                or variant.reserved_stock > 0
            ):
                variant.is_active = False
                variant.save(update_fields=["is_active"])
            else:
                variant.delete()

    keyed_images = bool(request and any(k.startswith("variant_image_") for k in request.FILES.keys()))
    legacy_files = []
    if request and not keyed_images:
        legacy_files = list(request.FILES.getlist("images"))
        if not legacy_files and request.FILES.get("image"):
            legacy_files = [request.FILES.get("image")]

    for idx, (item, inst) in enumerate(zip(normalized, matches)):
        fields = {
            "color": item["color"],
            "size": item["size"],
            "sku": item["sku"],
            "stock": item["stock"],
            "price_modifier": item["price_modifier"],
            "is_active": item["is_active"],
        }
        if item["color_hex"]:
            fields["color_hex"] = item["color_hex"]
        if inst is None:
            fields.setdefault("color_hex", "#CCCCCC")
            inst = ProductVariant.objects.create(product=product, **fields)
        else:
            if fields["stock"] < inst.reserved_stock:
                raise ValueError(
                    f"موجودی واریانت «{inst.color} / {inst.size}» نمی‌تواند کمتر از مقدار رزروشده باشد."
                )
            for field, value in fields.items():
                setattr(inst, field, value)
            inst.save()

        uploaded = None
        if request is not None:
            uploaded = request.FILES.get(f"variant_image_{idx}")
            if uploaded is None and legacy_files and idx < len(legacy_files):
                uploaded = legacy_files[idx]

        if uploaded is not None:
            _validate_image_upload(uploaded, "تصویر واریانت")
            inst.images.all().delete()
            ProductImage.objects.create(
                variant=inst,
                image=uploaded,
                is_primary=True,
                alt_text=product.name or "",
                sort_order=0,
            )
        elif item["remove_image"]:
            inst.images.all().delete()


class AdminProductListView(APIView):
    """لیست و ایجاد محصولات برای پنل مدیریت."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_products_list", responses=AdminProductListResponseSerializer)
    def get(self, request):
        qs = (
            Product.objects.all()
            .select_related("category", "brand")
            .prefetch_related("variants__images", "placements")
            .order_by("-created_at")
        )

        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)

        search = (
            request.query_params.get("search")
            or request.query_params.get("q")
            or ""
        ).strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(slug__icontains=search)
                | Q(brand__name__icontains=search)
                | Q(category__name__icontains=search)
            )

        page, page_size = _page_params(request, 20)
        total = qs.count()
        start = (page - 1) * page_size
        end = start + page_size
        page_qs = qs[start:end]

        results = [_serialize_admin_product(request, p) for p in page_qs]

        return Response({
            "success": True,
            "count": total,
            "next": f"?page={page + 1}" if end < total else None,
            "previous": f"?page={page - 1}" if page > 1 else None,
            "results": results,
        })

    @extend_schema(request=AdminProductCreateRequestSerializer, responses={201: AdminProductResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["name", "category", "brand", "base_price"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            variants_data = _parse_variants(d)
            placements_data = _parse_placements(d)
            name = str(d.get("name") or "").strip()
            if not name:
                raise ValueError("نام محصول الزامی است.")
            gender = str(d.get("gender") or "unisex")
            if gender not in dict(Product.GENDER_CHOICES):
                raise ValueError("جنسیت محصول نامعتبر است.")
            product_status = str(d.get("status") or "draft")
            if product_status not in dict(Product.STATUS_CHOICES):
                raise ValueError("وضعیت محصول نامعتبر است.")
            base_price = _int_value(d.get("base_price"), "قیمت پایه", 0)
            if base_price < 0:
                raise ValueError("قیمت پایه نمی‌تواند منفی باشد.")
            if product_status == "published" and not variants_data:
                raise ValueError("برای انتشار محصول حداقل یک واریانت (رنگ و سایز) لازم است.")
            with transaction.atomic():
                category = get_object_or_404(Category, id=d.get("category"))
                brand = get_object_or_404(Brand, id=d.get("brand"))

                product = Product.objects.create(
                    name=name,
                    slug=str(d.get("slug") or "").strip(),
                    description=d.get("description", "") or "",
                    short_description=d.get("short_description", "") or "",
                    category=category,
                    brand=brand,
                    gender=gender,
                    base_price=base_price,
                    status=product_status,
                    is_featured=_truthy(d.get("is_featured", False)),
                    is_bestseller=_truthy(d.get("is_bestseller", False)),
                    is_new=_truthy(d.get("is_new", False)),
                )
                _apply_product_discount(product, d)
                product.save()
                _sync_product_variants(product, request, variants_data or [])
                if product.status == "published" and not product.variants.filter(is_active=True).exists():
                    raise ValueError("برای انتشار محصول حداقل یک واریانت فعال لازم است.")
                if placements_data is None:
                    placements_data = derive_placements_from_legacy(product)
                sync_product_placements(product, placements_data)
                product.refresh_from_db()
                result = _serialize_admin_product(request, product)
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ محصول تکراری است یا اطلاعات یکتا تکراری است."
            return Response(
                {"success": False, "error": message or "اطلاعات محصول نامعتبر است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {"success": True, "result": result},
            status=status.HTTP_201_CREATED,
        )


class AdminProductDetailView(APIView):
    """مشاهده، بروزرسانی و حذف یک محصول."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(
            Product.objects.select_related("category", "brand").prefetch_related(
                "variants__images", "placements"
            ),
            pk=pk,
        )

    @extend_schema(operation_id="admin_products_retrieve", responses={200: AdminProductResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        p = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_product(request, p)})

    @extend_schema(request=AdminProductWriteSerializer, responses={200: AdminProductResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            variants_data = _parse_variants(d)
            placements_data = _parse_placements(d)
            with transaction.atomic():
                p = self.get_object(pk)

                if "category" in d:
                    p.category = get_object_or_404(Category, id=d.get("category"))
                if "brand" in d:
                    p.brand = get_object_or_404(Brand, id=d.get("brand"))

                if "name" in d:
                    name = str(d.get("name") or "").strip()
                    if not name:
                        raise ValueError("نام محصول الزامی است.")
                    p.name = name
                if "slug" in d:
                    p.slug = str(d.get("slug") or "").strip()
                for field in ["description", "short_description"]:
                    if field in d:
                        setattr(p, field, d.get(field) or "")
                if "gender" in d:
                    if d.get("gender") not in dict(Product.GENDER_CHOICES):
                        raise ValueError("جنسیت محصول نامعتبر است.")
                    p.gender = d.get("gender")
                if "status" in d:
                    if d.get("status") not in dict(Product.STATUS_CHOICES):
                        raise ValueError("وضعیت محصول نامعتبر است.")
                    p.status = d.get("status")

                if "base_price" in d:
                    if d.get("base_price") in (None, ""):
                        raise ValueError("قیمت پایه الزامی است.")
                    base_price = _int_value(d.get("base_price"), "قیمت پایه", 0)
                    if base_price < 0:
                        raise ValueError("قیمت پایه نمی‌تواند منفی باشد.")
                    p.base_price = base_price

                for bool_field in ["is_featured", "is_bestseller", "is_new"]:
                    if bool_field in d:
                        setattr(p, bool_field, _truthy(d.get(bool_field)))

                _apply_product_discount(p, d)
                p.save()

                if variants_data is not None:
                    _sync_product_variants(p, request, variants_data)
                if p.status == "published" and not p.variants.filter(is_active=True).exists():
                    raise ValueError("برای انتشار محصول حداقل یک واریانت فعال لازم است.")
                if placements_data is not None:
                    sync_product_placements(p, placements_data)
                else:
                    changed_flags = [
                        flag for flag in ("is_featured", "is_bestseller", "is_new") if flag in d
                    ]
                    if changed_flags:
                        sync_legacy_flags_to_placements(p, changed_flags)
                p = self.get_object(pk)
                result = _serialize_admin_product(request, p)
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ محصول تکراری است یا اطلاعات یکتا تکراری است."
            return Response(
                {"success": False, "error": message or "اطلاعات محصول نامعتبر است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response({"success": True, "result": result})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 400: APIErrorSerializer, 404: APIErrorSerializer})
    def delete(self, request, pk):
        p = self.get_object(pk)
        try:
            if p.variants.filter(orderitem__isnull=False).exists():
                return Response(
                    {"success": False, "error": "این محصول در سفارش‌ها استفاده شده و قابل حذف نیست."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            p.delete()
        except ProtectedError:
            return Response(
                {"success": False, "error": "این محصول در سفارش‌ها استفاده شده و قابل حذف نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

def _serialize_admin_category(request, c):
    product_count = getattr(c, "product_count", None)
    if product_count is None:
        product_count = c.products.count()
    children_count = getattr(c, "children_count", None)
    if children_count is None:
        children_count = c.children.count()
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "description": c.description,
        "image": _media_url(request, c.image),
        "parent": c.parent_id,
        "is_active": c.is_active,
        "sort_order": c.sort_order,
        "product_count": product_count,
        "children_count": children_count,
    }


def _admin_category_queryset():
    return Category.objects.annotate(
        product_count=Count("products", distinct=True),
        children_count=Count("children", distinct=True),
    ).order_by("sort_order", "name")


def _validate_category_parent(category, parent):
    if parent is None:
        return
    if category is not None and parent.id == category.id:
        raise ValueError("دسته‌بندی نمی‌تواند والد خودش باشد.")
    node = parent
    while node is not None:
        if category is not None and node.id == category.id:
            raise ValueError("دسته‌بندی نمی‌تواند زیرمجموعه خودش باشد.")
        node = node.parent


class AdminCategoryListView(APIView):
    """لیست و ایجاد دسته‌بندی‌ها."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_categories_list", responses=AdminCategoryListResponseSerializer)
    def get(self, request):
        qs = _admin_category_queryset()
        search = str(request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(slug__icontains=search))
        is_active = str(request.query_params.get("is_active") or "").strip().lower()
        if is_active in ("true", "1", "yes"):
            qs = qs.filter(is_active=True)
        elif is_active in ("false", "0", "no"):
            qs = qs.filter(is_active=False)
        data = [_serialize_admin_category(request, c) for c in qs]
        return Response({"success": True, "results": data})

    @extend_schema(request=AdminCategoryCreateRequestSerializer, responses={201: AdminCategoryResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["name"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            name = str(d.get("name") or "").strip()
            if not name:
                raise ValueError("نام دسته‌بندی الزامی است.")
            image = request.FILES.get("image")
            if image is not None:
                _validate_image_upload(image, "تصویر دسته‌بندی")
            slug_value = str(d.get("slug") or "").strip()
            if slug_value and Category.objects.filter(slug=slug_value).exists():
                raise ValueError("این نامک (slug) قبلاً برای دسته‌بندی دیگری استفاده شده است.")
            sort_order = _ensure_nonnegative(
                _int_value(d.get("sort_order"), "ترتیب", 0), "ترتیب"
            )
            with transaction.atomic():
                parent = None
                if d.get("parent"):
                    parent = get_object_or_404(Category, id=d.get("parent"))
                c = Category.objects.create(
                    name=name,
                    slug=slug_value,
                    description=d.get("description", ""),
                    image=image or None,
                    parent=parent,
                    is_active=_truthy(d.get("is_active", True), True),
                    sort_order=sort_order,
                )
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ دسته‌بندی تکراری است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)

        c = _admin_category_queryset().get(pk=c.pk)
        return Response(
            {"success": True, "result": _serialize_admin_category(request, c)},
            status=status.HTTP_201_CREATED,
        )


class AdminCategoryDetailView(APIView):
    """مشاهده، بروزرسانی و حذف دسته‌بندی."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(_admin_category_queryset(), pk=pk)

    @extend_schema(operation_id="admin_categories_retrieve", responses={200: AdminCategoryResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        c = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_category(request, c)})

    @extend_schema(request=AdminCategoryWriteSerializer, responses={200: AdminCategoryResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            with transaction.atomic():
                c = self.get_object(pk)
                if "parent" in d:
                    new_parent = (
                        get_object_or_404(Category, id=d.get("parent")) if d.get("parent") else None
                    )
                    _validate_category_parent(c, new_parent)
                    c.parent = new_parent
                if "name" in d:
                    name = str(d.get("name") or "").strip()
                    if not name:
                        raise ValueError("نام دسته‌بندی الزامی است.")
                    c.name = name
                if "slug" in d:
                    slug_value = str(d.get("slug") or "").strip()
                    if slug_value:
                        duplicate = Category.objects.filter(slug=slug_value).exclude(pk=c.pk)
                        if duplicate.exists():
                            raise ValueError(
                                "این نامک (slug) قبلاً برای دسته‌بندی دیگری استفاده شده است."
                            )
                    c.slug = slug_value
                if "description" in d:
                    c.description = d.get("description") or ""
                if _truthy(d.get("remove_image"), False):
                    c.image = None
                if "image" in request.FILES:
                    image = request.FILES["image"]
                    _validate_image_upload(image, "تصویر دسته‌بندی")
                    c.image = image
                if "is_active" in d:
                    c.is_active = _truthy(d.get("is_active"), True)
                if "sort_order" in d:
                    c.sort_order = _ensure_nonnegative(
                        _int_value(d.get("sort_order"), "ترتیب", 0), "ترتیب"
                    )
                c.save()
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ دسته‌بندی تکراری است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        c = _admin_category_queryset().get(pk=c.pk)
        return Response({"success": True, "result": _serialize_admin_category(request, c)})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 400: APIErrorSerializer, 404: APIErrorSerializer})
    def delete(self, request, pk):
        c = self.get_object(pk)
        children_count = c.children.count()
        if children_count:
            return Response(
                {
                    "success": False,
                    "error": (
                        f"این دسته‌بندی دارای {children_count} زیردسته است؛ ابتدا "
                        "زیردسته‌ها را جابه‌جا یا حذف کنید."
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        product_count = c.products.count()
        if product_count:
            return Response(
                {
                    "success": False,
                    "error": (
                        f"این دسته‌بندی دارای {product_count} محصول است و بدون "
                        "تعیین تکلیف محصولات قابل حذف نیست."
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            c.delete()
        except ProtectedError:
            return Response(
                {
                    "success": False,
                    "error": "این دسته‌بندی در جای دیگری استفاده شده و قابل حذف نیست.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminCategoryReorderView(APIView):
    """ذخیره ترتیب نمایش دسته‌بندی‌ها (Drag & Drop / دکمه‌های بالا و پایین)."""

    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    @extend_schema(
        operation_id="admin_categories_reorder",
        request=AdminCategoryReorderRequestSerializer,
        responses={200: AdminCategoryListResponseSerializer, 400: APIErrorSerializer},
    )
    def post(self, request):
        items = request.data.get("items")
        if isinstance(items, str):
            try:
                items = json.loads(items)
            except (TypeError, ValueError):
                items = None
        if not isinstance(items, list) or not items:
            return Response(
                {"success": False, "error": "فهرست دسته‌بندی‌ها برای تغییر ترتیب ارسال نشده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        updates = {}
        for item in items:
            if not isinstance(item, dict):
                return Response(
                    {"success": False, "error": "ساختار ترتیب ارسالی نامعتبر است."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                category_id = int(item.get("id"))
                sort_order = int(item.get("sort_order"))
            except (TypeError, ValueError):
                return Response(
                    {"success": False, "error": "شناسه یا ترتیب دسته‌بندی نامعتبر است."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if sort_order < 0:
                return Response(
                    {"success": False, "error": "ترتیب نمایش نمی‌تواند منفی باشد."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            updates[category_id] = sort_order

        found = set(Category.objects.filter(id__in=updates.keys()).values_list("id", flat=True))
        missing = set(updates.keys()) - found
        if missing:
            return Response(
                {"success": False, "error": "برخی از دسته‌بندی‌های ارسالی یافت نشدند."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            for category_id, sort_order in updates.items():
                Category.objects.filter(pk=category_id).update(sort_order=sort_order)
        data = [_serialize_admin_category(request, c) for c in _admin_category_queryset()]
        return Response({"success": True, "results": data})


# ---------------------------------------------------------------------------
# Brands
# ---------------------------------------------------------------------------

def _serialize_admin_brand(request, b):
    return {
        "id": b.id,
        "name": b.name,
        "slug": b.slug,
        "logo": _media_url(request, b.logo),
        "is_active": b.is_active,
        "sort_order": b.sort_order,
    }


class AdminBrandListView(APIView):
    """لیست و ایجاد برندها."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_brands_list", responses=AdminBrandListResponseSerializer)
    def get(self, request):
        qs = Brand.objects.all().order_by("sort_order", "name")
        data = [_serialize_admin_brand(request, b) for b in qs]
        return Response({"success": True, "results": data})

    @extend_schema(request=AdminBrandCreateRequestSerializer, responses={201: AdminBrandResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["name"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            name = str(d.get("name") or "").strip()
            if not name:
                raise ValueError("نام برند الزامی است.")
            logo = request.FILES.get("logo")
            if logo is not None:
                _validate_image_upload(logo, "لوگوی برند")
            with transaction.atomic():
                b = Brand.objects.create(
                    name=name,
                    slug=str(d.get("slug") or "").strip(),
                    logo=logo or None,
                    is_active=_truthy(d.get("is_active", True), True),
                    sort_order=_ensure_nonnegative(
                        _int_value(d.get("sort_order"), "ترتیب نمایش", 0),
                        "ترتیب نمایش",
                    ),
                )
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ برند تکراری است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"success": True, "result": _serialize_admin_brand(request, b)},
            status=status.HTTP_201_CREATED,
        )


class AdminBrandDetailView(APIView):
    """مشاهده، بروزرسانی و حذف برند."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(Brand, pk=pk)

    @extend_schema(operation_id="admin_brands_retrieve", responses={200: AdminBrandResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        b = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_brand(request, b)})

    @extend_schema(request=AdminBrandWriteSerializer, responses={200: AdminBrandResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            with transaction.atomic():
                b = self.get_object(pk)
                if "name" in d:
                    name = str(d.get("name") or "").strip()
                    if not name:
                        raise ValueError("نام برند الزامی است.")
                    b.name = name
                if "slug" in d:
                    b.slug = str(d.get("slug") or "").strip()
                if "logo" in request.FILES:
                    logo = request.FILES["logo"]
                    _validate_image_upload(logo, "لوگوی برند")
                    b.logo = logo
                if "is_active" in d:
                    b.is_active = _truthy(d.get("is_active"), True)
                if "sort_order" in d:
                    b.sort_order = _ensure_nonnegative(
                        _int_value(d.get("sort_order"), "ترتیب نمایش", b.sort_order),
                        "ترتیب نمایش",
                    )
                b.save()
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اسلاگ برند تکراری است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"success": True, "result": _serialize_admin_brand(request, b)})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 400: APIErrorSerializer, 404: APIErrorSerializer})
    def delete(self, request, pk):
        b = self.get_object(pk)
        if b.products.exists():
            return Response(
                {"success": False, "error": "این برند دارای محصول است و قابل حذف نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        b.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Discounts
# ---------------------------------------------------------------------------

def _serialize_admin_discount(dsc):
    return {
        "id": dsc.id,
        "code": dsc.code,
        "type": dsc.type,
        "value": dsc.value,
        "starts_at": dsc.starts_at.isoformat(),
        "ends_at": dsc.ends_at.isoformat(),
        "min_order_amount": dsc.min_order_amount,
        "max_uses": dsc.max_uses,
        "max_uses_per_user": dsc.max_uses_per_user,
        "used_count": dsc.used_count,
        "is_active": dsc.is_active,
        "applies_to_all": dsc.applies_to_all,
    }


class AdminDiscountListView(APIView):
    """لیست و ایجاد کدهای تخفیف."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_discounts_list", responses=AdminDiscountListResponseSerializer)
    def get(self, request):
        qs = DiscountCode.objects.all().order_by("-created_at")
        data = [_serialize_admin_discount(dsc) for dsc in qs]
        return Response({"success": True, "results": data})

    @extend_schema(request=AdminDiscountCreateRequestSerializer, responses={201: AdminDiscountResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["code", "type", "value", "starts_at", "ends_at"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            code = str(d.get("code") or "").strip()
            if not code:
                raise ValueError("کد تخفیف الزامی است.")
            if DiscountCode.objects.filter(code__iexact=code).exists():
                raise ValueError("این کد تخفیف قبلاً ثبت شده است.")
            dtype = str(d.get("type")).strip()
            if dtype not in ("percentage", "fixed"):
                raise ValueError("نوع تخفیف نامعتبر است.")
            starts_at = _parse_datetime_value(d.get("starts_at"), "شروع")
            ends_at = _parse_datetime_value(d.get("ends_at"), "پایان")
            if starts_at is None or ends_at is None:
                raise ValueError("تاریخ شروع و پایان الزامی است.")
            if ends_at <= starts_at:
                raise ValueError("تاریخ پایان باید بعد از تاریخ شروع باشد.")
            value = _int_value(d.get("value"), "مقدار", 0)
            if value <= 0:
                raise ValueError("مقدار تخفیف باید بزرگ‌تر از صفر باشد.")
            if dtype == "percentage" and value > 100:
                raise ValueError("درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد.")
            max_uses = _int_value(d.get("max_uses"), "حداکثر استفاده", allow_none=True)
            if max_uses is not None and max_uses < 0:
                raise ValueError("حداکثر استفاده نامعتبر است.")
            min_order = _ensure_nonnegative(
                _int_value(d.get("min_order_amount"), "حداقل مبلغ خرید", 0),
                "حداقل مبلغ خرید",
            )
            per_user = _ensure_nonnegative(
                _int_value(d.get("max_uses_per_user"), "حد استفاده هر کاربر", 1),
                "حد استفاده هر کاربر",
            )
            with transaction.atomic():
                disc = DiscountCode.objects.create(
                    code=code,
                    type=dtype,
                    value=value,
                    starts_at=starts_at,
                    ends_at=ends_at,
                    min_order_amount=min_order,
                    max_uses=max_uses,
                    max_uses_per_user=per_user,
                    is_active=_truthy(d.get("is_active", True), True),
                    applies_to_all=_truthy(d.get("applies_to_all", True), True),
                )
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "این کد تخفیف قبلاً ثبت شده است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"success": True, "result": _serialize_admin_discount(disc)},
            status=status.HTTP_201_CREATED,
        )


class AdminDiscountDetailView(APIView):
    """مشاهده، بروزرسانی و حذف کد تخفیف."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(DiscountCode, pk=pk)

    @extend_schema(operation_id="admin_discounts_retrieve", responses={200: AdminDiscountResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        dsc = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_discount(dsc)})

    @extend_schema(request=AdminDiscountWriteSerializer, responses={200: AdminDiscountResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        data = request.data
        try:
            with transaction.atomic():
                dsc = self.get_object(pk)
                if "code" in data:
                    code = str(data.get("code") or "").strip()
                    if not code:
                        raise ValueError("کد تخفیف الزامی است.")
                    if DiscountCode.objects.filter(code__iexact=code).exclude(pk=dsc.pk).exists():
                        raise ValueError("این کد تخفیف قبلاً ثبت شده است.")
                    dsc.code = code
                if "type" in data:
                    dtype = str(data.get("type")).strip()
                    if dtype not in ("percentage", "fixed"):
                        raise ValueError("نوع تخفیف نامعتبر است.")
                    dsc.type = dtype
                if "value" in data:
                    value = _int_value(data.get("value"), "مقدار", 0)
                    if value <= 0:
                        raise ValueError("مقدار تخفیف باید بزرگ‌تر از صفر باشد.")
                    dsc.value = value
                if "type" in data and dsc.type not in ("percentage", "fixed"):
                    raise ValueError("نوع تخفیف نامعتبر است.")
                if "starts_at" in data:
                    starts = _parse_datetime_value(data.get("starts_at"), "شروع")
                    if starts is None:
                        raise ValueError("تاریخ شروع الزامی است.")
                    dsc.starts_at = starts
                if "ends_at" in data:
                    ends = _parse_datetime_value(data.get("ends_at"), "پایان")
                    if ends is None:
                        raise ValueError("تاریخ پایان الزامی است.")
                    dsc.ends_at = ends
                if dsc.ends_at and dsc.starts_at and dsc.ends_at <= dsc.starts_at:
                    raise ValueError("تاریخ پایان باید بعد از تاریخ شروع باشد.")
                if dsc.type == "percentage" and dsc.value > 100:
                    raise ValueError("درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد.")
                if "min_order_amount" in data:
                    dsc.min_order_amount = _ensure_nonnegative(
                        _int_value(data.get("min_order_amount"), "حداقل مبلغ خرید", 0),
                        "حداقل مبلغ خرید",
                    )
                if "max_uses" in data:
                    max_uses = _int_value(data.get("max_uses"), "حداکثر استفاده", allow_none=True)
                    _ensure_nonnegative(max_uses, "حداکثر استفاده")
                    dsc.max_uses = max_uses
                if "max_uses_per_user" in data:
                    dsc.max_uses_per_user = _ensure_nonnegative(
                        _int_value(data.get("max_uses_per_user"), "حد استفاده هر کاربر", 1),
                        "حد استفاده هر کاربر",
                    )
                if "is_active" in data:
                    dsc.is_active = _truthy(data.get("is_active"), True)
                if "applies_to_all" in data:
                    dsc.applies_to_all = _truthy(data.get("applies_to_all"), True)
                dsc.save()
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "این کد تخفیف قبلاً ثبت شده است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"success": True, "result": _serialize_admin_discount(dsc)})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 404: APIErrorSerializer})
    def delete(self, request, pk):
        dsc = self.get_object(pk)
        dsc.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Banners
# ---------------------------------------------------------------------------

def _serialize_admin_banner(request, b):
    return {
        "id": b.id,
        "title": b.title,
        "display_title": b.display_title,
        "description": b.description,
        "button_text": b.button_text,
        "image_desktop": _media_url(request, b.image_desktop),
        "image_mobile": _media_url(request, b.image_mobile),
        "link_url": b.link_url,
        "destination_type": b.destination_type,
        "destination_page": b.destination_page,
        "destination_category": b.destination_category_id,
        "destination_product": b.destination_product_id,
        "destination_brand": b.destination_brand_id,
        "placement": b.canonical_placement,
        "is_active": b.is_active,
        "is_visible": b.is_visible(),
        "start_date": b.start_date.isoformat(),
        "end_date": b.end_date.isoformat(),
        "sort_order": b.sort_order,
        "priority": b.sort_order,
        "slide_interval_ms": b.slide_interval_ms,
    }


def _banner_pick_object(data, key, banner, attr, model, label):
    if key in data:
        raw = data.get(key)
        if raw in (None, ""):
            return None
        try:
            pk = int(raw)
        except (TypeError, ValueError):
            raise ValueError(f"{label} انتخاب‌شده نامعتبر است.")
        obj = model.objects.filter(pk=pk).first()
        if obj is None:
            raise ValueError(f"{label} انتخاب‌شده معتبر نیست.")
        return obj
    if banner is not None:
        return getattr(banner, attr)
    return None


def _banner_destination_fields(data, banner=None):
    """اعتبارسنجی مقصد انتخابی بنر و تبدیل آن به مسیر معتبر.

    اگر هیچ کلید مرتبط با مقصد در درخواست نباشد، None برمی‌گردد تا در PATCH
    مقادیر قبلی دست‌نخورده بمانند. لینک‌های قدیمی (link_url/button_link) به
    عنوان مقصد custom پشتیبانی می‌شوند.
    """
    keys = {
        "destination_type",
        "destination_page",
        "destination_category",
        "destination_product",
        "destination_brand",
        "link_url",
        "button_link",
    }
    if not any(key in data for key in keys):
        return None

    if "destination_type" in data:
        dtype = str(data.get("destination_type") or "").strip() or DESTINATION_TYPE_CUSTOM
    elif any(
        key in data
        for key in (
            "destination_page",
            "destination_category",
            "destination_product",
            "destination_brand",
        )
    ):
        if data.get("destination_category") not in (None, ""):
            dtype = "category"
        elif data.get("destination_product") not in (None, ""):
            dtype = "product"
        elif data.get("destination_brand") not in (None, ""):
            dtype = "brand"
        else:
            dtype = "page"
    else:
        dtype = DESTINATION_TYPE_CUSTOM
    if dtype not in DESTINATION_TYPES:
        raise ValueError("نوع مقصد بنر نامعتبر است.")

    result = {
        "destination_type": dtype,
        "destination_page": "",
        "destination_category": None,
        "destination_product": None,
        "destination_brand": None,
        "link_url": "",
    }

    if dtype == DESTINATION_TYPE_CUSTOM:
        if "link_url" in data:
            raw_link = data.get("link_url")
        elif "button_link" in data:
            raw_link = data.get("button_link")
        elif banner is not None and banner.destination_type == DESTINATION_TYPE_CUSTOM:
            raw_link = banner.link_url
        elif banner is not None:
            raw_link = ""
        else:
            raw_link = ""
        result["link_url"] = _validate_link_url(raw_link or "")
        return result

    if dtype == "home":
        result["link_url"] = "/"
    elif dtype == "shop":
        result["link_url"] = "/shop"
    elif dtype == "categories":
        result["link_url"] = "/categories"
    elif dtype == "category":
        category = _banner_pick_object(
            data, "destination_category", banner, "destination_category", Category, "دسته‌بندی"
        )
        if category is None:
            raise ValueError("برای مقصد دسته‌بندی، یک دسته‌بندی انتخاب کنید.")
        result["destination_category"] = category
        slug = str(category.slug or "").strip()
        result["link_url"] = (
            f"/categories/{quote(slug, safe='')}" if slug else f"/shop?category_id={category.pk}"
        )
    elif dtype == "product":
        product = _banner_pick_object(
            data, "destination_product", banner, "destination_product", Product, "محصول"
        )
        if product is None or not str(product.slug or "").strip():
            raise ValueError("برای مقصد محصول، یک محصول انتخاب کنید.")
        result["destination_product"] = product
        result["link_url"] = f"/products/{quote(str(product.slug).strip(), safe='')}"
    elif dtype == "brand":
        brand = _banner_pick_object(
            data, "destination_brand", banner, "destination_brand", Brand, "برند"
        )
        if brand is None or not str(brand.slug or "").strip():
            raise ValueError("برای مقصد برند، یک برند انتخاب کنید.")
        result["destination_brand"] = brand
        result["link_url"] = f"/shop?brand={quote(str(brand.slug).strip(), safe='')}"
    elif dtype == "page":
        if "destination_page" in data:
            page_key = str(data.get("destination_page") or "").strip()
        elif banner is not None:
            page_key = str(banner.destination_page or "").strip()
        else:
            page_key = ""
        if page_key not in STATIC_DESTINATION_PATHS:
            raise ValueError("صفحه داخلی مقصد نامعتبر است.")
        result["destination_page"] = page_key
        result["link_url"] = STATIC_DESTINATION_PATHS[page_key]
    return result


def _banner_interval_ms(data, current=DEFAULT_SLIDE_INTERVAL_MS):
    """خواندن فاصله چرخش اسلاید؛ خروجی (مقدار، آیا در درخواست ارسال شده)."""
    if "slide_interval_ms" not in data:
        return current, False
    raw = data.get("slide_interval_ms")
    if raw in (None, ""):
        value = DEFAULT_SLIDE_INTERVAL_MS
    else:
        value = _int_value(raw, "فاصله چرخش اسلایدها", current)
    if value < MIN_SLIDE_INTERVAL_MS or value > MAX_SLIDE_INTERVAL_MS:
        raise ValueError(
            f"فاصله چرخش اسلایدها باید بین {MIN_SLIDE_INTERVAL_MS} تا {MAX_SLIDE_INTERVAL_MS} میلی‌ثانیه باشد."
        )
    return value, True


def _sync_placement_slide_interval(banner, interval):
    """یکسان‌سازی فاصله چرخش برای همه اسلایدهای یک جایگاه."""
    placement = banner.canonical_placement
    aliases = {placement, banner.placement}
    if placement == "HERO":
        aliases.update({"home_hero", "hero"})
    elif placement == "PROMO_LEFT":
        aliases.update({"home_side", "promo_left"})
    elif placement == "PROMO_RIGHT":
        aliases.add("promo_right")
    elif placement == "EDITORIAL":
        aliases.add("editorial")
    Banner.objects.filter(placement__in=aliases).exclude(pk=banner.pk).update(
        slide_interval_ms=interval
    )


def _normalize_banner_placement(value):
    try:
        return normalize_placement(value)
    except ValueError as exc:
        raise ValueError(str(exc))


def _banner_optional_text(data, key, label, max_length):
    if key not in data:
        return None
    value = str(data.get(key) or "").strip()
    if len(value) > max_length:
        raise ValueError(f"«{label}» نباید بیشتر از {max_length} کاراکتر باشد.")
    return value


def _banner_sort_order(data, current=0):
    if "sort_order" in data:
        raw = data.get("sort_order")
    elif "priority" in data:
        raw = data.get("priority")
    else:
        return current
    return _ensure_nonnegative(
        _int_value(raw, "اولویت نمایش", 0), "اولویت نمایش"
    )


class AdminBannerListView(APIView):
    """لیست و ایجاد بنرها."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_banners_list", responses=AdminBannerListResponseSerializer)
    def get(self, request):
        qs = Banner.objects.all().order_by("sort_order", "-start_date")
        data = [_serialize_admin_banner(request, b) for b in qs]
        return Response({"success": True, "results": data})

    @extend_schema(request=AdminBannerCreateRequestSerializer, responses={201: AdminBannerResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["title", "start_date", "end_date"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)
        desktop = request.FILES.get("image_desktop")
        if not desktop and not d.get("image_desktop"):
            return Response(
                {"success": False, "error": "تصویر دسکتاپ بنر الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            title = str(d.get("title") or "").strip()
            if not title:
                raise ValueError("عنوان داخلی بنر الزامی است.")
            if len(title) > 200:
                raise ValueError("«عنوان داخلی بنر» نباید بیشتر از ۲۰۰ کاراکتر باشد.")
            display_title = _banner_optional_text(d, "display_title", "عنوان نمایشی", 200) or ""
            description = _banner_optional_text(d, "description", "توضیح نمایشی", 2000) or ""
            button_text = _banner_optional_text(d, "button_text", "متن دکمه", 60) or ""
            starts = _parse_datetime_value(d.get("start_date"), "شروع")
            ends = _parse_datetime_value(d.get("end_date"), "پایان")
            if starts is None or ends is None:
                raise ValueError("تاریخ شروع و پایان بنر الزامی است.")
            if ends <= starts:
                raise ValueError("تاریخ پایان باید بعد از تاریخ شروع باشد.")
            placement = _normalize_banner_placement(d.get("placement") or "HERO")
            if desktop is not None:
                _validate_image_upload(desktop, "تصویر دسکتاپ بنر")
            mobile_img = request.FILES.get("image_mobile")
            if mobile_img is not None:
                _validate_image_upload(mobile_img, "تصویر موبایل بنر")
            destination = _banner_destination_fields(d, None) or {
                "destination_type": DESTINATION_TYPE_CUSTOM,
                "destination_page": "",
                "destination_category": None,
                "destination_product": None,
                "destination_brand": None,
                "link_url": "",
            }
            link_url = destination["link_url"]
            sort_order = _banner_sort_order(d, 0)
            interval_ms, interval_provided = _banner_interval_ms(d, DEFAULT_SLIDE_INTERVAL_MS)
            with transaction.atomic():
                banner = Banner.objects.create(
                    title=title,
                    display_title=display_title,
                    description=description,
                    button_text=button_text,
                    image_desktop=desktop or d.get("image_desktop"),
                    image_mobile=mobile_img or d.get("image_mobile") or None,
                    link_url=link_url,
                    destination_type=destination["destination_type"],
                    destination_page=destination["destination_page"],
                    destination_category=destination["destination_category"],
                    destination_product=destination["destination_product"],
                    destination_brand=destination["destination_brand"],
                    placement=placement,
                    start_date=starts,
                    end_date=ends,
                    is_active=_truthy(d.get("is_active", True), True),
                    sort_order=sort_order,
                    slide_interval_ms=interval_ms,
                )
                if interval_provided:
                    _sync_placement_slide_interval(banner, interval_ms)
        except (ValueError, IntegrityError) as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"success": True, "result": _serialize_admin_banner(request, banner)},
            status=status.HTTP_201_CREATED,
        )


class AdminBannerDetailView(APIView):
    """مشاهده، بروزرسانی و حذف بنر."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(Banner, pk=pk)

    @extend_schema(operation_id="admin_banners_retrieve", responses={200: AdminBannerResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        b = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_banner(request, b)})

    @extend_schema(request=AdminBannerWriteSerializer, responses={200: AdminBannerResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            with transaction.atomic():
                b = self.get_object(pk)
                if "title" in d:
                    title = str(d.get("title") or "").strip()
                    if not title:
                        raise ValueError("عنوان داخلی بنر الزامی است.")
                    if len(title) > 200:
                        raise ValueError("«عنوان داخلی بنر» نباید بیشتر از ۲۰۰ کاراکتر باشد.")
                    b.title = title
                for field, label, max_length in (
                    ("display_title", "عنوان نمایشی", 200),
                    ("description", "توضیح نمایشی", 2000),
                    ("button_text", "متن دکمه", 60),
                ):
                    value = _banner_optional_text(d, field, label, max_length)
                    if value is not None:
                        setattr(b, field, value)
                destination = _banner_destination_fields(d, b)
                if destination is not None:
                    for field, value in destination.items():
                        setattr(b, field, value)
                if "placement" in d:
                    b.placement = _normalize_banner_placement(d.get("placement"))
                if b.placement not in {
                    "HERO", "PROMO_LEFT", "PROMO_RIGHT", "EDITORIAL",
                    "home_hero", "home_side",
                }:
                    # مقادیر قدیمی/حروف کوچک هم از طریق نرمال‌سازی پشتیبانی می‌شوند.
                    b.placement = _normalize_banner_placement(b.placement)
                if "image_desktop" in request.FILES:
                    desktop_img = request.FILES["image_desktop"]
                    _validate_image_upload(desktop_img, "تصویر دسکتاپ بنر")
                    b.image_desktop = desktop_img
                if "image_mobile" in request.FILES:
                    mobile_img = request.FILES["image_mobile"]
                    _validate_image_upload(mobile_img, "تصویر موبایل بنر")
                    b.image_mobile = mobile_img
                if "start_date" in d:
                    b.start_date = _parse_datetime_value(d.get("start_date"), "شروع")
                if "end_date" in d:
                    b.end_date = _parse_datetime_value(d.get("end_date"), "پایان")
                if b.start_date is None or b.end_date is None:
                    raise ValueError("تاریخ شروع و پایان بنر الزامی است.")
                if b.end_date <= b.start_date:
                    raise ValueError("تاریخ پایان باید بعد از تاریخ شروع باشد.")
                if "is_active" in d:
                    b.is_active = _truthy(d.get("is_active"), True)
                if "sort_order" in d or "priority" in d:
                    b.sort_order = _banner_sort_order(d, b.sort_order)
                interval_ms, interval_provided = _banner_interval_ms(
                    d, b.slide_interval_ms
                )
                if interval_provided:
                    b.slide_interval_ms = interval_ms
                b.save()
                if interval_provided:
                    _sync_placement_slide_interval(b, interval_ms)
        except (ValueError, IntegrityError) as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"success": True, "result": _serialize_admin_banner(request, b)})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 404: APIErrorSerializer})
    def delete(self, request, pk):
        b = self.get_object(pk)
        b.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Basketball category banner (بنر بخش دسته‌بندی تخصصی بسکتبال)
# ---------------------------------------------------------------------------

def _delete_stored_file(storage, name):
    if not storage or not name:
        return
    try:
        storage.delete(name)
    except Exception:
        pass


def _basketball_text_value(data, key, label, max_length):
    if key not in data:
        return None
    value = str(data.get(key) or "").strip()
    if len(value) > max_length:
        raise ValueError(f"«{label}» نباید بیشتر از {max_length} کاراکتر باشد.")
    return value


def _basketball_int_value(data, key, label, current, minimum, maximum):
    if key not in data:
        return current
    value = _int_value(data.get(key), label, current)
    if value < minimum or value > maximum:
        raise ValueError(f"«{label}» باید بین {minimum} تا {maximum} باشد.")
    return value


def _basketball_choice_value(data, key, label, choices):
    if key not in data:
        return None
    value = str(data.get(key) or "").strip()
    if value not in dict(choices):
        raise ValueError(f"«{label}» نامعتبر است.")
    return value


class AdminBasketballBannerView(APIView):
    """مدیریت بنر بخش «دسته‌بندی تخصصی بسکتبال» در صفحه اصلی.

    همیشه روی یک رکورد تک‌نسخه‌ای کار می‌کند و امکان ویرایش متن‌ها، لینک‌ها،
    نمایش/مخفی‌سازی هر بخش، آپلود/حذف لوگو، رنگ‌ها و ابعاد را فراهم می‌کند.
    """

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(
        operation_id="admin_basketball_banner_retrieve",
        responses={200: AdminBasketballBannerResponseSerializer},
    )
    def get(self, request):
        banner = BasketballBanner.load()
        return Response({"success": True, "result": banner.serialized()})

    @extend_schema(
        operation_id="admin_basketball_banner_update",
        request=AdminBasketballBannerUpdateRequestSerializer,
        responses={200: AdminBasketballBannerResponseSerializer, 400: APIErrorSerializer},
    )
    def patch(self, request):
        d = request.data
        try:
            with transaction.atomic():
                b = BasketballBanner.get_solo()

                for field, label, limit in (
                    ("eyebrow", "عنوان کوچک بالای بنر", 120),
                    ("title", "عنوان اصلی", 200),
                    ("description", "متن توضیحات", 2000),
                    ("cta_text", "متن دکمه اصلی", 60),
                    ("secondary_cta_text", "متن دکمه دوم", 60),
                ):
                    value = _basketball_text_value(d, field, label, limit)
                    if value is not None:
                        setattr(b, field, value)

                for field, label in (
                    ("cta_link", "لینک دکمه اصلی"),
                    ("secondary_cta_link", "لینک دکمه دوم"),
                ):
                    if field in d:
                        setattr(b, field, _validate_link_url(d.get(field) or ""))

                if "tags" in d:
                    b.tags = normalize_basketball_tags(d.get("tags"))

                for field in (
                    "show_eyebrow",
                    "show_title",
                    "show_description",
                    "show_tags",
                    "show_cta",
                    "show_secondary_cta",
                    "show_product_count",
                ):
                    if field in d:
                        setattr(b, field, _truthy(d.get(field), getattr(b, field)))

                if "is_active" in d:
                    b.is_active = _truthy(d.get("is_active"), b.is_active)

                b.logo_height = _basketball_int_value(
                    d,
                    "logo_height",
                    "ارتفاع لوگو",
                    b.logo_height,
                    BASKETBALL_MIN_LOGO_HEIGHT,
                    BASKETBALL_MAX_LOGO_HEIGHT,
                )
                b.min_height = _basketball_int_value(
                    d,
                    "min_height",
                    "حداقل ارتفاع بنر",
                    b.min_height,
                    BASKETBALL_MIN_MIN_HEIGHT,
                    BASKETBALL_MAX_MIN_HEIGHT,
                )
                b.border_radius = _basketball_int_value(
                    d,
                    "border_radius",
                    "گردی گوشه‌ها",
                    b.border_radius,
                    BASKETBALL_MIN_RADIUS,
                    BASKETBALL_MAX_RADIUS,
                )

                for field, label, choices in (
                    ("logo_position", "موقعیت لوگو", BASKETBALL_LOGO_POSITION_CHOICES),
                    ("content_align", "چینش متن", BASKETBALL_ALIGN_CHOICES),
                    ("media_position", "موقعیت تصویر", BASKETBALL_MEDIA_POSITION_CHOICES),
                ):
                    value = _basketball_choice_value(d, field, label, choices)
                    if value is not None:
                        setattr(b, field, value)

                if "background_color" in d:
                    b.background_color = normalize_hex_color(
                        d.get("background_color"), "رنگ پس‌زمینه", allow_blank=True
                    )
                if "title_color" in d:
                    b.title_color = (
                        normalize_hex_color(
                            d.get("title_color"), "رنگ عنوان", allow_blank=True
                        )
                        or DEFAULT_BASKETBALL_TITLE_COLOR
                    )
                if "text_color" in d:
                    b.text_color = (
                        normalize_hex_color(
                            d.get("text_color"), "رنگ توضیحات", allow_blank=True
                        )
                        or DEFAULT_BASKETBALL_TEXT_COLOR
                    )

                stale_files = []
                image_file = request.FILES.get("image")
                if image_file is not None:
                    validate_basketball_image(image_file)
                    if b.image:
                        stale_files.append((b.image.storage, b.image.name))
                    b.image = image_file
                elif _truthy(d.get("remove_image"), False) and b.image:
                    stale_files.append((b.image.storage, b.image.name))
                    b.image = None

                logo_file = request.FILES.get("logo")
                if logo_file is not None:
                    validate_basketball_logo(logo_file)
                    if b.logo:
                        stale_files.append((b.logo.storage, b.logo.name))
                    b.logo = logo_file
                elif _truthy(d.get("remove_logo"), False) and b.logo:
                    stale_files.append((b.logo.storage, b.logo.name))
                    b.logo = None

                b.save()
                for storage, name in stale_files:
                    _delete_stored_file(storage, name)
        except (ValueError, IntegrityError) as exc:
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"success": True, "result": b.serialized()})


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

def _serialize_admin_user(u):
    return {
        "id": u.id,
        "mobile": u.mobile,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "email": u.email,
        "is_staff": u.is_staff,
        "is_superuser": u.is_superuser,
        "is_active": u.is_active,
        "date_joined": u.date_joined.isoformat(),
    }


class AdminUserListView(APIView):
    """لیست و ایجاد کاربران."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(operation_id="admin_users_list", responses=AdminUserListResponseSerializer)
    def get(self, request):
        qs = User.objects.all().order_by("-date_joined")
        data = [_serialize_admin_user(u) for u in qs]
        return Response({"success": True, "results": data})

    @extend_schema(request=AdminUserCreateRequestSerializer, responses={201: AdminUserResponseSerializer, 400: APIErrorSerializer, 403: APIErrorSerializer})
    def post(self, request):
        d = request.data
        err = _require_fields(d, ["mobile", "password"])
        if err:
            return Response({"success": False, "error": err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            mobile = _normalize_mobile(d.get("mobile"))
            if not MOBILE_RE.match(mobile):
                raise ValueError("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.")
            password = str(d.get("password") or "")
            _validate_password_value(password)
            email = _validate_email_value(d.get("email", ""))
            wants_staff = _truthy(d.get("is_staff", False), False)
            if wants_staff and not request.user.is_superuser:
                return Response(
                    {"success": False, "error": "فقط مدیر ارشد می‌تواند کاربر کارمند ایجاد کند."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if User.objects.filter(mobile=mobile).exists():
                raise ValueError("کاربری با این شماره موبایل قبلاً ثبت شده است.")
            with transaction.atomic():
                user = User.objects.create_user(
                    mobile=mobile,
                    password=password,
                    email=email,
                    first_name=str(d.get("first_name", "") or "").strip(),
                    last_name=str(d.get("last_name", "") or "").strip(),
                    is_staff=wants_staff,
                    is_active=_truthy(d.get("is_active", True), True),
                )
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "کاربری با این مشخصات قبلاً ثبت شده است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"success": True, "result": _serialize_admin_user(user)},
            status=status.HTTP_201_CREATED,
        )


class AdminUserDetailView(APIView):
    """مشاهده، بروزرسانی و حذف کاربر."""

    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, pk):
        return get_object_or_404(User, pk=pk)

    @extend_schema(operation_id="admin_users_retrieve", responses={200: AdminUserResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        u = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_user(u)})

    @extend_schema(request=AdminUserUpdateRequestSerializer, responses={200: AdminUserResponseSerializer, 400: APIErrorSerializer, 403: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            with transaction.atomic():
                u = self.get_object(pk)
                is_super = bool(request.user.is_superuser)
                if u.is_superuser and not is_super:
                    return Response(
                        {"success": False, "error": "تغییر حساب مدیر ارشد فقط توسط مدیر ارشد مجاز است."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
                if not is_super and u.pk != request.user.pk and u.is_staff:
                    return Response(
                        {"success": False, "error": "تغییر حساب سایر کارکنان فقط توسط مدیر ارشد مجاز است."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
                if "is_staff" in d:
                    new_staff = _truthy(d.get("is_staff"), False)
                    if not is_super:
                        if new_staff != u.is_staff:
                            return Response(
                                {"success": False, "error": "فقط مدیر ارشد می‌تواند سطح دسترسی را تغییر دهد."},
                                status=status.HTTP_403_FORBIDDEN,
                            )
                    else:
                        if u.pk == request.user.pk and u.is_superuser and not new_staff:
                            raise ValueError("نمی‌توانید دسترسی مدیر ارشد خود را حذف کنید.")
                        u.is_staff = new_staff
                if "mobile" in d:
                    mobile = _normalize_mobile(d.get("mobile"))
                    if not MOBILE_RE.match(mobile):
                        raise ValueError("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.")
                    if User.objects.filter(mobile=mobile).exclude(pk=u.pk).exists():
                        raise ValueError("کاربری با این شماره موبایل قبلاً ثبت شده است.")
                    u.mobile = mobile
                for field in ["first_name", "last_name"]:
                    if field in d:
                        setattr(u, field, str(d.get(field) or "").strip())
                if "email" in d:
                    u.email = _validate_email_value(d.get("email"))
                if "password" in d and d.get("password"):
                    if u.pk != request.user.pk and not is_super:
                        return Response(
                            {
                                "success": False,
                                "error": "تغییر رمز عبور سایر کاربران فقط توسط مدیر ارشد مجاز است.",
                            },
                            status=status.HTTP_403_FORBIDDEN,
                        )
                    password = str(d.get("password"))
                    _validate_password_value(password)
                    u.set_password(password)
                if "is_active" in d:
                    new_active = _truthy(d.get("is_active"), True)
                    if u.pk == request.user.pk and not new_active:
                        raise ValueError("نمی‌توانید حساب خودتان را غیرفعال کنید.")
                    u.is_active = new_active
                u.save()
        except (ValueError, IntegrityError) as exc:
            message = str(exc)
            if isinstance(exc, IntegrityError):
                message = "اطلاعات کاربر تکراری یا نامعتبر است."
            return Response({"success": False, "error": message}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"success": True, "result": _serialize_admin_user(u)})

    @extend_schema(responses={204: OpenApiResponse(description="No Content"), 400: APIErrorSerializer, 403: APIErrorSerializer, 404: APIErrorSerializer})
    def delete(self, request, pk):
        u = self.get_object(pk)
        if u.pk == request.user.pk:
            return Response(
                {"success": False, "error": "نمی‌توانید حساب کاربری خودتان را حذف کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not request.user.is_superuser and (u.is_superuser or u.is_staff):
            return Response(
                {"success": False, "error": "حذف حساب مدیران و کارکنان فقط توسط مدیر ارشد مجاز است."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if u.is_superuser and not User.objects.filter(
            is_superuser=True, is_active=True
        ).exclude(pk=u.pk).exists():
            return Response(
                {"success": False, "error": "حداقل یک مدیر ارشد فعال باید باقی بماند."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        u.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Orders (read-only list + status update)
# ---------------------------------------------------------------------------

ORDER_STATUSES = {choice[0] for choice in Order.STATUS_CHOICES}
PAYMENT_STATUSES = {choice[0] for choice in Order.PAYMENT_STATUS_CHOICES}
SHIPMENT_CARRIERS = {choice[0] for choice in Shipment.CARRIER_CHOICES}


def _serialize_admin_order(o):
    data = serialize_order_core(o, include_internal=True)
    # حفظ کلیدهای قدیمی برای سازگاری با مصرف‌کننده‌های قبلی API
    data["items"] = [
        {**item, "product_name": item["product_name_snapshot"]}
        for item in data["items"]
    ]
    data["user"] = o.user_id
    return data


def _parse_filter_datetime(value, label, *, end_of_day=False):
    if value in (None, ""):
        return None
    text = str(value).strip()
    dt = parse_datetime(text)
    if dt is None:
        d = parse_date(text)
        if d is None:
            raise ValueError(f"فرمت تاریخ «{label}» نامعتبر است.")
        dt = datetime.combine(d, time.max if end_of_day else time.min)
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt)
    return dt


# datetime برای ترکیب تاریخ فیلترها
from datetime import datetime


class AdminOrderListView(APIView):
    """لیست سفارش‌ها برای پنل مدیریت با جست‌وجو و فیلتر."""

    permission_classes = [IsAdminUser]

    @extend_schema(operation_id="admin_orders_list", responses={200: AdminOrderListResponseSerializer, 400: APIErrorSerializer})
    def get(self, request):
        qs = (
            Order.objects.select_related("user", "discount", "shipment")
            .prefetch_related("items", "status_history", "status_history__changed_by")
            .order_by("-created_at")
        )

        status_filter = (request.query_params.get("status") or "").strip()
        payment_status = (request.query_params.get("payment_status") or "").strip()
        customer = (request.query_params.get("customer") or "").strip()
        search = (
            request.query_params.get("q")
            or request.query_params.get("search")
            or ""
        ).strip()
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        page, page_size = _page_params(request, 20)

        try:
            if status_filter:
                qs = qs.filter(status=status_filter)
            if payment_status:
                qs = qs.filter(payment_status=payment_status)
            if customer:
                if not customer.isdigit():
                    raise ValueError("شناسه مشتری نامعتبر است.")
                qs = qs.filter(user_id=int(customer))
            if search:
                qs = qs.filter(
                    Q(order_number__icontains=search)
                    | Q(guest_name__icontains=search)
                    | Q(guest_mobile__icontains=search)
                    | Q(guest_city__icontains=search)
                    | Q(user__mobile__icontains=search)
                    | Q(user__first_name__icontains=search)
                    | Q(user__last_name__icontains=search)
                    | Q(user__email__icontains=search)
                )
            if date_from:
                qs = qs.filter(created_at__gte=_parse_filter_datetime(date_from, "از تاریخ"))
            if date_to:
                qs = qs.filter(created_at__lte=_parse_filter_datetime(date_to, "تا تاریخ", end_of_day=True))
        except ValueError as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        total = qs.count()
        start = (page - 1) * page_size
        end = start + page_size
        page_qs = qs[start:end]

        results = [_serialize_admin_order(o) for o in page_qs]

        return Response({
            "success": True,
            "count": total,
            "page": page,
            "page_size": page_size,
            "next": f"?page={page + 1}" if end < total else None,
            "previous": f"?page={page - 1}" if page > 1 else None,
            "results": results,
        })


class AdminOrderDetailView(APIView):
    """مشاهده جزئیات و مدیریت کامل وضعیت، ارسال و رهگیری سفارش."""

    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get_object(self, pk):
        return get_object_or_404(
            Order.objects.select_related("user", "discount", "shipment").prefetch_related(
                "items", "status_history", "status_history__changed_by"
            ),
            pk=pk,
        )

    @extend_schema(operation_id="admin_orders_retrieve", responses={200: AdminOrderResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        o = self.get_object(pk)
        return Response({"success": True, "result": _serialize_admin_order(o)})

    @extend_schema(request=AdminOrderUpdateRequestSerializer, responses={200: AdminOrderResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        d = request.data
        try:
            with transaction.atomic():
                o = get_object_or_404(Order.objects.select_for_update(), pk=pk)
                old_status = o.status

                if "payment_status" in d and d.get("payment_status") != o.payment_status:
                    # تغییر وضعیت پرداخت فقط از طریق کال‌بک تاییدشده درگاه مجاز است.
                    raise ValueError(
                        "تغییر دستی وضعیت پرداخت مجاز نیست؛ پرداخت فقط از طریق درگاه تایید می‌شود."
                    )

                new_status = None
                if "status" in d:
                    new_status = d.get("status")
                    if new_status not in ORDER_STATUSES:
                        raise ValueError("وضعیت سفارش نامعتبر است.")
                status_note = str(d.get("status_note") or d.get("note") or "").strip()[:255]

                # --- اطلاعات ارسال و رهگیری ---
                shipment = Shipment.objects.filter(order=o).first()
                shipment_keys = ("carrier", "tracking_code", "shipped_at", "shipment_notes")
                if any(k in d for k in shipment_keys):
                    if shipment is None:
                        shipment = Shipment(order=o)
                    changes = []
                    if "carrier" in d:
                        carrier = str(d.get("carrier") or "").strip()
                        if carrier not in SHIPMENT_CARRIERS:
                            raise ValueError("شرکت حمل‌ونقل نامعتبر است.")
                        if shipment.carrier != carrier:
                            changes.append("شرکت حمل‌ونقل")
                        shipment.carrier = carrier
                    if "tracking_code" in d:
                        code = str(d.get("tracking_code") or "").strip()[:100]
                        if shipment.tracking_code != code:
                            changes.append("کد رهگیری")
                        shipment.tracking_code = code
                    if "shipped_at" in d:
                        raw = d.get("shipped_at")
                        shipped_at = (
                            None
                            if raw in (None, "")
                            else _parse_datetime_value(raw, "تاریخ ارسال")
                        )
                        if shipment.shipped_at != shipped_at:
                            changes.append("تاریخ ارسال")
                        shipment.shipped_at = shipped_at
                    if "shipment_notes" in d:
                        notes = str(d.get("shipment_notes") or "").strip()[:2000]
                        if shipment.notes != notes:
                            changes.append("توضیحات ارسال")
                        shipment.notes = notes
                    shipment.save()
                    if changes:
                        record_order_status(
                            o,
                            o.status,
                            o.status,
                            note="به‌روزرسانی اطلاعات ارسال: " + "، ".join(changes),
                            changed_by=request.user,
                        )

                # --- وضعیت سفارش ---
                if new_status is not None:
                    if new_status == "cancelled":
                        if o.status != "cancelled":
                            reason = (
                                str(d.get("cancellation_reason", "") or "").strip()[:500]
                                or "لغو توسط مدیر"
                            )
                            o = cancel_order(
                                o, reason=reason, changed_by=request.user
                            )
                        elif "cancellation_reason" in d:
                            o.cancellation_reason = str(
                                d.get("cancellation_reason", "") or ""
                            ).strip()[:500]
                    elif o.status == "cancelled":
                        raise ValueError("سفارش لغوشده قابل بازگردانی به وضعیت قبل نیست.")
                    else:
                        if new_status != "awaiting_payment" and o.payment_status != "successful":
                            raise ValueError("سفارش پرداخت‌نشده قابل تغییر به این وضعیت نیست.")
                        if new_status == "awaiting_payment" and o.payment_status == "successful":
                            raise ValueError(
                                "سفارش پرداخت‌شده قابل بازگشت به وضعیت در انتظار پرداخت نیست."
                            )
                        if new_status in ("shipped", "delivered"):
                            shipment = Shipment.objects.filter(order=o).first()
                            if shipment is None or not shipment.tracking_code:
                                raise ValueError(
                                    "برای ثبت وضعیت ارسال‌شده یا تحویل‌شده، ابتدا کد رهگیری پستی را ثبت کنید."
                                )
                            if shipment.shipped_at is None:
                                shipment.shipped_at = timezone.now()
                                shipment.save(update_fields=["shipped_at", "updated_at"])
                        if new_status != old_status:
                            o.status = new_status
                            o.save(update_fields=["status", "updated_at"])
                            record_order_status(
                                o,
                                old_status,
                                new_status,
                                note=status_note
                                or f"تغییر وضعیت به «{STATUS_LABELS.get(new_status, new_status)}»",
                                changed_by=request.user,
                            )
                        elif "cancellation_reason" in d:
                            o.cancellation_reason = str(
                                d.get("cancellation_reason", "") or ""
                            ).strip()[:500]

                # --- توضیحات و دلیل لغو ---
                update_fields = []
                if "admin_note" in d:
                    o.admin_note = str(d.get("admin_note") or "").strip()[:2000]
                    update_fields.append("admin_note")
                if "cancellation_reason" in d and new_status != "cancelled":
                    o.cancellation_reason = str(
                        d.get("cancellation_reason", "") or ""
                    ).strip()[:500]
                    update_fields.append("cancellation_reason")
                if new_status == "cancelled" and "cancellation_reason" in d and old_status == "cancelled":
                    update_fields.append("cancellation_reason")
                if update_fields:
                    o.save(update_fields=list(dict.fromkeys(update_fields)) + ["updated_at"])
        except ValueError as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        # پاسخ با داده تازه و prefetch کامل
        fresh = get_object_or_404(
            Order.objects.select_related("user", "discount", "shipment").prefetch_related(
                "items", "status_history", "status_history__changed_by"
            ),
            pk=pk,
        )
        return Response({"success": True, "result": _serialize_admin_order(fresh)})


# ---------------------------------------------------------------------------
# Customers (فهرست مشتریان، جزئیات و سابقه خرید)
# ---------------------------------------------------------------------------

def _serialize_admin_customer(u, *, include_details=False):
    orders = Order.objects.filter(user=u)
    successful = orders.filter(payment_status="successful")
    last_order = orders.order_by("-created_at").first()
    addresses = Address.objects.filter(user=u)
    data = {
        "id": u.id,
        "mobile": u.mobile,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "full_name": u.get_full_name(),
        "email": u.email,
        "is_active": u.is_active,
        "is_staff": u.is_staff,
        "is_superuser": u.is_superuser,
        "date_joined": u.date_joined.isoformat(),
        "last_login": u.last_login.isoformat() if u.last_login else None,
        "order_count": orders.count(),
        "successful_orders": successful.count(),
        "total_spent": successful.aggregate(total=Sum("total_amount"))["total"] or 0,
        "last_order_at": last_order.created_at.isoformat() if last_order else None,
        "addresses_count": addresses.count(),
        "addresses": AddressSerializer(addresses, many=True).data if include_details else [],
    }
    if include_details:
        ordered = (
            orders.select_related("user", "discount", "shipment")
            .prefetch_related("items", "status_history", "status_history__changed_by")
            .order_by("-created_at")[:100]
        )
        data["orders"] = [_serialize_admin_order(o) for o in ordered]
    return data


class AdminCustomerListView(APIView):
    """فهرست مشتریان برای پنل مدیریت با جست‌وجو، فیلتر و صفحه‌بندی."""

    permission_classes = [IsAdminUser]

    @extend_schema(operation_id="admin_customers_list", responses=AdminCustomerListResponseSerializer)
    def get(self, request):
        qs = User.objects.all().order_by("-date_joined")
        include_staff = str(request.query_params.get("include_staff") or "").lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_staff:
            qs = qs.filter(is_staff=False)
        search = (
            request.query_params.get("q")
            or request.query_params.get("search")
            or ""
        ).strip()
        if search:
            qs = qs.filter(
                Q(mobile__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(email__icontains=search)
            )
        active_filter = (request.query_params.get("is_active") or "").strip().lower()
        if active_filter in ("true", "1"):
            qs = qs.filter(is_active=True)
        elif active_filter in ("false", "0"):
            qs = qs.filter(is_active=False)

        page, page_size = _page_params(request, 20)
        total = qs.count()
        start = (page - 1) * page_size
        end = start + page_size
        results = [_serialize_admin_customer(u) for u in qs[start:end]]
        return Response(
            {
                "success": True,
                "count": total,
                "page": page,
                "page_size": page_size,
                "next": f"?page={page + 1}" if end < total else None,
                "previous": f"?page={page - 1}" if page > 1 else None,
                "results": results,
            }
        )


class AdminCustomerDetailView(APIView):
    """مشاهده اطلاعات حساب و سابقه خرید یک مشتری و فعال/غیرفعال کردن حساب."""

    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    @extend_schema(operation_id="admin_customers_retrieve", responses={200: AdminCustomerResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, pk):
        customer = get_object_or_404(User, pk=pk)
        return Response(
            {"success": True, "result": _serialize_admin_customer(customer, include_details=True)}
        )

    @extend_schema(request=AdminCustomerUpdateRequestSerializer, responses={200: AdminCustomerResponseSerializer, 400: APIErrorSerializer, 403: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, pk):
        try:
            with transaction.atomic():
                customer = get_object_or_404(User.objects.select_for_update(), pk=pk)
                if customer.is_superuser and not request.user.is_superuser:
                    return Response(
                        {"success": False, "error": "تغییر حساب مدیر ارشد فقط توسط مدیر ارشد مجاز است."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
                if customer.pk == request.user.pk and "is_active" in request.data:
                    if not _truthy(request.data.get("is_active"), True):
                        raise ValueError("نمی‌توانید حساب خودتان را غیرفعال کنید.")
                if "is_active" in request.data:
                    customer.is_active = _truthy(request.data.get("is_active"), True)
                for field in ("first_name", "last_name"):
                    if field in request.data:
                        setattr(customer, field, str(request.data.get(field) or "").strip())
                if "email" in request.data:
                    customer.email = _validate_email_value(request.data.get("email"))
                customer.save()
        except (ValueError, IntegrityError) as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {"success": True, "result": _serialize_admin_customer(customer, include_details=True)}
        )


# ---------------------------------------------------------------------------
# Homepage product sections
# ---------------------------------------------------------------------------

def _serialize_home_section(section, product_count=None):
    data = {
        "id": section.id,
        "key": section.key,
        "title": section.title,
        "subtitle": section.subtitle,
        "is_active": section.is_active,
        "display_limit": section.display_limit,
        "sort_order": section.sort_order,
        "show_view_all": section.show_view_all,
        "is_manual": section.key in MANUAL_SECTIONS,
        "updated_at": section.updated_at.isoformat() if section.updated_at else None,
    }
    if product_count is not None:
        data["product_count"] = product_count
    return data


def _serialize_home_section_products(request, section):
    qs = annotate_product_metrics(
        Product.objects.all()
        .select_related("category", "brand")
        .prefetch_related("variants__images", "placements")
    )
    qs = annotate_final_price(qs, available_only=True)
    qs = qs.filter(placements__section=section.key)
    from apps.catalog.homepage import section_ordering
    qs = qs.order_by(*section_ordering(section.key))
    products = list(qs[:200])
    serialized = ProductListSerializer(products, many=True, context={}).data
    result = []
    for item, product in zip(serialized, products):
        row = dict(item)
        placement = next(
            (p for p in product.placements.all() if p.section == section.key), None
        )
        row["placement_sort_order"] = placement.sort_order if placement else 0
        row["placements"] = [
            {
                "section": p.section,
                "section_label": section_label(p.section),
                "sort_order": p.sort_order,
            }
            for p in sorted(
                product.placements.all(),
                key=lambda p: (
                    SECTION_DEFINITIONS.get(p.section, {}).get("sort_order", 999),
                    p.sort_order,
                    p.id,
                ),
            )
        ]
        result.append(row)
    return result


class AdminHomeSectionListView(APIView):
    """فهرست تنظیمات همه بخش‌های صفحه اصلی."""

    permission_classes = [IsAdminUser]

    @extend_schema(operation_id="admin_homepage_sections_list", responses=AdminHomeSectionListResponseSerializer)
    def get(self, request):
        sections = ensure_home_sections()
        counts = {
            row["section"]: row["count"]
            for row in ProductPlacement.objects.values("section").annotate(count=Count("id"))
        }
        data = [
            _serialize_home_section(section, product_count=counts.get(section.key, 0))
            for section in sections
        ]
        return Response({"success": True, "sections": data})


class AdminHomeSectionDetailView(APIView):
    """مشاهده/ویرایش تنظیمات یک بخش و محصولات متصل به آن."""

    permission_classes = [IsAdminUser]

    def get_section(self, key):
        if key not in SECTION_KEYS:
            return None
        ensure_home_sections()
        return HomeSection.objects.filter(key=key).first()

    @extend_schema(operation_id="admin_homepage_sections_retrieve", responses={200: AdminHomeSectionDetailResponseSerializer, 404: APIErrorSerializer})
    def get(self, request, key):
        section = self.get_section(key)
        if section is None:
            return Response(
                {"success": False, "error": "بخش مورد نظر یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response({
            "success": True,
            "section": _serialize_home_section(section),
            "products": _serialize_home_section_products(request, section),
        })

    @extend_schema(request=AdminHomeSectionUpdateRequestSerializer, responses={200: AdminHomeSectionDetailResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, key):
        d = request.data
        try:
            with transaction.atomic():
                section = self.get_section(key)
                if section is None:
                    return Response(
                        {"success": False, "error": "بخش مورد نظر یافت نشد."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                if "title" in d:
                    title = str(d.get("title") or "").strip()
                    if not title:
                        raise ValueError("عنوان بخش الزامی است.")
                    if len(title) > 120:
                        raise ValueError("عنوان بخش نمی‌تواند بیشتر از ۱۲۰ کاراکتر باشد.")
                    section.title = title
                if "subtitle" in d:
                    subtitle = str(d.get("subtitle") or "").strip()
                    if len(subtitle) > 255:
                        raise ValueError("توضیح کوتاه بخش نمی‌تواند بیشتر از ۲۵۵ کاراکتر باشد.")
                    section.subtitle = subtitle
                if "is_active" in d:
                    section.is_active = _truthy(d.get("is_active"), True)
                if "display_limit" in d:
                    limit = _int_value(d.get("display_limit"), "تعداد نمایش", 8)
                    if limit < 1 or limit > 50:
                        raise ValueError("تعداد نمایش هر بخش باید بین ۱ تا ۵۰ باشد.")
                    section.display_limit = limit
                if "sort_order" in d:
                    section.sort_order = _ensure_nonnegative(
                        _int_value(d.get("sort_order"), "ترتیب بخش", 0), "ترتیب بخش"
                    )
                if "show_view_all" in d:
                    section.show_view_all = _truthy(d.get("show_view_all"), True)
                section.save()
        except (ValueError, IntegrityError) as exc:
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({
            "success": True,
            "section": _serialize_home_section(section),
            "products": _serialize_home_section_products(request, section),
        })


class AdminHomeSectionProductListView(APIView):
    """افزودن محصول به بخش یا ذخیره ترتیب دستی محصولات یک بخش."""

    permission_classes = [IsAdminUser]

    @extend_schema(request=AdminHomeSectionProductAddRequestSerializer, responses={201: AdminHomeSectionMessageResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def post(self, request, key):
        if key not in SECTION_KEYS:
            return Response(
                {"success": False, "error": "بخش مورد نظر یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        ensure_home_sections()
        try:
            product_id = _int_value(request.data.get("product_id"), "شناسه محصول", 0)
            product = Product.objects.filter(pk=product_id).first()
            if product is None:
                raise ValueError("محصول مورد نظر یافت نشد.")
            sort_order = _ensure_nonnegative(
                _int_value(request.data.get("sort_order"), "ترتیب نمایش", 0),
                "ترتیب نمایش",
            )
            ProductPlacement.objects.update_or_create(
                product=product, section=key,
                defaults={"sort_order": sort_order},
            )
            sync_legacy_flag_for_section(product, key)
        except (ValueError, IntegrityError) as exc:
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({
            "success": True,
            "message": "محصول به بخش اضافه شد.",
        }, status=status.HTTP_201_CREATED)

    @extend_schema(request=AdminHomeSectionProductReorderRequestSerializer, responses={200: AdminHomeSectionMessageResponseSerializer, 400: APIErrorSerializer, 404: APIErrorSerializer})
    def patch(self, request, key):
        if key not in SECTION_KEYS:
            return Response(
                {"success": False, "error": "بخش مورد نظر یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        items = request.data.get("items")
        if not isinstance(items, list):
            return Response(
                {"success": False, "error": "لیست ترتیب محصولات نامعتبر است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            normalized = []
            seen_products = set()
            seen_orders = set()
            for item in items:
                if not isinstance(item, dict):
                    raise ValueError("اطلاعات ترتیب محصولات نامعتبر است.")
                product_id = _int_value(item.get("product_id"), "شناسه محصول", 0)
                sort_order = _ensure_nonnegative(
                    _int_value(item.get("sort_order"), "ترتیب نمایش", 0),
                    "ترتیب نمایش",
                )
                if product_id in seen_products:
                    raise ValueError("محصول تکراری در لیست ترتیب وجود دارد.")
                if sort_order in seen_orders:
                    raise ValueError("ترتیب نمایش تکراری است؛ برای هر محصول ترتیب یکتا وارد کنید.")
                seen_products.add(product_id)
                seen_orders.add(sort_order)
                normalized.append((product_id, sort_order))
            existing_ids = set(
                ProductPlacement.objects.filter(
                    section=key, product_id__in=seen_products
                ).values_list("product_id", flat=True)
            )
            missing = seen_products - existing_ids
            if missing:
                raise ValueError("برخی از محصولات انتخاب‌شده در این بخش قرار ندارند.")
            with transaction.atomic():
                for product_id, sort_order in normalized:
                    ProductPlacement.objects.filter(
                        section=key, product_id=product_id
                    ).update(sort_order=sort_order)
        except (ValueError, IntegrityError) as exc:
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"success": True, "message": "ترتیب نمایش ذخیره شد."})


class AdminHomeSectionProductDetailView(APIView):
    """حذف محصول از یک بخش صفحه اصلی (بدون حذف محصول یا سایر جایگاه‌ها)."""

    permission_classes = [IsAdminUser]

    @extend_schema(responses={200: AdminHomeSectionMessageResponseSerializer, 404: APIErrorSerializer})
    def delete(self, request, key, product_id):
        if key not in SECTION_KEYS:
            return Response(
                {"success": False, "error": "بخش مورد نظر یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        placement = ProductPlacement.objects.filter(
            section=key, product_id=product_id
        ).first()
        if placement is None:
            return Response(
                {"success": False, "error": "این محصول در این بخش قرار ندارد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        product = placement.product
        placement.delete()
        sync_legacy_flag_for_section(product, key)
        return Response({"success": True, "message": "محصول از این بخش حذف شد."})


# ---------------------------------------------------------------------------
# Store settings
# ---------------------------------------------------------------------------

def _serialize_store_setting(s):
    return {
        "store_name": s.store_name,
        "phone": s.phone,
        "email": s.email,
        "address": s.address,
        "instagram": s.instagram,
        "telegram": s.telegram,
        "whatsapp": s.whatsapp,
        "shipping_cost": s.shipping_cost,
        "free_shipping_threshold": s.free_shipping_threshold,
        "announcement": s.announcement,
        "support_hours": s.support_hours,
        "shipping_methods": s.shipping_methods,
        "delivery_time": s.delivery_time,
        "about_content": s.about_content,
        "terms_content": s.terms_content,
        "privacy_content": s.privacy_content,
        "shipping_policy_content": s.shipping_policy_content,
        "return_policy_content": s.return_policy_content,
        "size_guide_content": s.size_guide_content,
        "size_chart": s.size_chart if isinstance(s.size_chart, list) else [],
        "faq_items": s.faq_items if isinstance(s.faq_items, list) else [],
        "card_payment_enabled": bool(s.card_payment_enabled),
        "card_payment_account_name": s.card_payment_account_name,
        "card_payment_bank_name": s.card_payment_bank_name,
        "card_payment_card_number": s.card_payment_card_number,
        "card_payment_instructions": s.card_payment_instructions,
        "card_payment_available": s.card_payment_available(),
    }


def _parse_setting_bool(value, label):
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and value in (0, 1):
        return bool(value)
    text = str(value or "").strip().lower()
    if text in ("1", "true", "yes", "on"):
        return True
    if text in ("0", "false", "no", "off", ""):
        return False
    raise ValueError(f"مقدار «{label}» نامعتبر است.")


def _normalize_card_number(value):
    raw = str(value or "").translate(
        str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    )
    cleaned = "".join(ch for ch in raw if ch not in " -\t")
    if cleaned and (not cleaned.isdigit() or len(cleaned) != 16):
        raise ValueError("شماره کارت باید دقیقاً ۱۶ رقم باشد.")
    return cleaned


def _clean_faq_items(value):
    """اعتبارسنجی فهرست سوالات متداول (فهرست دیکشنری‌های question/answer)."""
    if value in (None, ""):
        return []
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (TypeError, ValueError):
            raise ValueError("فرمت سوالات متداول نامعتبر است.")
    if not isinstance(value, list):
        raise ValueError("سوالات متداول باید یک فهرست باشد.")
    if len(value) > 100:
        raise ValueError("تعداد سوالات متداول نمی‌تواند بیشتر از ۱۰۰ مورد باشد.")
    cleaned = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError("اطلاعات هر سوال متداول نامعتبر است.")
        question = str(item.get("question") or "").strip()
        answer = str(item.get("answer") or "").strip()
        if not question and not answer:
            continue
        if not question or not answer:
            raise ValueError("برای هر سوال متداول، عنوان سوال و پاسخ الزامی است.")
        if len(question) > 300:
            raise ValueError("عنوان سوال متداول نمی‌تواند بیشتر از ۳۰۰ کاراکتر باشد.")
        if len(answer) > 5000:
            raise ValueError("پاسخ سوال متداول نمی‌تواند بیشتر از ۵۰۰۰ کاراکتر باشد.")
        cleaned.append({"question": question, "answer": answer})
    return cleaned


def _clean_size_chart(value):
    """اعتبارسنجی جدول سایزبندی (فهرست ردیف‌های سایز/طول پا/توضیح)."""
    if value in (None, ""):
        return []
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (TypeError, ValueError):
            raise ValueError("فرمت جدول سایزبندی نامعتبر است.")
    if not isinstance(value, list):
        raise ValueError("جدول سایزبندی باید یک فهرست باشد.")
    if len(value) > 200:
        raise ValueError("تعداد ردیف‌های جدول سایزبندی نمی‌تواند بیشتر از ۲۰۰ مورد باشد.")
    cleaned = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError("اطلاعات هر ردیف جدول سایزبندی نامعتبر است.")
        size = str(item.get("size") or "").strip()
        foot_length = str(item.get("foot_length_cm") or "").strip()
        note = str(item.get("note") or "").strip()
        if not size and not foot_length and not note:
            continue
        if not size or not foot_length:
            raise ValueError(
                "برای هر ردیف جدول سایزبندی، «سایز» و «طول پا (سانتی‌متر)» الزامی است."
            )
        if len(size) > 50:
            raise ValueError("مقدار «سایز» در جدول سایزبندی نباید بیشتر از ۵۰ کاراکتر باشد.")
        if len(foot_length) > 20:
            raise ValueError("مقدار «طول پا» در جدول سایزبندی نباید بیشتر از ۲۰ کاراکتر باشد.")
        if len(note) > 200:
            raise ValueError("«توضیح» جدول سایزبندی نباید بیشتر از ۲۰۰ کاراکتر باشد.")
        cleaned.append({"size": size, "foot_length_cm": foot_length, "note": note})
    return cleaned


STORE_TEXT_LIMITS = {
    "about_content": 20000,
    "terms_content": 30000,
    "privacy_content": 30000,
    "shipping_policy_content": 20000,
    "return_policy_content": 20000,
    "size_guide_content": 20000,
}


class AdminSettingsView(APIView):
    permission_classes = [IsAdminUser]

    @extend_schema(responses=AdminSettingsResponseSerializer)
    def get(self, request):
        return Response({"success": True, "result": _serialize_store_setting(StoreSetting.load())})

    @extend_schema(request=AdminSettingsUpdateRequestSerializer, responses={200: AdminSettingsResponseSerializer, 400: APIErrorSerializer})
    def patch(self, request):
        d = request.data
        try:
            with transaction.atomic():
                s = StoreSetting.load()
                for field in [
                    "store_name",
                    "phone",
                    "address",
                    "instagram",
                    "telegram",
                    "whatsapp",
                    "announcement",
                    "support_hours",
                    "shipping_methods",
                    "delivery_time",
                ]:
                    if field in d:
                        setattr(s, field, str(d.get(field) or "").strip())
                for field, limit in STORE_TEXT_LIMITS.items():
                    if field in d:
                        value = str(d.get(field) or "").strip()
                        if len(value) > limit:
                            raise ValueError(f"طول متن «{field}» بیش از حد مجاز است.")
                        setattr(s, field, value)
                if "faq_items" in d:
                    s.faq_items = _clean_faq_items(d.get("faq_items"))
                if "size_chart" in d:
                    s.size_chart = _clean_size_chart(d.get("size_chart"))
                if "card_payment_enabled" in d:
                    s.card_payment_enabled = _parse_setting_bool(
                        d.get("card_payment_enabled"), "فعال بودن پرداخت کارت‌به‌کارت"
                    )
                if "card_payment_account_name" in d:
                    s.card_payment_account_name = str(
                        d.get("card_payment_account_name") or ""
                    ).strip()[:120]
                if "card_payment_bank_name" in d:
                    s.card_payment_bank_name = str(
                        d.get("card_payment_bank_name") or ""
                    ).strip()[:120]
                if "card_payment_card_number" in d:
                    s.card_payment_card_number = _normalize_card_number(
                        d.get("card_payment_card_number")
                    )
                if "card_payment_instructions" in d:
                    instructions = str(d.get("card_payment_instructions") or "").strip()
                    if len(instructions) > 3000:
                        raise ValueError("راهنمای پرداخت کارت‌به‌کارت بیش از حد مجاز است.")
                    s.card_payment_instructions = instructions
                if s.card_payment_enabled and not s.card_payment_available():
                    raise ValueError(
                        "برای فعال‌سازی پرداخت کارت‌به‌کارت، نام صاحب حساب، نام بانک و شماره کارت ۱۶ رقمی الزامی است."
                    )
                if len(s.support_hours) > 255:
                    raise ValueError("ساعات پاسخگویی نمی‌تواند بیشتر از ۲۵۵ کاراکتر باشد.")
                if len(s.delivery_time) > 255:
                    raise ValueError("زمان تقریبی تحویل نمی‌تواند بیشتر از ۲۵۵ کاراکتر باشد.")
                if not s.store_name:
                    raise ValueError("نام فروشگاه الزامی است.")
                if "email" in d:
                    s.email = _validate_email_value(d.get("email"))
                if "shipping_cost" in d:
                    s.shipping_cost = _ensure_nonnegative(
                        _int_value(d.get("shipping_cost"), "هزینه ارسال", 0), "هزینه ارسال"
                    )
                if "free_shipping_threshold" in d:
                    s.free_shipping_threshold = _ensure_nonnegative(
                        _int_value(d.get("free_shipping_threshold"), "سقف ارسال رایگان", 0),
                        "سقف ارسال رایگان",
                    )
                s.save()
        except (ValueError, IntegrityError) as exc:
            return Response({"success": False, "error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"success": True, "result": _serialize_store_setting(s)})


class PublicSettingsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicSettingsResponseSerializer)
    def get(self, request):
        s = StoreSetting.load()
        return Response(
            {
                "success": True,
                "settings": {
                    "store_name": s.store_name,
                    "phone": s.phone,
                    "email": s.email,
                    "address": s.address,
                    "instagram": s.instagram,
                    "telegram": s.telegram,
                    "whatsapp": s.whatsapp,
                    "shipping_cost": s.shipping_cost,
                    "free_shipping_threshold": s.free_shipping_threshold,
                    "announcement": s.announcement,
                    "support_hours": s.support_hours,
                    "shipping_methods": s.shipping_methods,
                    "delivery_time": s.delivery_time,
                    "about_content": s.about_content,
                    "terms_content": s.terms_content,
                    "privacy_content": s.privacy_content,
                    "shipping_policy_content": s.shipping_policy_content,
                    "return_policy_content": s.return_policy_content,
                    "size_guide_content": s.size_guide_content,
                    "size_chart": s.size_chart if isinstance(s.size_chart, list) else [],
                    "faq_items": s.faq_items if isinstance(s.faq_items, list) else [],
                    "card_payment": _serialize_public_card_payment(s),
                },
            }
        )


def _serialize_public_card_payment(setting):
    available = setting.card_payment_available()
    card_number = str(setting.card_payment_card_number or "")
    return {
        "enabled": available,
        "account_name": str(setting.card_payment_account_name or "").strip()
        if available
        else "",
        "bank_name": str(setting.card_payment_bank_name or "").strip()
        if available
        else "",
        "card_number": card_number if available else "",
        "instructions": str(setting.card_payment_instructions or "").strip()
        if available
        else "",
    }


class NewsletterSubscribeView(APIView):
    """ثبت واقعی ایمیل در خبرنامه فروشگاه."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=NewsletterSubscribeRequestSerializer, responses={200: NewsletterSubscribeResponseSerializer, 201: NewsletterSubscribeResponseSerializer, 400: APIErrorSerializer})
    def post(self, request):
        email = str(request.data.get("email") or "").strip().lower()
        if not email or len(email) > 254:
            return Response(
                {"success": False, "error": "آدرس ایمیل را وارد کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_email(email)
        except DjangoValidationError:
            return Response(
                {"success": False, "error": "آدرس ایمیل نامعتبر است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        source = str(request.data.get("source") or "homepage").strip()[:40] or "homepage"
        with transaction.atomic():
            subscriber, created = NewsletterSubscriber.objects.get_or_create(
                email=email, defaults={"source": source}
            )
            if not created and not subscriber.is_active:
                subscriber.is_active = True
                subscriber.save(update_fields=["is_active", "updated_at"])
        return Response(
            {
                "success": True,
                "already_subscribed": not created,
                "message": (
                    "عضویت شما در خبرنامه ثبت شد."
                    if created
                    else "شما قبلاً عضو خبرنامه شده‌اید."
                ),
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class HealthView(APIView):
    """بررسی سلامت سرویس برای healthcheck داکر و مانیتورینگ."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: HealthResponseSerializer, 503: HealthResponseSerializer})
    def get(self, request):
        from django.db import connection
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:
            return Response(
                {"status": "error", "database": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ok", "database": "ok"})
