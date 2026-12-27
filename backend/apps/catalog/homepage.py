"""
منطق مشترک بخش‌های محصولات صفحه اصلی KATONI PURE.

این ماژول تنها منبع حقیقت برای تعریف بخش‌ها، جایگاه‌های محصول، مرتب‌سازی
خودکار بر اساس معیارهای واقعی و سریالایز بخش‌هاست تا منطق بین APIهای عمومی،
پنل مدیریت و فرم محصول تکرار نشود.
"""

from django.db import IntegrityError, transaction
from django.db.models import (
    BigIntegerField,
    Case,
    Count,
    F,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce, Greatest
from django.utils import timezone

from .models import HomeSection, Product, ProductPlacement, ProductVariant, ProductFavorite
from .visibility import active_ancestry_q

# ترتیب ثابت بخش‌ها (برای انتخاب‌های دستی ترتیب sort_order هر جایگاه اعمال می‌شود)
SECTION_DEFINITIONS = {
    "editor_pick": {
        "label": "پیشنهاد ویژه مدیر",
        "title": "پیشنهاد ویژه مدیر",
        "subtitle": "انتخاب‌های مستقیم تیم کاتونی پیور برای شما",
        "manual": True,
        "sort_order": 1,
    },
    "newest": {
        "label": "جدیدترین محصولات",
        "title": "جدیدترین محصولات",
        "subtitle": "تازه‌ترین کفش‌های اضافه‌شده به کالکشن",
        "manual": False,
        "sort_order": 2,
    },
    "bestsellers": {
        "label": "پرفروش‌ترین محصولات",
        "title": "پرفروش‌ترین محصولات",
        "subtitle": "محبوب‌ترین‌ها بر اساس فروش واقعی مشتریان",
        "manual": False,
        "sort_order": 3,
    },
    "discounted": {
        "label": "محصولات تخفیف‌دار",
        "title": "محصولات تخفیف‌دار",
        "subtitle": "فرصت‌های خرید با تخفیف‌های فعال و معتبر",
        "manual": False,
        "sort_order": 4,
    },
    "cheapest": {
        "label": "ارزان‌ترین محصولات",
        "title": "ارزان‌ترین محصولات",
        "subtitle": "مناسب‌ترین گزینه‌ها بر اساس قیمت نهایی فروش",
        "manual": False,
        "sort_order": 5,
    },
    "popular": {
        "label": "محبوب‌ترین محصولات",
        "title": "محبوب‌ترین محصولات",
        "subtitle": "پسندیده‌ترین انتخاب‌ها بر اساس علاقه‌مندی مشتریان",
        "manual": False,
        "sort_order": 6,
    },
    "special": {
        "label": "محصولات ویژه",
        "title": "محصولات ویژه",
        "subtitle": "ویترین ویژه انتخاب‌های مدیر فروشگاه",
        "manual": True,
        "sort_order": 7,
    },
}

SECTION_KEYS = tuple(SECTION_DEFINITIONS.keys())
MANUAL_SECTIONS = tuple(
    key for key, cfg in SECTION_DEFINITIONS.items() if cfg["manual"]
)

# پرچم‌های قدیمی محصول برای حفظ سازگاری با فیلترها و APIهای قبلی
LEGACY_FLAG_BY_SECTION = {
    "editor_pick": "is_featured",
    "bestsellers": "is_bestseller",
    "newest": "is_new",
}
SECTION_BY_LEGACY_FLAG = {v: k for k, v in LEGACY_FLAG_BY_SECTION.items()}


def section_label(key):
    return SECTION_DEFINITIONS.get(key, {}).get("label", key)


def ensure_home_sections():
    """اطمینان از وجود ردیف تنظیمات همه بخش‌ها (idempotent)."""
    existing = set(HomeSection.objects.values_list("key", flat=True))
    missing = [key for key in SECTION_KEYS if key not in existing]
    for key in missing:
        cfg = SECTION_DEFINITIONS[key]
        try:
            HomeSection.objects.get_or_create(
                key=key,
                defaults={
                    "title": cfg["title"],
                    "subtitle": cfg["subtitle"],
                    "is_active": True,
                    "display_limit": 8,
                    "sort_order": cfg["sort_order"],
                    "show_view_all": True,
                },
            )
        except IntegrityError:
            pass
    return HomeSection.objects.filter(key__in=SECTION_KEYS).order_by("sort_order", "id")


def normalize_placements(raw):
    """اعتبارسنجی و یکسان‌سازی ورودی جایگاه‌های محصول.

    پذیرش: لیستی از کلید بخش‌ها یا لیستی از دیکشنری‌های
    {"section": key, "sort_order": number}
    """
    if raw in (None, ""):
        return []
    if not isinstance(raw, (list, tuple)):
        raise ValueError("اطلاعات جایگاه‌های نمایش باید یک لیست باشد.")
    normalized = []
    seen = set()
    for item in raw:
        if isinstance(item, str):
            key = item.strip()
            sort_order = 0
        elif isinstance(item, dict):
            key = str(item.get("section") or item.get("key") or "").strip()
            try:
                sort_order = int(item.get("sort_order", 0) or 0)
            except (TypeError, ValueError):
                raise ValueError("ترتیب نمایش جایگاه باید عدد صحیح باشد.")
        else:
            raise ValueError("اطلاعات جایگاه نمایش نامعتبر است.")
        if key not in SECTION_KEYS:
            raise ValueError(f"بخش صفحه اصلی «{key}» نامعتبر است.")
        if key in seen:
            raise ValueError(f"بخش «{section_label(key)}» به‌صورت تکراری انتخاب شده است.")
        if sort_order < 0:
            raise ValueError("ترتیب نمایش جایگاه نمی‌تواند منفی باشد.")
        seen.add(key)
        normalized.append({"section": key, "sort_order": sort_order})
    return normalized


def derive_placements_from_legacy(product):
    """تبدیل پرچم‌های قدیمی محصول به جایگاه‌های صفحه اصلی (برای سازگاری)."""
    placements = []
    for key, flag in LEGACY_FLAG_BY_SECTION.items():
        if getattr(product, flag, False):
            placements.append({"section": key, "sort_order": 0})
    return placements


@transaction.atomic
def sync_product_placements(product, raw_placements):
    """همگام‌سازی جایگاه‌های محصول؛ حذف یک جایگاه فقط همان اتصال را حذف می‌کند."""
    normalized = normalize_placements(raw_placements)
    desired = {item["section"]: item["sort_order"] for item in normalized}

    existing = {
        p.section: p
        for p in ProductPlacement.objects.select_for_update().filter(product=product)
    }
    # حذف جایگاه‌هایی که انتخاب نشده‌اند
    obsolete_ids = [p.id for key, p in existing.items() if key not in desired]
    if obsolete_ids:
        ProductPlacement.objects.filter(id__in=obsolete_ids).delete()

    for key, order in desired.items():
        placement = existing.get(key)
        if placement is None:
            ProductPlacement.objects.create(
                product=product, section=key, sort_order=order
            )
        elif placement.sort_order != order:
            placement.sort_order = order
            placement.save(update_fields=["sort_order"])

    # همگام‌سازی پرچم‌های قدیمی با بخش‌های متناظر (بدون ذخیره‌سازی داده تکراری مستقل)
    changed_fields = []
    for key, flag in LEGACY_FLAG_BY_SECTION.items():
        value = key in desired
        if getattr(product, flag) != value:
            setattr(product, flag, value)
            changed_fields.append(flag)
    if changed_fields:
        product.save(update_fields=changed_fields + ["updated_at"])

    return [
        {"section": key, "sort_order": order}
        for key, order in sorted(
            desired.items(),
            key=lambda pair: (SECTION_DEFINITIONS[pair[0]]["sort_order"], pair[0]),
        )
    ]


def sync_legacy_flags_to_placements(product, changed_flags):
    """همگام‌سازی پرچم‌های قدیمی تغییرکرده با جایگاه‌های صفحه اصلی.

    فقط بخش متناظر هر پرچم تغییر می‌کند و سایر جایگاه‌های محصول دست‌نخورده
    می‌مانند.
    """
    changed = False
    for flag in changed_flags:
        section = SECTION_BY_LEGACY_FLAG.get(flag)
        if not section:
            continue
        if getattr(product, flag, False):
            ProductPlacement.objects.update_or_create(
                product=product, section=section, defaults={"sort_order": 0}
            )
        else:
            ProductPlacement.objects.filter(product=product, section=section).delete()
        changed = True
    return changed


def sync_legacy_flag_for_section(product, section):
    """همگام‌سازی پرچم قدیمی متناظر یک بخش پس از افزودن/حذف مستقیم جایگاه."""
    flag = LEGACY_FLAG_BY_SECTION.get(section)
    if not flag or product is None:
        return
    has_placement = ProductPlacement.objects.filter(
        product=product, section=section
    ).exists()
    if getattr(product, flag) != has_placement:
        setattr(product, flag, has_placement)
        product.save(update_fields=[flag, "updated_at"])


def active_discount_q(now=None):
    now = now or timezone.now()
    return (
        Q(discount_percent__gt=0)
        & (Q(discount_starts_at__isnull=True) | Q(discount_starts_at__lte=now))
        & (Q(discount_ends_at__isnull=True) | Q(discount_ends_at__gte=now))
    )


def annotate_product_metrics(queryset):
    """افزودن تعداد فروش واقعی و تعداد علاقه‌مندی با Subquery (بدون N+1)."""
    from apps.orders.models import OrderItem

    sales_subquery = (
        OrderItem.objects.filter(
            variant__product=OuterRef("pk"),
            order__payment_status="successful",
        )
        .exclude(order__status="cancelled")
        .values("variant__product")
        .annotate(total=Sum("quantity"))
        .values("total")[:1]
    )
    favorites_subquery = (
        ProductFavorite.objects.filter(product=OuterRef("pk"))
        .values("product")
        .annotate(total=Count("id"))
        .values("total")[:1]
    )
    return queryset.annotate(
        sales_count=Coalesce(
            Subquery(sales_subquery, output_field=IntegerField()),
            Value(0, output_field=IntegerField()),
        ),
        favorite_count=Coalesce(
            Subquery(favorites_subquery, output_field=IntegerField()),
            Value(0, output_field=IntegerField()),
        ),
    )


def annotate_final_price(queryset, now=None, *, available_only=False):
    """افزودن کمترین قیمت اصلی و نهایی فروش محصول برای فیلتر و مرتب‌سازی بهینه.

    در نمایش عمومی فقط واریانت‌های دارای موجودی قابل فروش در قیمت مبنا لحاظ
    می‌شوند تا واریانت ناموجود/رزروشده قیمت محصول را تعیین نکند.
    """
    now = now or timezone.now()
    variant_filter = {"product": OuterRef("pk"), "is_active": True}
    if available_only:
        variant_filter["stock__gt"] = F("reserved_stock")
    min_modifier = Subquery(
        ProductVariant.objects.filter(**variant_filter)
        .order_by("price_modifier")
        .values("price_modifier")[:1],
        output_field=BigIntegerField(),
    )
    base_price = Greatest(
        F("base_price") + Coalesce(min_modifier, Value(0, output_field=BigIntegerField())),
        Value(0, output_field=BigIntegerField()),
        output_field=BigIntegerField(),
    )
    discounted_price = base_price - (base_price * F("discount_percent")) / Value(100)
    final_price = Case(
        When(active_discount_q(now), then=discounted_price),
        default=base_price,
        output_field=BigIntegerField(),
    )
    return queryset.annotate(
        min_final_price=final_price,
        min_original_price=base_price,
    )


def apply_active_discount_filter(queryset, now=None):
    """فقط محصولاتی که تخفیف فعال دارند و قیمت نهایی‌شان واقعاً کمتر از قیمت اصلی است."""
    return queryset.filter(
        active_discount_q(now),
        min_original_price__gt=0,
        min_final_price__lt=F("min_original_price"),
    )


def public_product_queryset(now=None):
    """محصولات قابل نمایش عمومی: منتشرشده و با دسته‌بندی/برند فعال."""
    qs = (
        Product.objects.filter(
            status="published",
            category__is_active=True,
            brand__is_active=True,
        )
        .filter(active_ancestry_q("category"))
        .select_related("category", "brand")
        .prefetch_related("variants__images")
    )
    qs = annotate_product_metrics(qs)
    qs = annotate_final_price(qs, now=now, available_only=True)
    return qs


def admin_product_queryset():
    qs = Product.objects.all().select_related("category", "brand").prefetch_related(
        "variants__images", "placements"
    )
    qs = annotate_product_metrics(qs)
    qs = annotate_final_price(qs)
    return qs


def section_ordering(key):
    if key in MANUAL_SECTIONS:
        return ("placements__sort_order", "placements__id", "id")
    return {
        "newest": ("-created_at", "-id"),
        "bestsellers": ("-sales_count", "-created_at", "-id"),
        "discounted": ("-discount_percent", "-created_at", "-id"),
        "popular": ("-favorite_count", "-created_at", "-id"),
        "cheapest": ("min_final_price", "id"),
    }.get(key, ("-created_at", "-id"))


def apply_section_filter(queryset, key, now=None):
    """اعمال شرط عضویت یک محصول در بخش (و تخفیف فعال برای بخش تخفیف‌دار)."""
    if key not in SECTION_DEFINITIONS:
        return None
    queryset = queryset.filter(placements__section=key)
    if key == "discounted":
        queryset = apply_active_discount_filter(queryset, now=now)
    return queryset


def get_section_products(section, *, limit=None, public=True, now=None):
    """دریافت محصولات یک بخش با ترتیب و محدودیت مشخص.

    section می‌تواند یک نمونه HomeSection یا یک کلید رشته‌ای (با پیش‌فرض‌ها) باشد.
    """
    if isinstance(section, HomeSection):
        key = section.key
        display_limit = section.display_limit
    else:
        key = str(section)
        display_limit = 8
    if key not in SECTION_DEFINITIONS:
        return [], 0

    now = now or timezone.now()
    if public:
        qs = public_product_queryset(now=now)
    else:
        qs = admin_product_queryset()
    qs = apply_section_filter(qs, key, now=now)
    if qs is None:
        return [], 0

    qs = qs.order_by(*section_ordering(key))
    total = qs.count()
    effective_limit = display_limit if limit is None else limit
    if effective_limit is None:
        products = list(qs)
    else:
        try:
            effective_limit = max(int(effective_limit), 0)
        except (TypeError, ValueError):
            effective_limit = display_limit
        products = list(qs[:effective_limit])
    return products, total


def serialize_section_payload(section, *, request=None, public_context=False, now=None):
    """ساخت خروجی استاندارد یک بخش برای API عمومی."""
    from .serializers import ProductListSerializer

    products, total = get_section_products(section, public=True, now=now)
    context = {} if public_context else ({"request": request} if request else {})
    return {
        "key": section.key,
        "title": section.title,
        "subtitle": section.subtitle,
        "is_active": section.is_active,
        "is_manual": section.key in MANUAL_SECTIONS,
        "display_limit": section.display_limit,
        "sort_order": section.sort_order,
        "show_view_all": section.show_view_all,
        "total_count": total,
        "products": ProductListSerializer(products, many=True, context=context).data,
    }
