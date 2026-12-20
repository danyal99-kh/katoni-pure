from drf_spectacular.utils import extend_schema
from rest_framework import viewsets, status, mixins
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAdminUser, AllowAny
from rest_framework.decorators import action
from rest_framework.throttling import ScopedRateThrottle

from .models import Order
from .serializers import (
    OrderSerializer,
    OrderCreateSerializer,
    OrderTrackRequestSerializer,
    OrderTrackResponseSerializer,
    OrderCancelRequestSerializer,
    OrderCancelResponseSerializer,
    NewOrdersResponseSerializer,
    normalize_mobile,
)
from .services import cancel_order


class IsAdminOrOwner(IsAuthenticated):
    def has_object_permission(self, request, view, obj):
        if request.user.is_staff:
            return True
        return obj.user_id == request.user.id


class OrderViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Order.objects.all()
    serializer_class = OrderSerializer
    permission_classes = [IsAdminOrOwner]
    lookup_field = "order_number"

    def get_permissions(self):
        if self.action in ("create", "track"):
            return [AllowAny()]
        return super().get_permissions()

    def get_throttles(self):
        if self.action in ("create", "track"):
            self.throttle_scope = "order"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_serializer_class(self):
        if self.action == "create":
            return OrderCreateSerializer
        return OrderSerializer

    @extend_schema(
        request=OrderCreateSerializer,
        responses={200: OrderSerializer, 201: OrderSerializer},
    )
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user if request.user and request.user.is_authenticated else None
        order = serializer.save(user=user)
        reused = bool(getattr(serializer, "reused", False))
        return Response(
            OrderSerializer(order, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK if reused else status.HTTP_201_CREATED,
        )

    def get_queryset(self):
        base = (
            Order.objects.select_related("user", "discount", "shipment")
            .prefetch_related("items", "status_history", "status_history__changed_by")
        )
        if self.request.user.is_staff:
            return base
        qs = base.filter(user=self.request.user)
        status_filter = (self.request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        return qs

    @extend_schema(request=OrderTrackRequestSerializer, responses=OrderTrackResponseSerializer)
    @action(detail=False, methods=["post"], url_path="track")
    def track(self, request):
        """پیگیری سفارش مهمان/کاربر با شماره سفارش و شماره موبایل گیرنده."""
        order_number = str(request.data.get("order_number") or "").strip()
        mobile = normalize_mobile(request.data.get("mobile") or "")
        if not order_number or not mobile:
            return Response(
                {"success": False, "error": "شماره سفارش و شماره موبایل الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        order = (
            Order.objects.select_related("discount", "shipment")
            .prefetch_related("items", "status_history", "status_history__changed_by")
            .filter(order_number__iexact=order_number, guest_mobile=mobile)
            .exclude(user__isnull=False)
            .first()
        )
        if order is None:
            return Response(
                {"success": False, "error": "سفارشی با این مشخصات یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        data = OrderSerializer(order, context=self.get_serializer_context()).data
        data.pop("guest_token", None)
        return Response(data)

    @extend_schema(
        request=OrderCancelRequestSerializer,
        responses=OrderCancelResponseSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, order_number=None):
        order = self.get_object()
        if not request.user.is_staff and order.payment_status == "successful":
            return Response(
                {"success": False, "error": "سفارش پرداخت‌شده را فقط پشتیبانی می‌تواند لغو کند."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = str(request.data.get("reason", "") or "").strip()[:500]
        if not request.user.is_staff:
            reason = reason or "لغو توسط کاربر"
        cancelled = cancel_order(
            order,
            reason=reason or "لغو توسط مدیر",
            changed_by=request.user,
        )
        return Response(
            {"success": True, "order": OrderSerializer(cancelled).data}
        )

    @extend_schema(responses=NewOrdersResponseSerializer)
    @action(detail=False, methods=["get"], permission_classes=[IsAdminUser])
    def new_orders(self, request):
        """سفارش‌های جدید برای اعلان بلادرنگ پنل مدیریت."""
        qs = (
            self.get_queryset()
            .filter(status="awaiting_payment", payment_status="pending")
            .order_by("-created_at")[:20]
        )
        serializer = self.get_serializer(qs, many=True)
        return Response({"success": True, "orders": serializer.data})
