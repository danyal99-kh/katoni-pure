"""APIهای پرداخت کارت‌به‌کارت (مشتری، مهمان و مدیریت)."""

from datetime import datetime

from django.db.models import Count, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .card_services import (
    CardPaymentError,
    PAYMENT_STATUS_LABELS,
    approve_card_payment,
    authorize_order_customer,
    get_payment_queryset,
    reject_card_payment,
    serialize_card_info,
    serialize_card_payment,
    start_card_payment,
    submit_card_payment,
)
from .models import CardTransferPayment
from .storage import private_receipt_storage


def _error(exc):
    code = getattr(exc, "status_code", 400)
    return Response({"success": False, "error": str(getattr(exc, "message", exc))}, status=code)


def _client_error(message, code=400):
    return Response({"success": False, "error": message}, status=code)


def _payment_qs():
    return CardTransferPayment.objects.select_related(
        "order", "order__user", "order__discount", "user", "reviewed_by"
    ).prefetch_related(
        "order__items",
        "order__status_history",
        "order__status_history__changed_by",
        "status_history",
        "status_history__changed_by",
    )


def _parse_filter_datetime(value, label, *, end_of_day=False):
    if value in (None, ""):
        return None
    text = str(value).strip()
    d = parse_date(text)
    if d is not None:
        dt = datetime.combine(d, datetime.max.time() if end_of_day else datetime.min.time())
    else:
        dt = parse_datetime(text)
        if dt is None:
            raise CardPaymentError(f"فرمت تاریخ «{label}» نامعتبر است.", 400)
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def _receipt_response(payment):
    if not payment.has_receipt:
        return _client_error("برای این درخواست تصویر رسیدی ثبت نشده است.", 404)
    name = payment.receipt_image.name
    try:
        file_obj = private_receipt_storage.open(name, "rb")
    except Exception:
        return _client_error("فایل رسید یافت نشد.", 404)
    response = FileResponse(file_obj, content_type="image/jpeg")
    response["Content-Disposition"] = f'inline; filename="{payment.payment_code}.jpg"'
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store, max-age=0"
    response["Pragma"] = "no-cache"
    return response


class CardSettingsView(APIView):
    """اطلاعات عمومی کارت‌به‌کارت (فقط در صورت فعال بودن کامل توسط مدیر)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({"success": True, "card_payment": serialize_card_info()})


class CardPaymentStartView(APIView):
    """شروع/بازیابی درخواست پرداخت کارت‌به‌کارت برای سفارش."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "card_payment"
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def post(self, request):
        order_id = request.data.get("order_id")
        if order_id in (None, ""):
            order_id = request.query_params.get("order_id")
        if order_id not in (None, ""):
            try:
                order_id = int(order_id)
            except (TypeError, ValueError):
                return _client_error("شناسه سفارش نامعتبر است.")
        else:
            order_id = None
        if order_id is None and not str(
            request.data.get("order_number") or request.query_params.get("order_number") or ""
        ).strip():
            return _client_error("شناسه یا شماره سفارش الزامی است.")
        try:
            payment, created = start_card_payment(request, order_id=order_id)
        except CardPaymentError as exc:
            return _error(exc)
        payment = _payment_qs().get(pk=payment.pk)
        data = serialize_card_payment(payment, include_history=True)
        data["order_number"] = payment.order.order_number
        data["expected_amount"] = payment.order.total_amount
        return Response(
            {
                "success": True,
                "reused": not created,
                "card_payment": serialize_card_info(),
                "payment": data,
                "order_number": payment.order.order_number,
                "expected_amount": payment.order.total_amount,
                "message": "درخواست پرداخت کارت‌به‌کارت آماده ثبت رسید است.",
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CardPaymentListCreateView(APIView):
    """فهرست درخواست‌های پرداخت قابل دسترس مشتری/مهمان صاحب سفارش."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "card_payment"

    def get(self, request):
        order_id = request.query_params.get("order_id")
        order_number = str(request.query_params.get("order_number") or "").strip()
        requested_id = None
        if order_id not in (None, ""):
            try:
                requested_id = int(order_id)
            except (TypeError, ValueError):
                return _client_error("شناسه سفارش نامعتبر است.")

        qs = _payment_qs()
        user = getattr(request, "user", None)
        if getattr(user, "is_authenticated", False):
            if not requested_id and not order_number:
                qs = qs.filter(Q(user=user) | Q(order__user=user)).distinct()
            else:
                from apps.orders.models import Order

                order_qs = Order.objects.select_related("user").prefetch_related("items")
                if requested_id:
                    order = order_qs.filter(pk=requested_id).first()
                elif order_number:
                    order = order_qs.filter(order_number__iexact=order_number).first()
                if order is None or not authorize_order_customer(request, order):
                    return _client_error("سفارش یافت نشد.", 404)
                qs = qs.filter(order=order)
        else:
            from apps.orders.models import Order

            order = None
            order_qs = Order.objects.select_related("user").prefetch_related("items")
            if requested_id:
                order = order_qs.filter(pk=requested_id).first()
            elif order_number:
                order = order_qs.filter(order_number__iexact=order_number).first()
            else:
                return _client_error(
                    "برای مشاهده وضعیت پرداخت، شماره سفارش و مشخصات تأیید هویت الزامی است.",
                    403,
                )
            if order is None or not authorize_order_customer(request, order, allow_guest=True):
                return _client_error("سفارش یافت نشد.", 404)
            qs = qs.filter(order=order)

        status_filter = str(request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        qs = qs.order_by("-created_at", "-id")
        payments = [serialize_card_payment(p, include_history=True) for p in qs[:50]]
        return Response(
            {
                "success": True,
                "count": len(payments),
                "results": payments,
                "latest": payments[0] if payments else None,
            }
        )


class CardPaymentDetailView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "card_payment"

    def get(self, request, pk):
        payment = _payment_qs().filter(pk=pk).first()
        if payment is None or not authorize_order_customer(request, payment.order):
            return _client_error("درخواست پرداخت یافت نشد.", 404)
        return Response(
            {
                "success": True,
                "payment": serialize_card_payment(payment, include_history=True),
            }
        )


class CardPaymentSubmitView(APIView):
    """ثبت رسید، مبلغ واریزی، کد پیگیری و زمان واریز."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "card_payment"
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        try:
            payment, created = submit_card_payment(request, pk)
        except CardPaymentError as exc:
            return _error(exc)
        payment = _payment_qs().get(pk=payment.pk)
        data = serialize_card_payment(payment, include_history=True)
        data["order_number"] = payment.order.order_number
        mismatch = bool(payment.amount_mismatch)
        if created:
            message = (
                "رسید پرداخت ثبت شد و در انتظار بررسی مدیر است."
                if not mismatch
                else "رسید ثبت شد اما مبلغ واریزی با مبلغ سفارش تطابق ندارد؛ مدیر آن را بررسی می‌کند."
            )
        else:
            message = "رسید قبلاً ثبت شده و در انتظار بررسی مدیر است."
        return Response(
            {
                "success": True,
                "reused": not created,
                "payment": data,
                "order_number": payment.order.order_number,
                "status": payment.status,
                "status_label": PAYMENT_STATUS_LABELS.get(payment.status, payment.status),
                "amount_mismatch": mismatch,
                "message": message,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CardPaymentReceiptView(APIView):
    """دریافت امن تصویر رسید فقط برای صاحب سفارش یا مدیر."""

    permission_classes = [AllowAny]

    def get(self, request, pk):
        payment = _payment_qs().filter(pk=pk).first()
        if payment is None:
            return _client_error("درخواست پرداخت یافت نشد.", 404)
        user = getattr(request, "user", None)
        is_staff = bool(getattr(user, "is_authenticated", False) and getattr(user, "is_staff", False))
        if not is_staff and not authorize_order_customer(request, payment.order):
            return _client_error("درخواست پرداخت یافت نشد.", 404)
        return _receipt_response(payment)


# ---------------------------------------------------------------------------
# پنل مدیریت
# ---------------------------------------------------------------------------


class AdminCardPaymentListView(APIView):
    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request):
        qs = _payment_qs()
        status_filter = str(request.query_params.get("status") or "").strip()
        tab = str(request.query_params.get("tab") or "").strip()
        if not status_filter and tab and tab not in ("all", "awaiting"):
            status_filter = tab
        elif not status_filter and tab == "awaiting":
            status_filter = "awaiting_payment"
        if status_filter and status_filter not in dict(CardTransferPayment.STATUS_CHOICES):
            return _client_error("وضعیت فیلتر نامعتبر است.")

        search = str(
            request.query_params.get("q") or request.query_params.get("search") or ""
        ).strip()
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        mismatch = str(request.query_params.get("amount_mismatch") or "").strip().lower()
        try:
            page = max(int(request.query_params.get("page", 1)), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = int(request.query_params.get("page_size", 20))
        except (TypeError, ValueError):
            page_size = 20
        page_size = min(max(page_size, 1), 100)

        base = qs
        try:
            if search:
                base = base.filter(
                    Q(payment_code__icontains=search)
                    | Q(tracking_code__icontains=search)
                    | Q(order__order_number__icontains=search)
                    | Q(order__guest_name__icontains=search)
                    | Q(order__guest_mobile__icontains=search)
                    | Q(user__mobile__icontains=search)
                    | Q(user__first_name__icontains=search)
                    | Q(user__last_name__icontains=search)
                )
            if date_from:
                base = base.filter(
                    created_at__gte=_parse_filter_datetime(date_from, "از تاریخ")
                )
            if date_to:
                base = base.filter(
                    created_at__lte=_parse_filter_datetime(date_to, "تا تاریخ", end_of_day=True)
                )
            if mismatch in ("1", "true", "yes"):
                base = base.filter(amount_mismatch=True)
            elif mismatch in ("0", "false", "no"):
                base = base.filter(amount_mismatch=False)
        except CardPaymentError as exc:
            return _error(exc)
        except ValueError as exc:
            return _client_error(str(exc))

        counts = {key: 0 for key, _ in CardTransferPayment.STATUS_CHOICES}
        for row in base.values("status").annotate(total=Count("id")):
            counts[row["status"]] = row["total"]
        total_all = base.count()

        filtered = base
        if status_filter:
            filtered = filtered.filter(status=status_filter)
        filtered = filtered.order_by("-created_at", "-id")
        total = filtered.count()
        start = (page - 1) * page_size
        end = start + page_size
        results = [
            serialize_card_payment(payment, admin=True, include_history=False)
            for payment in filtered[start:end]
        ]
        return Response(
            {
                "success": True,
                "count": total,
                "total_all": total_all,
                "page": page,
                "page_size": page_size,
                "next": f"?page={page + 1}" if end < total else None,
                "previous": f"?page={page - 1}" if page > 1 else None,
                "tab_counts": {
                    "all": total_all,
                    "pending_review": counts.get("pending_review", 0),
                    "approved": counts.get("approved", 0),
                    "rejected": counts.get("rejected", 0),
                    "awaiting_payment": counts.get("awaiting_payment", 0),
                    "cancelled": counts.get("cancelled", 0),
                },
                "results": results,
            }
        )


class AdminCardPaymentDetailView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        payment = _payment_qs().filter(pk=pk).first()
        if payment is None:
            return _client_error("درخواست پرداخت یافت نشد.", 404)
        return Response(
            {
                "success": True,
                "result": serialize_card_payment(payment, admin=True, include_history=True),
            }
        )


class AdminCardPaymentApproveView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        note = str(request.data.get("note") or "").strip()
        try:
            payment, changed = approve_card_payment(
                request.user, pk, note=note, request=request
            )
        except CardPaymentError as exc:
            return _error(exc)
        payment = _payment_qs().filter(pk=payment.pk).first()
        return Response(
            {
                "success": True,
                "changed": bool(changed),
                "result": serialize_card_payment(payment, admin=True, include_history=True),
                "message": "پرداخت تایید شد و سفارش وارد مراحل پردازش شد."
                if changed
                else "این پرداخت قبلاً تایید شده است.",
            }
        )


class AdminCardPaymentRejectView(APIView):
    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def post(self, request, pk):
        reason = str(request.data.get("reason") or "").strip()
        if not reason:
            return _client_error("وارد کردن دلیل رد رسید الزامی است.")
        try:
            payment, changed = reject_card_payment(
                request.user, pk, reason=reason, request=request
            )
        except CardPaymentError as exc:
            return _error(exc)
        payment = _payment_qs().filter(pk=payment.pk).first()
        return Response(
            {
                "success": True,
                "changed": bool(changed),
                "result": serialize_card_payment(payment, admin=True, include_history=True),
                "message": "رسید پرداخت رد شد و مشتری می‌تواند رسید جدید ارسال کند."
                if changed
                else "این درخواست قبلاً رد شده است.",
            }
        )


class AdminCardPaymentReceiptView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        payment = _payment_qs().filter(pk=pk).first()
        if payment is None:
            return _client_error("درخواست پرداخت یافت نشد.", 404)
        return _receipt_response(payment)
