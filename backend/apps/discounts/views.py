from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.permissions import IsAdminUser, AllowAny
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .models import DiscountCode
from .serializers import (
    DiscountCodeSerializer,
    DiscountValidateRequestSerializer,
    DiscountValidateResponseSerializer,
)


class DiscountCodeViewSet(viewsets.ModelViewSet):
    queryset = DiscountCode.objects.all().order_by("-created_at")
    serializer_class = DiscountCodeSerializer
    permission_classes = [IsAdminUser]
    pagination_class = None

    def get_permissions(self):
        if self.action == "validate":
            return [AllowAny()]
        return super().get_permissions()

    def get_throttles(self):
        if self.action == "validate":
            self.throttle_scope = "discount"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_queryset(self):
        if self.action == "validate":
            return DiscountCode.objects.all()
        return super().get_queryset()

    @extend_schema(
        request=DiscountValidateRequestSerializer,
        responses={200: DiscountValidateResponseSerializer, 400: DiscountValidateResponseSerializer},
    )
    @action(detail=False, methods=["post"], url_path="validate")
    def validate(self, request):
        code = str(request.data.get("code") or "").strip()
        if not code:
            return Response({"success": False, "error": "کد تخفیف را وارد کنید."}, status=400)
        try:
            amount = int(request.data.get("amount", 0))
        except (TypeError, ValueError):
            return Response({"success": False, "error": "مبلغ سفارش نامعتبر است."}, status=400)
        if amount <= 0:
            return Response({"success": False, "error": "مبلغ سفارش نامعتبر است."}, status=400)

        discount = DiscountCode.objects.filter(code__iexact=code).first()
        if discount is None:
            return Response({"success": False, "error": "کد تخفیف نامعتبر است."}, status=400)
        if not discount.is_valid():
            return Response(
                {"success": False, "error": "کد تخفیف منقضی شده یا غیرفعال است."},
                status=400,
            )
        if amount < discount.min_order_amount:
            return Response(
                {
                    "success": False,
                    "error": f"حداقل مبلغ برای استفاده {discount.min_order_amount} تومان است.",
                },
                status=400,
            )

        user = request.user if getattr(request.user, "is_authenticated", False) else None
        if discount.max_uses_per_user and discount.max_uses_per_user > 0:
            from apps.orders.models import Order

            order_qs = (
                Order.objects.filter(discount=discount)
                .exclude(status="cancelled")
                .exclude(payment_status__in=["failed", "cancelled"])
            )
            if user is not None:
                order_qs = order_qs.filter(user=user)
            else:
                mobile = str(request.data.get("mobile") or "").strip()
                order_qs = order_qs.filter(user__isnull=True)
                if mobile:
                    order_qs = order_qs.filter(guest_mobile=mobile)
                else:
                    order_qs = order_qs.none()
            if order_qs.count() >= discount.max_uses_per_user:
                return Response(
                    {"success": False, "error": "سقف استفاده از این کد تخفیف تکمیل شده است."},
                    status=400,
                )

        if discount.type == "percentage":
            discount_amount = int(amount * discount.value / 100)
        else:
            discount_amount = discount.value
        discount_amount = min(discount_amount, amount)
        return Response(
            {
                "success": True,
                "code": discount.code,
                "type": discount.type,
                "value": discount.value,
                "discount_amount": discount_amount,
                "final_amount": max(amount - discount_amount, 0),
            }
        )
