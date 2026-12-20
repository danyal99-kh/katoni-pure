from urllib.parse import urlencode

from django.conf import settings
from django.db import transaction
from django.http import HttpResponseRedirect
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import viewsets, status
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.decorators import action
from rest_framework.throttling import ScopedRateThrottle

from . import gateway
from .gateway import (
    PaymentConfigurationError,
    PaymentGatewayError,
    PaymentVerificationError,
)
from .models import PaymentTransaction
from .serializers import (
    PaymentListResponseSerializer,
    PaymentInitiateRequestSerializer,
    PaymentInitiateResponseSerializer,
    PaymentStatusResponseSerializer,
    PaymentCallbackRequestSerializer,
    PaymentCallbackResponseSerializer,
)
from apps.core.schema import APIErrorSerializer
from apps.orders.models import Order
from apps.orders.services import (
    InventoryError,
    cancel_order,
    confirm_order_paid,
    expire_stale_orders,
    fail_order_payment,
)


def _progress_cancelled(order, *, status="failed", reason=""):
    return fail_order_payment(order, status=status, reason=reason)


class PaymentViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "payment"

    def get_permissions(self):
        if self.action in ("callback", "initiate", "status"):
            return [AllowAny()]
        return super().get_permissions()

    def get_authenticators(self):
        if getattr(self, "action", None) in ("callback", "status"):
            return []
        return super().get_authenticators()

    def perform_content_negotiation(self, request, force=False):
        # کال‌بک درگاه ممکن است با Accept: text/html از مرورگر بیاید؛
        # خود ویو تصمیم می‌گیرد پاسخ JSON یا ریدایرکت به صفحه نتیجه باشد.
        if getattr(self, "action", None) == "callback":
            return JSONRenderer(), "application/json"
        return super().perform_content_negotiation(request, force)

    @extend_schema(responses=PaymentListResponseSerializer)
    def list(self, request):
        qs = PaymentTransaction.objects.filter(order__user=request.user).order_by("-created_at")
        data = [
            {
                "id": t.id,
                "order_number": t.order.order_number,
                "transaction_id": t.transaction_id,
                "amount": t.amount,
                "status": t.status,
                "provider": t.provider,
                "reference_id": t.reference_id,
                "created_at": t.created_at,
            }
            for t in qs
        ]
        return Response({"success": True, "transactions": data})

    @extend_schema(
        request=PaymentInitiateRequestSerializer,
        responses={
            200: PaymentInitiateResponseSerializer,
            400: APIErrorSerializer,
            404: APIErrorSerializer,
            502: APIErrorSerializer,
            503: APIErrorSerializer,
        },
    )
    @action(detail=False, methods=["post"])
    def initiate(self, request):
        """
        شروع پرداخت واقعی. بدون پیکربندی معتبر درگاه، تراکنش ناموفق ثبت
        می‌شود و رزرو موجودی آزاد می‌گردد؛ هیچ پرداخت موفقی شبیه‌سازی نمی‌شود.
        """
        order_id = request.data.get("order_id")
        guest_token = str(request.data.get("guest_token") or "")
        if not order_id:
            return Response(
                {"success": False, "error": "شناسه سفارش الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order_qs = Order.objects.all()
        if request.user and request.user.is_authenticated:
            order = order_qs.filter(pk=order_id, user=request.user).first()
        else:
            order = order_qs.filter(pk=order_id, user__isnull=True).first()
            if order is not None and (
                not guest_token or not order.guest_token or guest_token != order.guest_token
            ):
                order = None
        if order is None:
            return Response(
                {"success": False, "error": "سفارش یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )

        expire_stale_orders(limit=50)
        order.refresh_from_db()

        if order.payment_status == "successful":
            return Response(
                {"success": False, "error": "این سفارش قبلاً پرداخت شده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if order.status != "awaiting_payment" or order.payment_status != "pending":
            return Response(
                {"success": False, "error": "این سفارش در وضعیت قابل پرداخت نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if order.inventory_state != "reserved":
            return Response(
                {"success": False, "error": "رزرو موجودی این سفارش معتبر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if order.reservation_expires_at and order.reservation_expires_at <= timezone.now():
            cancel_order(order, reason="انقضای مهلت پرداخت", payment_status="cancelled")
            return Response(
                {"success": False, "error": "مهلت پرداخت این سفارش به پایان رسیده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # اگر تراکنش در انتظار با شناسه مرجع درگاه وجود دارد، همان را برمی‌گردانیم
        existing_pending = (
            PaymentTransaction.objects.filter(order=order, status="pending")
            .order_by("-created_at")
            .first()
        )
        if existing_pending and existing_pending.reference_id:
            try:
                payment_url = gateway.get_payment_url(existing_pending.reference_id)
            except Exception:
                payment_url = ""
            if payment_url:
                return Response(
                    {
                        "success": True,
                        "transaction_id": existing_pending.transaction_id,
                        "amount": existing_pending.amount,
                        "status": existing_pending.status,
                        "payment_url": payment_url,
                        "provider": existing_pending.provider,
                    }
                )

        provider = gateway.get_provider()
        import uuid

        tx_id = f"KATONI-{uuid.uuid4().hex[:20].upper()}"
        with transaction.atomic():
            locked_order = Order.objects.select_for_update().get(pk=order.pk)
            if locked_order.status != "awaiting_payment" or locked_order.payment_status != "pending":
                return Response(
                    {"success": False, "error": "سفارش در وضعیت قابل پرداخت نیست."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            # تراکنش‌های معلق قبلی باطل می‌شوند تا فقط یک تلاش فعال باشد.
            PaymentTransaction.objects.filter(
                order=locked_order, status="pending"
            ).update(status="cancelled", error_message="تلاش پرداخت جدید جایگزین شد.")
            tx = PaymentTransaction.objects.create(
                order=locked_order,
                transaction_id=tx_id,
                amount=locked_order.total_amount,
                status="pending",
                provider=provider or "unconfigured",
            )

        # آدرس بازگشت بدون افزودن پارامتر دستی ارسال می‌شود تا زرین‌پال
        # پارامترهای Authority/Status را به درستی الحاق کند.
        callback_url = settings.PAYMENT_CALLBACK_URL

        try:
            result = gateway.request_payment(
                amount_toman=tx.amount,
                description=f"پرداخت سفارش {order.order_number}",
                mobile=order.guest_mobile,
                order_number=order.order_number,
                callback_url=callback_url or None,
            )
        except PaymentConfigurationError as exc:
            with transaction.atomic():
                tx.status = "failed"
                tx.error_message = str(exc)
                tx.save(update_fields=["status", "error_message", "updated_at"])
            _progress_cancelled(order, status="failed", reason="پیکربندی درگاه پرداخت نامعتبر است")
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except PaymentGatewayError as exc:
            with transaction.atomic():
                tx.status = "failed"
                tx.error_message = str(exc)
                tx.save(update_fields=["status", "error_message", "updated_at"])
            _progress_cancelled(order, status="failed", reason="خطا در اتصال به درگاه پرداخت")
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        tx.reference_id = result["authority"]
        tx.provider = result.get("provider", provider or "zarinpal")
        tx.callback_data = {"payment_url": result["payment_url"]}
        tx.save(update_fields=["reference_id", "provider", "callback_data", "updated_at"])

        return Response(
            {
                "success": True,
                "transaction_id": tx.transaction_id,
                "amount": tx.amount,
                "status": tx.status,
                "payment_url": result["payment_url"],
                "provider": tx.provider,
                "message": "برای تکمیل پرداخت به درگاه منتقل شوید.",
            }
        )

    @extend_schema(
        parameters=[
            OpenApiParameter("transaction_id", str, OpenApiParameter.QUERY),
            OpenApiParameter("order_number", str, OpenApiParameter.QUERY, required=False),
        ],
        responses={
            200: PaymentStatusResponseSerializer,
            400: APIErrorSerializer,
            404: APIErrorSerializer,
        },
    )
    @action(detail=False, methods=["get"], url_path="status")
    def status(self, request):
        """استعلام امن وضعیت تراکنش برای صفحه نتیجه پرداخت (بدون اعتماد به query)."""
        tx_id = str(request.query_params.get("transaction_id") or "").strip()
        order_number = str(request.query_params.get("order_number") or "").strip()
        if not tx_id:
            return Response(
                {"success": False, "error": "شناسه تراکنش الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        tx = (
            PaymentTransaction.objects.select_related("order")
            .filter(transaction_id=tx_id)
            .first()
        )
        if tx is None:
            return Response(
                {"success": False, "error": "تراکنش یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        order = tx.order
        if order_number and order.order_number.lower() != order_number.lower():
            return Response(
                {"success": False, "error": "تراکنش یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "success": True,
                "transaction_id": tx.transaction_id,
                "order_number": order.order_number,
                "status": tx.status,
                "payment_status": order.payment_status,
                "order_status": order.status,
                "amount": tx.amount,
                "verified": (
                    tx.status == "successful"
                    and order.payment_status == "successful"
                ),
            }
        )

    def _callback_response(self, request, payload, http_status=200):
        accept = request.META.get("HTTP_ACCEPT", "")
        return_url = getattr(settings, "PAYMENT_RETURN_URL", "")
        if return_url and "text/html" in accept and "application/json" not in accept:
            query = {
                k: payload.get(k, "")
                for k in ("success", "status", "order_number", "transaction_id", "error")
                if payload.get(k) not in (None, "")
            }
            separator = "&" if "?" in return_url else "?"
            return HttpResponseRedirect(f"{return_url}{separator}{urlencode(query)}")
        return Response(payload, status=http_status)

    @extend_schema(
        parameters=[
            OpenApiParameter("tx", str, OpenApiParameter.QUERY, required=False),
            OpenApiParameter("transaction_id", str, OpenApiParameter.QUERY, required=False),
            OpenApiParameter("Authority", str, OpenApiParameter.QUERY, required=False),
            OpenApiParameter("authority", str, OpenApiParameter.QUERY, required=False),
            OpenApiParameter("Status", str, OpenApiParameter.QUERY, required=False),
            OpenApiParameter("status", str, OpenApiParameter.QUERY, required=False),
        ],
        request=PaymentCallbackRequestSerializer,
        responses={
            200: PaymentCallbackResponseSerializer,
            302: OpenApiResponse(description="Redirect to PAYMENT_RETURN_URL for browser requests."),
            400: PaymentCallbackResponseSerializer,
            404: PaymentCallbackResponseSerializer,
            409: PaymentCallbackResponseSerializer,
            502: PaymentCallbackResponseSerializer,
            503: PaymentCallbackResponseSerializer,
        },
    )
    @action(detail=False, methods=["get", "post"], url_path="callback")
    def callback(self, request):
        """
        Callback درگاه. موفقیت فقط پس از verify سمت سرور با درگاه ثبت می‌شود؛
        هیچ status ارسالی از سمت کلاینت به تنهایی پذیرفته نمی‌شود.
        """
        data = request.query_params.dict()
        if request.method == "POST" and isinstance(request.data, dict):
            for key, value in request.data.items():
                if key not in data:
                    data[key] = value

        provider = gateway.get_provider()
        tx_id = data.get("tx") or data.get("transaction_id") or ""
        authority = data.get("Authority") or data.get("authority") or ""
        status_value = str(data.get("Status") or data.get("status") or "").strip()

        tx_qs = PaymentTransaction.objects.select_related("order")
        tx = None
        if tx_id:
            tx = tx_qs.filter(transaction_id=tx_id).first()
        if tx is None and authority:
            tx = tx_qs.filter(reference_id=authority).order_by("-created_at").first()
        if tx is None:
            return self._callback_response(
                request,
                {"success": False, "error": "تراکنش یافت نشد."},
                status.HTTP_404_NOT_FOUND,
            )

        # جلوگیری از استفاده از authority/TX جعلی برای لغو یا تغییر تراکنش دیگری
        if not tx.reference_id:
            return self._callback_response(
                request,
                {"success": False, "error": "شناسه مرجع پرداخت موجود نیست."},
                status.HTTP_400_BAD_REQUEST,
            )
        if not authority or str(authority) != str(tx.reference_id):
            return self._callback_response(
                request,
                {"success": False, "error": "شناسه مرجع درگاه تطابق ندارد."},
                status.HTTP_400_BAD_REQUEST,
            )

        # Idempotency
        if tx.status != "pending":
            success = tx.status == "successful"
            return self._callback_response(
                request,
                {
                    "success": success,
                    "transaction_id": tx.transaction_id,
                    "status": tx.status,
                    "order_number": tx.order.order_number,
                    "message": "تراکنش قبلاً پردازش شده است.",
                },
            )

        if provider != "zarinpal":
            return self._callback_response(
                request,
                {
                    "success": False,
                    "error": "درگاه پرداخت پیکربندی نشده است.",
                    "transaction_id": tx.transaction_id,
                },
                status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        safe_callback_data = {
            str(k)[:80]: str(v)[:500] for k, v in list(data.items())[:30]
        }

        if status_value.upper() != "OK":
            with transaction.atomic():
                locked_tx = PaymentTransaction.objects.select_for_update().get(pk=tx.pk)
                if locked_tx.status != "pending":
                    return self._callback_response(
                        request,
                        {
                            "success": False,
                            "transaction_id": locked_tx.transaction_id,
                            "status": locked_tx.status,
                        },
                    )
                pay_status = "cancelled" if status_value.upper() == "NOK" else "failed"
                locked_tx.status = pay_status
                locked_tx.callback_data = safe_callback_data
                locked_tx.error_message = "پرداخت توسط کاربر لغو شد یا ناموفق بود."
                locked_tx.save(
                    update_fields=["status", "callback_data", "error_message", "updated_at"]
                )
                fail_order_payment(
                    locked_tx.order,
                    status=pay_status,
                    reason="پرداخت ناموفق یا لغو شد",
                )
            return self._callback_response(
                request,
                {
                    "success": False,
                    "transaction_id": tx.transaction_id,
                    "status": pay_status,
                    "order_number": tx.order.order_number,
                },
                status.HTTP_200_OK,
            )

        # Status=OK اعلامی درگاه هنوز معتبر نیست؛ باید verify شود.
        if not tx.reference_id:
            return self._callback_response(
                request,
                {"success": False, "error": "شناسه مرجع پرداخت موجود نیست."},
                status.HTTP_400_BAD_REQUEST,
            )

        try:
            verification = gateway.verify_payment(
                authority=tx.reference_id,
                amount_toman=tx.amount,
            )
        except PaymentVerificationError as exc:
            return self._callback_response(
                request,
                {
                    "success": False,
                    "error": str(exc),
                    "transaction_id": tx.transaction_id,
                },
                status.HTTP_400_BAD_REQUEST,
            )
        except PaymentGatewayError:
            # خطای موقت ارتباط: تراکنش را ناموفق نمی‌کنیم تا امکان تلاش دوباره باشد.
            return self._callback_response(
                request,
                {
                    "success": False,
                    "error": "تایید پرداخت از درگاه انجام نشد؛ لطفاً دوباره تلاش کنید.",
                    "transaction_id": tx.transaction_id,
                },
                status.HTTP_502_BAD_GATEWAY,
            )

        if not verification.get("verified"):
            with transaction.atomic():
                locked_tx = PaymentTransaction.objects.select_for_update().get(pk=tx.pk)
                if locked_tx.status == "pending":
                    locked_tx.status = "failed"
                    locked_tx.callback_data = safe_callback_data
                    locked_tx.error_message = verification.get(
                        "message", "پرداخت توسط درگاه تایید نشد."
                    )
                    locked_tx.save(
                        update_fields=["status", "callback_data", "error_message", "updated_at"]
                    )
                    fail_order_payment(
                        locked_tx.order,
                        status="failed",
                        reason="پرداخت توسط درگاه تایید نشد",
                    )
            return self._callback_response(
                request,
                {
                    "success": False,
                    "transaction_id": tx.transaction_id,
                    "status": "failed",
                    "order_number": tx.order.order_number,
                },
                status.HTTP_200_OK,
            )

        # تایید نهایی و تبدیل رزرو به فروش
        try:
            with transaction.atomic():
                locked_tx = (
                    PaymentTransaction.objects.select_for_update()
                    .select_related("order")
                    .get(pk=tx.pk)
                )
                if locked_tx.status != "pending":
                    return self._callback_response(
                        request,
                        {
                            "success": locked_tx.status == "successful",
                            "transaction_id": locked_tx.transaction_id,
                            "status": locked_tx.status,
                        },
                    )
                if locked_tx.amount != locked_tx.order.total_amount:
                    locked_tx.status = "failed"
                    locked_tx.error_message = "مبلغ تراکنش با مبلغ سفارش مطابقت ندارد."
                    locked_tx.callback_data = safe_callback_data
                    locked_tx.save(
                        update_fields=["status", "callback_data", "error_message", "updated_at"]
                    )
                    fail_order_payment(locked_tx.order, status="failed", reason="عدم تطابق مبلغ پرداخت")
                    return self._callback_response(
                        request,
                        {"success": False, "error": "مبلغ تراکنش نامعتبر است."},
                        status.HTTP_400_BAD_REQUEST,
                    )
                confirm_order_paid(locked_tx.order)
                locked_tx.status = "successful"
                verification_data = {
                    "code": verification.get("code"),
                    "ref_id": verification.get("ref_id"),
                    "card_pan": verification.get("card_pan"),
                }
                locked_tx.callback_data = {
                    **safe_callback_data,
                    "authority": locked_tx.reference_id,
                    "ref_id": verification.get("ref_id") or "",
                    "verification": verification_data,
                }
                locked_tx.error_message = ""
                locked_tx.save(
                    update_fields=[
                        "status",
                        "callback_data",
                        "error_message",
                        "updated_at",
                    ]
                )
        except InventoryError as exc:
            with transaction.atomic():
                locked_tx = (
                    PaymentTransaction.objects.select_for_update()
                    .select_related("order")
                    .get(pk=tx.pk)
                )
                if locked_tx.status == "pending":
                    # آزادسازی رزرو در تراکنش جداگانه (پس از rollback تراکنش تایید)
                    locked_order = Order.objects.select_for_update().get(pk=locked_tx.order_id)
                    if locked_order.inventory_state == "reserved":
                        from apps.orders.services import release_order_reservation
                        release_order_reservation(
                            locked_order,
                            payment_status="cancelled",
                            reason=str(exc) or "انقضای مهلت پرداخت",
                            cancel=True,
                        )
                    locked_tx.status = "failed"
                    locked_tx.error_message = str(exc)
                    locked_tx.callback_data = safe_callback_data
                    locked_tx.save(
                        update_fields=["status", "callback_data", "error_message", "updated_at"]
                    )
            return self._callback_response(
                request,
                {
                    "success": False,
                    "error": str(exc),
                    "transaction_id": tx.transaction_id,
                    "order_number": tx.order.order_number,
                },
                status.HTTP_409_CONFLICT,
            )

        return self._callback_response(
            request,
            {
                "success": True,
                "transaction_id": tx.transaction_id,
                "status": "successful",
                "order_number": tx.order.order_number,
            },
        )
