from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.permissions import IsAdminUser, AllowAny
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    DEFAULT_SLIDE_INTERVAL_MS,
    PLACEMENT_SLOT_ORDER,
    Banner,
    BasketballBanner,
    safe_banner_link,
)
from .serializers import (
    ActiveBannersResponseSerializer,
    BannerSerializer,
    BasketballBannerResponseSerializer,
)


def _image_url(file_field):
    if not file_field:
        return ""
    try:
        return file_field.url
    except ValueError:
        return ""


def _slide_payload(b):
    desktop = _image_url(b.image_desktop)
    mobile = _image_url(b.image_mobile) or desktop
    return {
        "id": b.id,
        "title": b.title,
        "display_title": b.display_title,
        "description": b.description,
        "button_text": b.button_text,
        "image_desktop": desktop,
        "image_mobile": mobile,
        "link_url": safe_banner_link(b.link_url),
        "sort_order": b.sort_order,
        "priority": b.sort_order,
        "slide_interval_ms": b.slide_interval_ms,
    }


class BannerViewSet(viewsets.ModelViewSet):
    queryset = Banner.objects.all().order_by("placement", "sort_order", "id")
    serializer_class = BannerSerializer
    permission_classes = [IsAdminUser]
    pagination_class = None

    def get_permissions(self):
        if self.action == "active":
            return [AllowAny()]
        return super().get_permissions()

    def get_queryset(self):
        if self.action == "active":
            return Banner.objects.filter(is_active=True)
        return super().get_queryset()

    @extend_schema(responses=ActiveBannersResponseSerializer)
    @action(detail=False, methods=["get"], url_path="active")
    def active(self, request):
        """اسلایدهای فعال و معتبر در بازه زمانی، گروه‌بندی‌شده بر اساس جایگاه.

        هر جایگاه یک اسلاید یا چند اسلاید مرتب‌شده بر اساس sort_order برمی‌گرداند.
        فیلدهای سطح بالا برای سازگاری با کلاینت‌های قبلی از اولین اسلاید پر می‌شوند.
        """
        now = timezone.now()
        qs = (
            self.get_queryset()
            .filter(is_active=True, start_date__lte=now, end_date__gte=now)
            .order_by("sort_order", "id")
        )
        grouped = {}
        for b in qs:
            placement = b.canonical_placement
            if placement not in PLACEMENT_SLOT_ORDER:
                continue
            grouped.setdefault(placement, []).append(b)

        data = []
        for placement in PLACEMENT_SLOT_ORDER:
            banners = grouped.get(placement) or []
            if not banners:
                continue
            slides = [_slide_payload(b) for b in banners]
            first_banner = banners[0]
            first = slides[0]
            interval = first_banner.slide_interval_ms or DEFAULT_SLIDE_INTERVAL_MS
            data.append({
                "id": first_banner.id,
                "title": first["title"],
                "display_title": first["display_title"],
                "description": first["description"],
                "button_text": first["button_text"],
                "image_desktop": first["image_desktop"],
                "image_mobile": first["image_mobile"],
                "link_url": first["link_url"],
                "placement": placement,
                "start_date": first_banner.start_date,
                "end_date": first_banner.end_date,
                "sort_order": first_banner.sort_order,
                "priority": first_banner.sort_order,
                "interval_ms": interval,
                "slides": slides,
            })
        return Response({"success": True, "banners": data})


class BasketballBannerPublicView(APIView):
    """تنظیمات بنر بخش «دسته‌بندی تخصصی بسکتبال» در صفحه اصلی (فقط خواندنی).

    مقادیر از دیتابیس خوانده می‌شوند و اگر هنوز رکوردی ذخیره نشده باشد همان
    مقادیر پیش‌فرض مدل (طراحی فعلی سایت) برگردانده می‌شود.
    """

    permission_classes = [AllowAny]

    @extend_schema(responses=BasketballBannerResponseSerializer)
    def get(self, request):
        banner = BasketballBanner.load()
        return Response({"success": True, "banner": banner.serialized()})
