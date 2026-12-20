"""
سرویس‌های اتمیک چرخه عمر سفارش و موجودی KATONI PURE.

قواعد کلیدی:
- رزرو موجودی هنگام ایجاد سفارش انجام می‌شود و تا زمان پرداخت معتبر می‌ماند.
- موجودی فقط پس از تایید پرداخت (confirm_sale) به فروش قطعی تبدیل می‌شود.
- در صورت شکست پرداخت، لغو سفارش یا انقضای مهلت، رزرو آزاد می‌شود.
- تمام تغییرهای وضعیت با قفل ردیف و به صورت idempotent انجام می‌شوند.
"""

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.catalog.models import ProductVariant
from apps.discounts.models import DiscountCode
from .models import Order, OrderStatusHistory


class InventoryError(Exception):
    """خطای موجودی در زمان تبدیل رزرو به فروش."""


def record_order_status(order, from_status, to_status, note="", changed_by=None):
    """ثبت رویداد در تاریخچه تغییر وضعیت سفارش (بدون حذف یا بازنویسی سوابق)."""
    if not to_status:
        return None
    return OrderStatusHistory.objects.create(
        order=order,
        from_status=from_status or "",
        to_status=to_status,
        note=str(note or "")[:255],
        changed_by=changed_by if getattr(changed_by, "is_authenticated", False) else None,
    )


def _decrement_discount_usage(order):
    if not order.discount_id:
        return
    DiscountCode.objects.filter(pk=order.discount_id, used_count__gt=0).update(
        used_count=F("used_count") - 1
    )


def release_order_reservation(
    order, *, payment_status=None, reason="", cancel=True, changed_by=None, note=""
):
    """
    آزادسازی رزرو موجودی سفارش (فقط اگر در وضعیت reserved باشد).
    این تابع باید در تراکنش فراخوانی شود؛ در صورت نیاز خودش ردیف را قفل می‌کند.
    """
    old_status = order.status
    old_payment_status = order.payment_status
    if order.inventory_state == "reserved":
        items = list(order.items.all())
        for item in items:
            try:
                variant = ProductVariant.objects.get(pk=item.variant_id)
            except ProductVariant.DoesNotExist:
                continue
            variant.release_reservation(item.quantity)
        order.inventory_state = "released"
        # سفارش هرگز پرداخت نشده است؛ استفاده از کد تخفیف هم آزاد می‌شود.
        _decrement_discount_usage(order)

    if cancel:
        order.status = "cancelled"
        if reason:
            order.cancellation_reason = reason
        if order.payment_status not in ("successful", "refunded"):
            order.payment_status = payment_status or "cancelled"
    elif payment_status:
        order.payment_status = payment_status

    order.save(
        update_fields=[
            "inventory_state",
            "status",
            "payment_status",
            "cancellation_reason",
            "updated_at",
        ]
    )
    if old_status != order.status:
        default_note = "لغو یا ناموفق" if order.status == "cancelled" else "تغییر وضعیت"
        record_order_status(
            order,
            old_status,
            order.status,
            note=note or reason or default_note,
            changed_by=changed_by,
        )
    elif old_payment_status != order.payment_status and order.payment_status:
        # تغییر وضعیت پرداخت بدون تغییر وضعیت سفارش (مثلاً لغو پرداخت)
        record_order_status(
            order,
            order.status,
            order.status,
            note=note or reason or f"وضعیت پرداخت: {order.payment_status}",
            changed_by=changed_by,
        )
    return order


@transaction.atomic
def cancel_order(order, *, reason="", payment_status=None, changed_by=None):
    """لغو ایمن و idempotent سفارش با آزادسازی رزرو در صورت وجود."""
    locked = Order.objects.select_for_update().get(pk=order.pk)
    if locked.status == "cancelled":
        return locked

    if locked.payment_status == "successful":
        # کالا قبلاً فروخته شده؛ لغو سفارش موجودی را برنمی‌گرداند مگر با فرآیند مرجوعی.
        old_status = locked.status
        locked.inventory_state = "sold" if locked.inventory_state != "sold" else locked.inventory_state
        locked.status = "cancelled"
        if reason:
            locked.cancellation_reason = reason
        locked.save(
            update_fields=[
                "inventory_state",
                "status",
                "cancellation_reason",
                "updated_at",
            ]
        )
        record_order_status(
            locked, old_status, "cancelled", note=reason or "لغو سفارش", changed_by=changed_by
        )
        return locked

    release_order_reservation(
        locked,
        payment_status=payment_status or "cancelled",
        reason=reason,
        cancel=True,
        changed_by=changed_by,
    )
    return locked


@transaction.atomic
def confirm_order_paid(order):
    """
    تبدیل رزرو به فروش قطعی بعد از تایید پرداخت.
    در صورت لغو/انقضا یا نبود رزرو، فروش انجام نمی‌شود تا از oversell جلوگیری شود.
    """
    locked = Order.objects.select_for_update().get(pk=order.pk)
    if locked.payment_status == "successful" and locked.inventory_state == "sold":
        return locked

    if (
        locked.status == "cancelled"
        or locked.payment_status in ("failed", "cancelled", "refunded")
        or locked.inventory_state != "reserved"
    ):
        raise InventoryError("سفارش لغو یا منقضی شده و قابل تایید پرداخت نیست.")

    # اگر رزرو هنوز آزاد نشده باشد، حتی با گذشتن مهلت اعلامی می‌توان پرداخت
    # در حال انجام را تایید کرد؛ موجودی همچنان در reserved_stock نگه داشته شده
    # است و oversell رخ نمی‌دهد. اگر سفارش قبلاً لغو/آزاد شده باشد، بررسی
    # وضعیت بالا اجازه تایید نمی‌دهد.
    items = list(locked.items.select_related("variant"))
    for item in items:
        if not item.variant.confirm_sale(item.quantity):
            raise InventoryError(
                f"موجودی واریانت «{item.product_name_snapshot}» برای تایید فروش کافی نیست."
            )

    old_status = locked.status
    locked.inventory_state = "sold"
    locked.payment_status = "successful"
    locked.status = "pending_review"
    locked.paid_at = timezone.now()
    locked.save(
        update_fields=[
            "inventory_state",
            "payment_status",
            "status",
            "paid_at",
            "updated_at",
        ]
    )
    record_order_status(
        locked,
        old_status,
        "pending_review",
        note="پرداخت موفق تایید شد",
        changed_by=None,
    )
    return locked


@transaction.atomic
def fail_order_payment(order, *, status="failed", reason="", changed_by=None):
    """ثبت شکست پرداخت و آزادسازی رزرو."""
    locked = Order.objects.select_for_update().get(pk=order.pk)
    if locked.payment_status == "successful":
        return locked
    release_order_reservation(
        locked,
        payment_status=status,
        reason=reason,
        cancel=True,
        changed_by=changed_by,
    )
    return locked


def expire_stale_orders(limit=100):
    """
    لغو سفارش‌های در انتظار پرداختی که مهلت رزروشان تمام شده است.
    از management command و همچنین در ابتدای ایجاد سفارش/شروع پرداخت فراخوانی می‌شود.
    """
    now = timezone.now()
    qs = Order.objects.filter(
        inventory_state="reserved",
        reservation_expires_at__lte=now,
        payment_status="pending",
        status="awaiting_payment",
    ).order_by("reservation_expires_at")[:limit]

    count = 0
    from apps.payments.models import PaymentTransaction

    for order in list(qs):
        with transaction.atomic():
            locked = (
                Order.objects.select_for_update()
                .filter(
                    pk=order.pk,
                    inventory_state="reserved",
                    reservation_expires_at__lte=now,
                )
                .first()
            )
            if not locked:
                continue
            release_order_reservation(
                locked,
                payment_status="cancelled",
                reason="انقضای مهلت پرداخت",
                cancel=True,
            )
            PaymentTransaction.objects.filter(
                order=locked, status="pending"
            ).update(status="cancelled", error_message="انقضای مهلت پرداخت")
            count += 1
    return count
