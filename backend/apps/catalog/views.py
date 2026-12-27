import re

from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .homepage import (
    SECTION_DEFINITIONS,
    annotate_final_price,
    annotate_product_metrics,
    apply_active_discount_filter,
    apply_section_filter,
    ensure_home_sections,
    get_section_products,
    section_ordering,
    serialize_section_payload,
)
from .models import (
    Category, Brand, ProductAttribute, ProductAttributeValue,
    Product, ProductVariant, ProductImage, ProductFavorite, HomeSection,
)
from .serializers import (
    CategorySerializer, BrandSerializer, ProductAttributeSerializer,
    ProductAttributeValueSerializer, ProductListSerializer,
    ProductDetailSerializer, ProductCreateUpdateSerializer,
    ProductVariantSerializer, PublicProductVariantSerializer,
    ProductImageSerializer,
    ProductFavoriteRequestSerializer,
    ProductFavoriteResponseSerializer,
    HomeSectionListResponseSerializer,
    HomeSectionDetailResponseSerializer,
    PaginatedProductListResponseSerializer,
)
from apps.core.schema import APIErrorSerializer
from .visibility import active_ancestry_q

VISITOR_KEY_RE = re.compile(r"^[A-Za-z0-9:_\-]{8,100}$")


def _is_staff(request):
    return bool(request and getattr(request.user, "is_staff", False))


def _category_subtree_ids(category_slug="", category_id=None):
    """شناسه دسته‌بندی و همه زیرمجموعه‌های آن را (در هر عمقی) برمی‌گرداند."""
    if not category_slug and category_id is None:
        return set()
    rows = list(Category.objects.values_list("id", "slug", "parent_id"))
    ids = set()
    if category_slug:
        ids.update(cid for cid, slug, _ in rows if slug == category_slug)
    if category_id is not None:
        ids.update(cid for cid, _, _ in rows if cid == category_id)
    if not ids:
        return set()
    changed = True
    while changed:
        changed = False
        for cid, _, parent_id in rows:
            if parent_id in ids and cid not in ids:
                ids.add(cid)
                changed = True
    return ids


class IsAdminOrReadOnly(IsAuthenticatedOrReadOnly):
    def has_permission(self, request, view):
        if request.method in ["GET", "HEAD", "OPTIONS"]:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Category.objects.all().order_by("sort_order", "name")
        if not _is_staff(self.request):
            qs = qs.filter(is_active=True).filter(active_ancestry_q())
        return qs

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        product_count = category.products.count()
        if product_count:
            return Response(
                {
                    "success": False,
                    "error": (
                        f"این دسته‌بندی دارای {product_count} محصول است و بدون "
                        "تعیین تکلیف محصولات قابل حذف نیست."
                    ),
                },
                status=400,
            )
        children_count = category.children.count()
        if children_count:
            return Response(
                {
                    "success": False,
                    "error": (
                        f"این دسته‌بندی دارای {children_count} زیردسته است؛ ابتدا "
                        "زیردسته‌ها را جابه‌جا یا حذف کنید."
                    ),
                },
                status=400,
            )
        return super().destroy(request, *args, **kwargs)


class BrandViewSet(viewsets.ModelViewSet):
    serializer_class = BrandSerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Brand.objects.all().order_by("sort_order", "name")
        if not _is_staff(self.request):
            qs = qs.filter(is_active=True)
        return qs


class ProductAttributeViewSet(viewsets.ModelViewSet):
    queryset = ProductAttribute.objects.all()
    serializer_class = ProductAttributeSerializer
    permission_classes = [IsAdminOrReadOnly]


class ProductViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"

    def get_permissions(self):
        if self.action == "favorite":
            return [AllowAny()]
        return super().get_permissions()

    def get_throttles(self):
        if self.action == "favorite":
            self.throttle_scope = "favorite"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_serializer_class(self):
        if self.action in (
            "list", "featured", "bestsellers", "new", "cheapest",
            "discounted", "popular", "special", "editor_picks",
        ):
            return ProductListSerializer
        if self.action == "retrieve":
            return ProductDetailSerializer
        return ProductCreateUpdateSerializer

    def get_queryset(self):
        queryset = (
            Product.objects.select_related("category", "brand")
            .prefetch_related("variants__images", "attribute_values__attribute")
        )
        staff = _is_staff(self.request)
        if not staff:
            queryset = queryset.filter(
                status="published",
                category__is_active=True,
                brand__is_active=True,
            ).filter(active_ancestry_q("category"))
        queryset = annotate_product_metrics(queryset)
        queryset = annotate_final_price(queryset, available_only=not staff)

        params = self.request.query_params
        category = (params.get("category") or "").strip()
        raw_category_id = (params.get("category_id") or "").strip()
        try:
            category_id = int(raw_category_id) if raw_category_id else None
        except (TypeError, ValueError):
            category_id = None
        brand = (params.get("brand") or "").strip()
        gender = (params.get("gender") or "").strip()
        if category or raw_category_id:
            subtree_ids = _category_subtree_ids(category, category_id)
            queryset = queryset.filter(category_id__in=subtree_ids)
        if brand:
            queryset = queryset.filter(brand__slug=brand)
        if gender:
            queryset = queryset.filter(gender=gender)
        for flag in ("is_featured", "is_bestseller", "is_new"):
            val = params.get(flag)
            if val is not None and val != "":
                queryset = queryset.filter(**{flag: val.lower() in ("true", "1", "yes")})

        now = timezone.now()
        discount_active = False
        section = (params.get("section") or "").strip()
        if section == "discounted":
            # بخش فروشگاه باید همه محصولات دارای تخفیف واقعی و فعال را نشان دهد،
            # مستقل از اینکه در بخش صفحه اصلی جایگاه دستی داشته باشند.
            queryset = apply_active_discount_filter(queryset, now=now)
            discount_active = True
        elif section:
            filtered = apply_section_filter(queryset, section, now=now)
            queryset = filtered if filtered is not None else queryset.none()
        discount_param = (params.get("discount") or "").strip().lower()
        if discount_param in ("true", "1", "yes"):
            if not discount_active:
                queryset = apply_active_discount_filter(queryset, now=now)
                discount_active = True

        search = (params.get("search") or params.get("q") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(short_description__icontains=search)
                | Q(description__icontains=search)
                | Q(brand__name__icontains=search)
                | Q(category__name__icontains=search)
                | Q(variants__color__icontains=search)
            ).distinct()

        price_min = params.get("price_min") or params.get("min_price")
        price_max = params.get("price_max") or params.get("max_price")
        try:
            if price_min not in (None, ""):
                queryset = queryset.filter(min_final_price__gte=int(price_min))
            if price_max not in (None, ""):
                queryset = queryset.filter(min_final_price__lte=int(price_max))
        except (TypeError, ValueError):
            pass

        size = (params.get("size") or "").strip()
        color = (params.get("color") or "").strip()
        if size or color:
            variant_filter = {"is_active": True}
            if size:
                variant_filter["size"] = size
            if color:
                variant_filter["color__iexact"] = color
            if not staff:
                variant_filter["stock__gt"] = F("reserved_stock")
            queryset = queryset.filter(variants__in=ProductVariant.objects.filter(**variant_filter)).distinct()

        in_stock = params.get("in_stock")
        if in_stock is not None and in_stock.lower() in ("true", "1", "yes"):
            vf = {"is_active": True, "stock__gt": F("reserved_stock")}
            queryset = queryset.filter(variants__in=ProductVariant.objects.filter(**vf)).distinct()

        ordering = (params.get("ordering") or "").strip()
        ordering_map = {
            "price": ("min_final_price", "id"),
            "-price": ("-min_final_price", "id"),
            "newest": ("-created_at", "-id"),
            "-newest": ("created_at", "id"),
            "name": ("name", "id"),
            "-name": ("-name", "id"),
            "popular": ("-favorite_count", "-created_at", "id"),
        }
        if ordering in ordering_map:
            order_by = ordering_map[ordering]
        elif section in SECTION_DEFINITIONS:
            order_by = section_ordering(section)
        elif discount_active:
            order_by = section_ordering("discounted")
        else:
            order_by = ("-created_at", "-id")
        queryset = queryset.order_by(*order_by)
        return queryset.distinct()

    def _section_response(self, key):
        qs = self.get_queryset()
        if key == "discounted":
            filtered = apply_active_discount_filter(qs, now=timezone.now())
        else:
            filtered = apply_section_filter(qs, key)
            if filtered is None:
                filtered = qs.none()
        if not (self.request.query_params.get("ordering") or "").strip():
            filtered = filtered.order_by(*section_ordering(key))
        page = self.paginate_queryset(filtered)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def featured(self, request):
        return self._section_response("editor_pick")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def bestsellers(self, request):
        return self._section_response("bestsellers")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def new(self, request):
        return self._section_response("newest")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def cheapest(self, request):
        return self._section_response("cheapest")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def discounted(self, request):
        return self._section_response("discounted")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def popular(self, request):
        return self._section_response("popular")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def special(self, request):
        return self._section_response("special")

    @extend_schema(responses=PaginatedProductListResponseSerializer)
    @action(detail=False, methods=["get"])
    def editor_picks(self, request):
        return self._section_response("editor_pick")

    @extend_schema(
        request=ProductFavoriteRequestSerializer,
        responses={200: ProductFavoriteResponseSerializer, 400: APIErrorSerializer},
    )
    @action(detail=True, methods=["post"])
    def favorite(self, request, slug=None):
        product = self.get_object()
        user = request.user if getattr(request.user, "is_authenticated", False) else None
        if user is not None:
            visitor_key = f"user:{user.id}"
        else:
            visitor_key = str(
                request.data.get("visitor_key") or request.data.get("visitor") or ""
            ).strip()
            if not VISITOR_KEY_RE.match(visitor_key):
                return Response(
                    {"success": False, "error": "شناسه بازدیدکننده نامعتبر است."},
                    status=400,
                )
        action_name = str(request.data.get("action") or "toggle").strip().lower()
        existing = ProductFavorite.objects.filter(
            product=product, visitor_key=visitor_key
        ).first()
        if action_name in ("remove", "unlike"):
            if existing:
                existing.delete()
            favorited = False
        elif action_name in ("add", "like"):
            if existing is None:
                try:
                    ProductFavorite.objects.create(
                        product=product, visitor_key=visitor_key, user=user
                    )
                except IntegrityError:
                    pass
            favorited = True
        else:
            if existing:
                existing.delete()
                favorited = False
            else:
                try:
                    ProductFavorite.objects.create(
                        product=product, visitor_key=visitor_key, user=user
                    )
                except IntegrityError:
                    pass
                favorited = True
        count = ProductFavorite.objects.filter(product=product).count()
        return Response({
            "success": True,
            "favorited": favorited,
            "favorite_count": count,
        })


class HomeSectionListView(APIView):
    """دریافت همه بخش‌های فعال صفحه اصلی به‌صورت یکجا و بهینه."""

    permission_classes = [AllowAny]

    @extend_schema(operation_id="catalog_home_list", responses=HomeSectionListResponseSerializer)
    def get(self, request):
        now = timezone.now()
        sections = ensure_home_sections().filter(is_active=True)
        data = [
            serialize_section_payload(section, request=request, public_context=True, now=now)
            for section in sections
        ]
        return Response({
            "success": True,
            "sections": [section for section in data if section["products"]],
        })


class HomeSectionDetailView(APIView):
    """دریافت محصولات یک بخش مشخص صفحه اصلی."""

    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="catalog_home_retrieve",
        responses={200: HomeSectionDetailResponseSerializer, 404: APIErrorSerializer},
    )
    def get(self, request, section_key):
        if section_key not in SECTION_DEFINITIONS:
            return Response({"success": False, "error": "بخش مورد نظر یافت نشد."}, status=404)
        ensure_home_sections()
        try:
            section = HomeSection.objects.get(key=section_key)
        except HomeSection.DoesNotExist:
            return Response({"success": False, "error": "بخش مورد نظر یافت نشد."}, status=404)
        if not section.is_active:
            return Response({"success": False, "error": "این بخش در صفحه اصلی غیرفعال است."}, status=404)
        limit = request.query_params.get("limit")
        if limit is not None:
            try:
                limit = max(min(int(limit), 100), 1)
            except (TypeError, ValueError):
                limit = None
        now = timezone.now()
        products, total = get_section_products(section, limit=limit, public=True, now=now)
        serializer = ProductListSerializer(products, many=True, context={})
        return Response({
            "success": True,
            "section": {
                "key": section.key,
                "title": section.title,
                "subtitle": section.subtitle,
                "is_active": section.is_active,
                "is_manual": section.key in ("editor_pick", "special"),
                "display_limit": section.display_limit,
                "sort_order": section.sort_order,
                "show_view_all": section.show_view_all,
                "total_count": total,
                "products": serializer.data,
            },
        })


class ProductVariantViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]

    def get_serializer_class(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS") and not _is_staff(self.request):
            return PublicProductVariantSerializer
        return ProductVariantSerializer

    def get_queryset(self):
        qs = ProductVariant.objects.select_related("product").prefetch_related("images")
        if not _is_staff(self.request):
            qs = qs.filter(
                is_active=True,
                stock__gt=F("reserved_stock"),
                product__status="published",
                product__category__is_active=True,
                product__brand__is_active=True,
            ).filter(active_ancestry_q("product__category"))
        product = self.request.query_params.get("product")
        if product:
            qs = qs.filter(product_id=product)
        if self.action in ("update", "partial_update", "destroy"):
            qs = qs.select_for_update()
        return qs.order_by("id")

    def update(self, request, *args, **kwargs):
        with transaction.atomic():
            return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        with transaction.atomic():
            return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        with transaction.atomic():
            return super().destroy(request, *args, **kwargs)


class ProductImageViewSet(viewsets.ModelViewSet):
    serializer_class = ProductImageSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        qs = ProductImage.objects.select_related("variant", "variant__product")
        if not _is_staff(self.request):
            qs = qs.filter(
                variant__is_active=True,
                variant__product__status="published",
                variant__product__category__is_active=True,
                variant__product__brand__is_active=True,
            ).filter(active_ancestry_q("variant__product__category"))
        return qs
