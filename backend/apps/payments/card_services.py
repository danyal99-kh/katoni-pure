"""منطق امن و اتمیک پرداخت کارت‌به‌کارت KATONI PURE.

قواعد:
- وضعیت‌ها فقط از این سرویس‌ها تغییر می‌کنند.
- ثبت رسید هرگز سفارش را «پرداخت‌شده» نمی‌کند؛ فقط تایید مدیر این کار را
  از طریق confirm_order_paid انجام می‌دهد.
- عملیات تایید/رد با قفل ردیف و تراکنش اتمیک انجام می‌شوند و idempotent هستند.
"""

import hmac
import re
from datetime import date, datetime, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from apps.core.models import AuditLog, CustomerNotification, StoreSetting
from apps.orders.models import Order
from apps.orders.presentation import STATUS_LABELS
from apps.orders.services import (
    InventoryError,
    confirm_order_paid,
    record_order_status,
    release_order_reservation,
)
from .models import (
    CardTransferPayment,
    CardTransferPaymentStatusHistory,
    PaymentTransaction,
    receipt_upload_path,
)
from .receipts import (
    ReceiptValidationError,
    normalize_persian_digits,
    parse_amount,
    validate_and_reencode_receipt,
)
from .storage import private_receipt_storage


class CardPaymentError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


PAYMENT_STATUS_LABELS = {
    key: label for key, label in CardTransferPayment.STATUS_CHOICES
}
ORDER_PAYMENT_STATUS_LABELS = {
    "pending": "در انتظار پرداخت",
    "successful": "پرداخت موفق",
    "failed": "ناموفق",
    "cancelled": "لغوشده یا ناموفق",
    "refunded": "بازپرداخت‌شده",
}
ORDER_STATUS_LABELS = {**STATUS_LABELS}
MOBILE_SEPARATORS = re.compile(r"[\s\-]")
DIGITS_TRANSLATION = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
    "01234567890123456789",
)


def normalize_mobile(value):
    text = str(value or "").strip().translate(DIGITS_TRANSLATION)
    text = MOBILE_SEPARATORS.sub("", text)
    if text.startswith("+98"):
        text = "0" + text[3:]
    elif text.startswith("0098"):
        text = "0" + text[4:]
    elif text.startswith("98") and len(text) == 12:
        text = "0" + text[2:]
    return text


def normalize_digits(value):
    return str(value or "").translate(DIGITS_TRANSLATION)


def _iso(value):
    return value.isoformat() if value else None


def _client_ip(request):
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        candidate = forwarded.split(",")[0].strip()
        if candidate:
            return candidate[:64]
    return (request.META.get("REMOTE_ADDR") or "").strip()[:64] or None


def log_audit(request, action, *, user=None, target=None, details=None):
    try:
        actor = user if user is not None else getattr(getattr(request, "user", None), "is_authenticated", False) and request.user or None
        AuditLog.objects.create(
            user=actor,
            action=action,
            target_model=target.__class__.__name__ if target is not None else "",
            target_id=getattr(target, "pk", None),
            details=details or None,
            ip_address=_client_ip(request),
        )
    except Exception:
        # ثبت لاگ نباید عملیات اصلی را متوقف کند.
        pass


def add_payment_status_history(payment, from_status, to_status, *, note="", changed_by=None):
    return CardTransferPaymentStatusHistory.objects.create(
        payment=payment,
        from_status=from_status or "",
        to_status=to_status,
        note=str(note or "")[:500],
        changed_by=changed_by if getattr(changed_by, "is_authenticated", False) else None,
    )


def notify_customer(order, *, kind, title, message, metadata=None):
    if not order.user_id:
        return None
    return CustomerNotification.objects.create(
        user_id=order.user_id,
        order=order,
        kind=kind,
        title=str(title)[:160],
        message=str(message),
        metadata=metadata or None,
    )


def serialize_card_info(setting=None):
    setting = setting or StoreSetting.load()
    available = setting.card_payment_available()
    return {
        "enabled": available,
        "account_name": str(setting.card_payment_account_name or "").strip() if available else "",
        "bank_name": str(setting.card_payment_bank_name or "").strip() if available else "",
        "card_number": normalize_digits(setting.card_payment_card_number).strip() if available else "",
        "instructions": str(setting.card_payment_instructions or "").strip() if available else "",
    }


def _order_payload(order, *, include_internal=False):
    data = {
        "id": order.id,
        "order_number": order.order_number,
        "status": order.status,
        "status_label": ORDER_STATUS_LABELS.get(order.status, order.status),
        "payment_status": order.payment_status,
        "payment_status_label": ORDER_PAYMENT_STATUS_LABELS.get(
            order.payment_status, order.payment_status
        ),
        "inventory_state": order.inventory_state,
        "total_amount": order.total_amount,
        "subtotal": order.subtotal,
        "shipping_cost": order.shipping_cost,
        "discount_amount": order.discount_amount,
        "guest_name": order.guest_name,
        "guest_mobile": order.guest_mobile,
        "guest_province": order.guest_province,
        "guest_city": order.guest_city,
        "created_at": _iso(order.created_at),
        "paid_at": _iso(order.paid_at),
        "items": [
            {
                "id": item.id,
                "product_name_snapshot": item.product_name_snapshot,
                "color": item.color,
                "size": item.size,
                "quantity": item.quantity,
                "unit_price": item.unit_price,
                "total_price": item.total_price,
            }
            for item in order.items.all()
        ],
    }
    if include_internal:
        data.update(
            {
                "guest_address": order.guest_address,
                "guest_postal_code": order.guest_postal_code,
                "cancellation_reason": order.cancellation_reason,
                "admin_note": order.admin_note,
                "user_mobile": order.user.mobile if order.user_id and order.user else None,
                "user_name": order.user.get_full_name()
                if order.user_id and order.user
                else None,
                "user_email": order.user.email if order.user_id and order.user else None,
            }
        )
    return data


def serialize_card_payment(payment, *, admin=False, include_history=False):
    order = payment.order
    user = payment.user
    customer_name = (
        order.guest_name
        or (user.get_full_name() if user else "")
        or (f"کاربر {user.mobile}" if user else "مشتری")
    )
    customer_mobile = order.guest_mobile or (user.mobile if user else "")
    data = {
        "id": payment.id,
        "payment_code": payment.payment_code,
        "status": payment.status,
        "status_label": PAYMENT_STATUS_LABELS.get(payment.status, payment.status),
        "expected_amount": payment.expected_amount,
        "paid_amount": payment.paid_amount,
        "amount_mismatch": bool(payment.amount_mismatch),
        "tracking_code": payment.tracking_code,
        "paid_at": _iso(payment.paid_at),
        "submitted_at": _iso(payment.submitted_at),
        "rejection_reason": payment.rejection_reason,
        "reviewed_at": _iso(payment.reviewed_at),
        "reviewed_by_name": payment.reviewed_by.get_full_name()
        if payment.reviewed_by_id and payment.reviewed_by
        else None,
        "has_receipt": payment.has_receipt,
        "is_active": payment.is_active,
        "customer_name": customer_name,
        "customer_mobile": customer_mobile,
        "customer_type": "user" if order.user_id else "guest",
        "order": _order_payload(order, include_internal=admin),
        "created_at": _iso(payment.created_at),
        "updated_at": _iso(payment.updated_at),
    }
    if admin:
        data["reviewed_by_mobile"] = (
            payment.reviewed_by.mobile if payment.reviewed_by_id and payment.reviewed_by else None
        )
        data["user_id"] = payment.user_id
        data["order_id"] = order.id
        data["order_number"] = order.order_number
        if include_history:
            data["status_history"] = [
                {
                    "id": row.id,
                    "from_status": row.from_status,
                    "from_status_label": PAYMENT_STATUS_LABELS.get(
                        row.from_status, row.from_status
                    )
                    if row.from_status
                    else "",
                    "to_status": row.to_status,
                    "to_status_label": PAYMENT_STATUS_LABELS.get(
                        row.to_status, row.to_status
                    ),
                    "note": row.note,
                    "changed_by_name": row.changed_by.get_full_name()
                    if row.changed_by_id and row.changed_by
                    else None,
                    "created_at": _iso(row.created_at),
                }
                for row in payment.status_history.all()
            ]
    elif include_history:
        data["status_history"] = [
            {
                "id": row.id,
                "from_status": row.from_status,
                "from_status_label": PAYMENT_STATUS_LABELS.get(
                    row.from_status, row.from_status
                )
                if row.from_status
                else "",
                "to_status": row.to_status,
                "to_status_label": PAYMENT_STATUS_LABELS.get(row.to_status, row.to_status),
                "note": row.note,
                "created_at": _iso(row.created_at),
            }
            for row in payment.status_history.all()
        ]
    return data


def _get_request_value(request, keys, *, sources=("data", "query", "headers")):
    for source in sources:
        if source == "data":
            container = getattr(request, "data", None)
        elif source == "query":
            container = getattr(request, "query_params", None)
        else:
            container = getattr(request, "headers", None)
        if container is None:
            continue
        for key in keys:
            try:
                value = container.get(key)
            except Exception:
                value = None
            if value:
                return str(value)
    return ""


def authorize_order_customer(request, order, *, allow_guest=True):
    """فقط صاحب سفارش (کاربر واردشده یا مهمان با مدرک معتبر) دسترسی دارد."""
    user = getattr(request, "user", None)
    is_authenticated = bool(getattr(user, "is_authenticated", False))
    if is_authenticated:
        if getattr(user, "is_staff", False):
            return True
        return order.user_id is not None and order.user_id == user.id

    if not allow_guest or order.user_id is not None:
        return False

    token = _get_request_value(
        request,
        ("guest_token", "guestToken", "x-guest-token", "X-Guest-Token"),
        sources=("data", "query", "headers"),
    ).strip()
    if token and order.guest_token and hmac.compare_digest(token, order.guest_token):
        return True

    order_number = _get_request_value(
        request,
        ("order_number", "orderNumber", "x-order-number", "X-Order-Number"),
        sources=("data", "query", "headers"),
    ).strip()
    mobile_raw = _get_request_value(
        request,
        ("mobile", "guest_mobile", "x-guest-mobile", "X-Guest-Mobile"),
        sources=("data", "query", "headers"),
    )
    mobile = normalize_mobile(mobile_raw)
    if (
        order_number
        and mobile
        and order.order_number.lower() == order_number.lower()
        and order.guest_mobile
        and mobile == normalize_mobile(order.guest_mobile)
    ):
        return True
    return False


def _parse_paid_at(value):
    text = normalize_digits(str(value or "").strip())
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = parse_datetime(text)
    if parsed is None:
        parsed_date = parse_date(text)
        if parsed_date is not None:
            parsed = datetime.combine(parsed_date, datetime.min.time())
    if parsed is None:
        raise CardPaymentError("فرمت تاریخ و ساعت واریز نامعتبر است.", 400)
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
    now = timezone.now()
    if parsed > now + timedelta(minutes=10):
        raise CardPaymentError("تاریخ و ساعت واریز نمی‌تواند در آینده باشد.", 400)
    if parsed < now - timedelta(days=180):
        raise CardPaymentError("تاریخ و ساعت واریز معتبر نیست.", 400)
    return parsed


def _clean_tracking_code(value):
    text = normalize_digits(str(value or "")).strip()
    text = re.sub(r"[\x00-\x1f\x7f]+", "", text)
    text = re.sub(r"\s+", " ", text)
    if len(text) > 100:
        raise CardPaymentError("کد پیگیری یا شماره مرجع حداکثر ۱۰۰ کاراکتر است.", 400)
    return text


def _get_accessible_order(request, *, order_id=None):
    order_qs = Order.objects.select_related("user").prefetch_related("items")
    order = None
    if order_id is not None:
        order = order_qs.filter(pk=order_id).first()
    else:
        order_number = _get_request_value(
            request,
            ("order_number", "orderNumber", "x-order-number", "X-Order-Number"),
            sources=("data", "query", "headers"),
        ).strip()
        if order_number:
            order = order_qs.filter(order_number__iexact=order_number).first()
    if order is None:
        raise CardPaymentError("سفارش یافت نشد.", 404)
    if not authorize_order_customer(request, order):
        raise CardPaymentError("سفارش یافت نشد.", 404)
    return order


def _cancel_other_open_transactions(order, reason):
    PaymentTransaction.objects.filter(order=order, status="pending").update(
        status="cancelled",
        error_message=reason,
        updated_at=timezone.now(),
    )


def cancel_awaiting_card_payments(order, *, reason="", changed_by=None):
    """لغو درخواست‌های کارت‌به‌کارتِ در انتظار پرداخت (مثلاً هنگام تغییر روش پرداخت)."""
    active = list(
        CardTransferPayment.objects.select_for_update()
        .filter(order=order, status=CardTransferPayment.STATUS_AWAITING_PAYMENT)
    )
    for payment in active:
        payment.status = CardTransferPayment.STATUS_CANCELLED
        payment.save(update_fields=["status", "updated_at"])
        add_payment_status_history(
            payment,
            CardTransferPayment.STATUS_AWAITING_PAYMENT,
            CardTransferPayment.STATUS_CANCELLED,
            note=reason or "لغو درخواست کارت‌به‌کارت",
            changed_by=changed_by,
        )
    return len(active)


def start_card_payment(request, *, order_id=None):
    setting = StoreSetting.load()
    if not setting.card_payment_available():
        raise CardPaymentError(
            "پرداخت کارت‌به‌کارت در حال حاضر توسط مدیر فعال نشده یا کامل پیکربندی نشده است.",
            400,
        )

    order = _get_accessible_order(request, order_id=order_id)
    try:
        with transaction.atomic():
            locked_order = (
                Order.objects.select_for_update()
                .select_related("user")
                .get(pk=order.pk)
            )
            # بررسی مجدد مالکیت پس از قفل برای جلوگیری از تغییر هم‌زمان.
            if not authorize_order_customer(request, locked_order):
                raise CardPaymentError("سفارش یافت نشد.", 404)
            if (
                locked_order.payment_status == "successful"
                or locked_order.inventory_state == "sold"
            ):
                raise CardPaymentError("این سفارش قبلاً پرداخت شده است.", 400)
            if (
                locked_order.status != "awaiting_payment"
                or locked_order.payment_status != "pending"
                or locked_order.inventory_state != "reserved"
            ):
                raise CardPaymentError(
                    "این سفارش در وضعیت قابل پرداخت کارت‌به‌کارت نیست.", 400
                )
            now = timezone.now()
            if (
                locked_order.reservation_expires_at
                and locked_order.reservation_expires_at <= now
            ):
                release_order_reservation(
                    locked_order,
                    payment_status="cancelled",
                    reason="انقضای مهلت پرداخت",
                    cancel=True,
                    changed_by=None,
                )
                raise CardPaymentError(
                    "مهلت پرداخت این سفارش به پایان رسیده است.", 400
                )

            existing = (
                CardTransferPayment.objects.select_for_update()
                .filter(
                    order=locked_order,
                    status__in=CardTransferPayment.ACTIVE_STATUSES,
                )
                .order_by("-created_at")
                .first()
            )
            if existing is not None:
                if existing.status == CardTransferPayment.STATUS_APPROVED:
                    raise CardPaymentError("پرداخت این سفارش قبلاً تایید شده است.", 400)
                return existing, False

            # درخواست‌های در انتظار پرداخت قبلی (مثلاً رد شده) نباید فعال بمانند.
            expected = int(locked_order.total_amount or 0)
            if expected <= 0:
                raise CardPaymentError("مبلغ سفارش برای پرداخت معتبر نیست.", 400)

            _cancel_other_open_transactions(
                locked_order,
                "روش پرداخت به کارت‌به‌کارت تغییر کرد.",
            )

            actor = request.user if getattr(request.user, "is_authenticated", False) else None
            try:
                payment = CardTransferPayment.objects.create(
                    order=locked_order,
                    user=locked_order.user if locked_order.user_id else None,
                    status=CardTransferPayment.STATUS_AWAITING_PAYMENT,
                    expected_amount=expected,
                )
            except IntegrityError:
                payment = (
                    CardTransferPayment.objects.select_for_update()
                    .filter(
                        order=locked_order,
                        status__in=CardTransferPayment.ACTIVE_STATUSES,
                    )
                    .order_by("-created_at")
                    .first()
                )
                if payment is None:
                    raise
                if payment.status == CardTransferPayment.STATUS_APPROVED:
                    raise CardPaymentError("پرداخت این سفارش قبلاً تایید شده است.", 400)
                return payment, False

            add_payment_status_history(
                payment,
                "",
                CardTransferPayment.STATUS_AWAITING_PAYMENT,
                note="ایجاد درخواست پرداخت کارت‌به‌کارت",
                changed_by=actor,
            )
            log_audit(
                request,
                "card_payment_started",
                user=actor,
                target=payment,
                details={
                    "order_number": locked_order.order_number,
                    "expected_amount": expected,
                },
            )
            return payment, True
    except IntegrityError:
        payment = (
            CardTransferPayment.objects.filter(
                order=order,
                status__in=CardTransferPayment.ACTIVE_STATUSES,
            )
            .order_by("-created_at")
            .first()
        )
        if payment is None:
            raise CardPaymentError("ثبت درخواست پرداخت انجام نشد؛ لطفاً دوباره تلاش کنید.", 409)
        return payment, False


def submit_card_payment(request, payment_id):
    payment = (
        CardTransferPayment.objects.select_related("order", "user")
        .filter(pk=payment_id)
        .first()
    )
    if payment is None or not authorize_order_customer(request, payment.order):
        raise CardPaymentError("درخواست پرداخت یافت نشد.", 404)

    # درخواست‌های قبلاً ارسال‌شده دوباره پردازش نمی‌شوند (idempotent).
    if payment.status == CardTransferPayment.STATUS_PENDING_REVIEW:
        return payment, False
    if payment.status == CardTransferPayment.STATUS_APPROVED:
        raise CardPaymentError("این پرداخت قبلاً تایید شده است.", 409)
    if payment.status == CardTransferPayment.STATUS_REJECTED:
        raise CardPaymentError(
            "این درخواست رد شده است؛ لطفاً درخواست جدید ثبت و رسید صحیح را ارسال کنید.",
            409,
        )
    if payment.status == CardTransferPayment.STATUS_CANCELLED:
        raise CardPaymentError("این درخواست لغو شده است.", 409)
    if payment.status != CardTransferPayment.STATUS_AWAITING_PAYMENT:
        raise CardPaymentError("وضعیت درخواست پرداخت نامعتبر است.", 400)

    data = request.data
    files = request.FILES if getattr(request, "FILES", None) else getattr(request, "data", {})
    if hasattr(data, "get") and data.get("receipt") is not None and not files.get("receipt"):
        # برخی کلاینت‌ها فایل را داخل request.data می‌فرستند.
        files = data

    try:
        paid_amount = parse_amount(data.get("paid_amount"), "مبلغ واریز شده")
        tracking_code = _clean_tracking_code(data.get("tracking_code"))
        customer_paid_at = _parse_paid_at(data.get("paid_at") or data.get("payment_date"))
        receipt_file = files.get("receipt") or files.get("receipt_image")
        if receipt_file is None:
            raise CardPaymentError("بارگذاری تصویر رسید الزامی است.", 400)
        processed = validate_and_reencode_receipt(receipt_file)
    except ReceiptValidationError as exc:
        raise CardPaymentError(str(exc), 400)

    saved_name = None
    committed = False
    try:
        saved_name = private_receipt_storage.save(
            receipt_upload_path(None, "receipt.jpg"),
            ContentFileFactory(processed.content),
        )
        with transaction.atomic():
            locked_payment = (
                CardTransferPayment.objects.select_for_update()
                .select_related("order", "user")
                .get(pk=payment.pk)
            )
            locked_order = Order.objects.select_for_update().get(
                pk=locked_payment.order_id
            )

            if locked_payment.status == CardTransferPayment.STATUS_PENDING_REVIEW:
                # درخواست هم‌زمان دیگری زودتر ثبت شده است.
                private_receipt_storage.delete(saved_name)
                saved_name = None
                return locked_payment, False
            if locked_payment.status != CardTransferPayment.STATUS_AWAITING_PAYMENT:
                raise CardPaymentError(
                    "وضعیت درخواست پرداخت برای ثبت رسید معتبر نیست.", 409
                )
            if (
                locked_order.payment_status == "successful"
                or locked_order.inventory_state == "sold"
            ):
                raise CardPaymentError("این سفارش قبلاً پرداخت شده است.", 400)
            if (
                locked_order.status != "awaiting_payment"
                or locked_order.payment_status != "pending"
                or locked_order.inventory_state != "reserved"
            ):
                raise CardPaymentError(
                    "این سفارش در وضعیت قابل پرداخت کارت‌به‌کارت نیست.", 400
                )
            now = timezone.now()
            if (
                locked_order.reservation_expires_at
                and locked_order.reservation_expires_at <= now
            ):
                release_order_reservation(
                    locked_order,
                    payment_status="cancelled",
                    reason="انقضای مهلت پرداخت",
                    cancel=True,
                    changed_by=None,
                )
                raise CardPaymentError(
                    "مهلت پرداخت این سفارش به پایان رسیده است.", 400
                )

            # مبلغ مورد انتظار همیشه از سفارش واقعی در دیتابیس محاسبه می‌شود.
            expected_amount = int(locked_order.total_amount or 0)
            if expected_amount <= 0:
                raise CardPaymentError("مبلغ سفارش معتبر نیست.", 400)
            mismatch = paid_amount != expected_amount

            locked_payment.expected_amount = expected_amount
            locked_payment.paid_amount = paid_amount
            locked_payment.amount_mismatch = mismatch
            locked_payment.tracking_code = tracking_code
            locked_payment.paid_at = customer_paid_at
            locked_payment.receipt_image.name = saved_name
            locked_payment.receipt_width = processed.width
            locked_payment.receipt_height = processed.height
            locked_payment.submitted_at = now
            locked_payment.status = CardTransferPayment.STATUS_PENDING_REVIEW
            locked_payment.save(
                update_fields=[
                    "expected_amount",
                    "paid_amount",
                    "amount_mismatch",
                    "tracking_code",
                    "paid_at",
                    "receipt_image",
                    "receipt_width",
                    "receipt_height",
                    "submitted_at",
                    "status",
                    "updated_at",
                ]
            )
            # تا بررسی مدیر، رزرو موجودی منقضی نمی‌شود.
            locked_order.reservation_expires_at = None
            locked_order.save(
                update_fields=["reservation_expires_at", "updated_at"]
            )

            add_payment_status_history(
                locked_payment,
                CardTransferPayment.STATUS_AWAITING_PAYMENT,
                CardTransferPayment.STATUS_PENDING_REVIEW,
                note=(
                    "رسید پرداخت ارسال شد"
                    + (" (مبلغ واریزی با مبلغ سفارش تطابق ندارد)" if mismatch else "")
                ),
                changed_by=request.user
                if getattr(request.user, "is_authenticated", False)
                else None,
            )
            record_order_status(
                locked_order,
                locked_order.status,
                locked_order.status,
                note=(
                    "رسید پرداخت کارت‌به‌کارت ارسال شد و در انتظار بررسی مدیر است"
                    + (" — مبلغ واریزی نامطابق" if mismatch else "")
                ),
                changed_by=request.user
                if getattr(request.user, "is_authenticated", False)
                else None,
            )
            notify_customer(
                locked_order,
                kind="card_payment_submitted",
                title="رسید پرداخت شما ثبت شد",
                message=(
                    f"رسید پرداخت کارت‌به‌کارت سفارش {locked_order.order_number} "
                    "با موفقیت ثبت شد و پس از بررسی مدیر، نتیجه به شما اطلاع داده می‌شود."
                ),
                metadata={
                    "payment_id": locked_payment.id,
                    "payment_code": locked_payment.payment_code,
                    "order_number": locked_order.order_number,
                    "paid_amount": paid_amount,
                    "expected_amount": expected_amount,
                    "amount_mismatch": mismatch,
                },
            )
            log_audit(
                request,
                "card_payment_submitted",
                user=request.user
                if getattr(request.user, "is_authenticated", False)
                else None,
                target=locked_payment,
                details={
                    "order_number": locked_order.order_number,
                    "expected_amount": expected_amount,
                    "paid_amount": paid_amount,
                    "amount_mismatch": mismatch,
                    "tracking_code": tracking_code,
                },
            )
            committed = True
            return locked_payment, True
    except Exception:
        if saved_name and not committed:
            try:
                private_receipt_storage.delete(saved_name)
            except Exception:
                pass
        raise


def ContentFileFactory(content):
    from django.core.files.base import ContentFile

    return ContentFile(content, name="receipt.jpg")


def approve_card_payment(admin_user, payment_id, *, note="", request=None):
    note = str(note or "").strip()[:500]
    try:
        with transaction.atomic():
            payment = (
                CardTransferPayment.objects.select_for_update()
                .select_related("order", "user")
                .filter(pk=payment_id)
                .first()
            )
            if payment is None:
                raise CardPaymentError("درخواست پرداخت یافت نشد.", 404)
            if payment.status == CardTransferPayment.STATUS_APPROVED:
                return payment, False
            if payment.status != CardTransferPayment.STATUS_PENDING_REVIEW:
                raise CardPaymentError(
                    "فقط درخواست‌های در انتظار بررسی قابل تایید هستند.", 400
                )

            order = Order.objects.select_for_update().get(pk=payment.order_id)
            if order.status == "cancelled":
                raise CardPaymentError("سفارش لغو شده و قابل تایید پرداخت نیست.", 409)
            if order.payment_status == "successful" and order.inventory_state == "sold":
                raise CardPaymentError("این سفارش قبلاً از روش دیگری پرداخت شده است.", 409)
            if order.payment_status == "successful":
                raise CardPaymentError("این سفارش قبلاً پرداخت شده است.", 409)
            try:
                order = confirm_order_paid(order)
            except InventoryError as exc:
                raise CardPaymentError(
                    str(exc) or "تایید پرداخت به دلیل وضعیت موجودی/سفارش ممکن نیست.", 409
                )

            # تراکنش‌های آنلاین معلق دیگر نباید موفق شوند.
            _cancel_other_open_transactions(
                order, "پرداخت کارت‌به‌کارت توسط مدیر تایید شد."
            )

            now = timezone.now()
            payment.status = CardTransferPayment.STATUS_APPROVED
            payment.reviewed_by = admin_user
            payment.reviewed_at = now
            payment.rejection_reason = ""
            payment.save(
                update_fields=[
                    "status",
                    "reviewed_by",
                    "reviewed_at",
                    "rejection_reason",
                    "updated_at",
                ]
            )
            add_payment_status_history(
                payment,
                CardTransferPayment.STATUS_PENDING_REVIEW,
                CardTransferPayment.STATUS_APPROVED,
                note=note or "تایید پرداخت کارت‌به‌کارت توسط مدیر",
                changed_by=admin_user,
            )
            record_order_status(
                order,
                order.status,
                order.status,
                note=(
                    "تایید پرداخت کارت‌به‌کارت توسط مدیر"
                    + (f": {note}" if note else "")
                ),
                changed_by=admin_user,
            )
            paid_text = int(payment.paid_amount or payment.expected_amount or 0)
            notify_customer(
                order,
                kind="card_payment_approved",
                title="پرداخت کارت‌به‌کارت شما تایید شد",
                message=(
                    f"پرداخت سفارش {order.order_number} به مبلغ "
                    f"{paid_text:,} تومان تایید شد و سفارش وارد مراحل پردازش شد."
                ),
                metadata={
                    "payment_id": payment.id,
                    "payment_code": payment.payment_code,
                    "order_number": order.order_number,
                    "status": payment.status,
                },
            )
            log_audit(
                request,
                "card_payment_approved",
                user=admin_user,
                target=payment,
                details={
                    "order_number": order.order_number,
                    "paid_amount": payment.paid_amount,
                    "amount_mismatch": payment.amount_mismatch,
                    "note": note,
                },
            )
            return payment, True
    except CardPaymentError:
        raise


def reject_card_payment(admin_user, payment_id, *, reason="", request=None):
    reason = str(reason or "").strip()
    if not reason:
        raise CardPaymentError("وارد کردن دلیل رد رسید الزامی است.", 400)
    if len(reason) > 1000:
        raise CardPaymentError("دلیل رد حداکثر می‌تواند ۱۰۰۰ کاراکتر باشد.", 400)
    try:
        with transaction.atomic():
            payment = (
                CardTransferPayment.objects.select_for_update()
                .select_related("order", "user")
                .filter(pk=payment_id)
                .first()
            )
            if payment is None:
                raise CardPaymentError("درخواست پرداخت یافت نشد.", 404)
            if payment.status == CardTransferPayment.STATUS_REJECTED:
                return payment, False
            if payment.status != CardTransferPayment.STATUS_PENDING_REVIEW:
                raise CardPaymentError(
                    "فقط درخواست‌های در انتظار بررسی قابل رد هستند.", 400
                )

            order = Order.objects.select_for_update().get(pk=payment.order_id)
            now = timezone.now()
            payment.status = CardTransferPayment.STATUS_REJECTED
            payment.rejection_reason = reason
            payment.reviewed_by = admin_user
            payment.reviewed_at = now
            payment.save(
                update_fields=[
                    "status",
                    "rejection_reason",
                    "reviewed_by",
                    "reviewed_at",
                    "updated_at",
                ]
            )
            add_payment_status_history(
                payment,
                CardTransferPayment.STATUS_PENDING_REVIEW,
                CardTransferPayment.STATUS_REJECTED,
                note=reason,
                changed_by=admin_user,
            )

            if order.status != "cancelled" and order.payment_status != "successful":
                # بازگرداندن سفارش به وضعیت در انتظار پرداخت برای ارسال رسید مجدد.
                if (
                    order.status != "awaiting_payment"
                    or order.payment_status != "pending"
                ):
                    order.status = "awaiting_payment"
                    order.payment_status = "pending"
                if order.inventory_state == "reserved":
                    order.reservation_expires_at = now + timedelta(hours=24)
                order.save(
                    update_fields=[
                        "status",
                        "payment_status",
                        "reservation_expires_at",
                        "updated_at",
                    ]
                )
                record_order_status(
                    order,
                    order.status,
                    order.status,
                    note=f"رسید پرداخت کارت‌به‌کارت رد شد: {reason}",
                    changed_by=admin_user,
                )

            notify_customer(
                order,
                kind="card_payment_rejected",
                title="رسید پرداخت کارت‌به‌کارت شما رد شد",
                message=(
                    f"رسید پرداخت سفارش {order.order_number} رد شد. دلیل: {reason}. "
                    "لطفاً رسید صحیح را دوباره ارسال کنید."
                ),
                metadata={
                    "payment_id": payment.id,
                    "payment_code": payment.payment_code,
                    "order_number": order.order_number,
                    "reason": reason,
                    "status": payment.status,
                },
            )
            log_audit(
                request,
                "card_payment_rejected",
                user=admin_user,
                target=payment,
                details={
                    "order_number": order.order_number,
                    "reason": reason,
                },
            )
            return payment, True
    except CardPaymentError:
        raise


def get_payment_queryset():
    return CardTransferPayment.objects.select_related(
        "order", "order__user", "user", "reviewed_by"
    ).prefetch_related("order__items", "status_history", "status_history__changed_by")
