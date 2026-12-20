"""سریالایز مشترک سفارش، ارسال، تاریخچه و تایم‌لاین برای API مشتری و ادمین."""

from .models import Order


STATUS_LABELS = {
    **dict(Order.STATUS_CHOICES),
    "shipped": "ارسال‌شده",
    "delivered": "تحویل‌شده",
    "cancelled": "لغوشده یا ناموفق",
}
PAYMENT_STATUS_LABELS = {
    "pending": "در انتظار پرداخت",
    "successful": "پرداخت موفق",
    "failed": "ناموفق",
    "cancelled": "لغوشده یا ناموفق",
    "refunded": "بازپرداخت‌شده",
}

TIMELINE_STAGES = [
    ("created", "ثبت سفارش"),
    ("paid", "پرداخت موفق"),
    ("preparing", "در حال آماده‌سازی"),
    ("ready_to_ship", "آماده ارسال"),
    ("handed_to_post", "تحویل به شرکت حمل‌ونقل"),
    ("shipped", "ارسال‌شده"),
    ("delivered", "تحویل‌شده"),
    ("cancelled", "لغوشده یا ناموفق"),
]

STATUS_TO_STAGE = {
    "awaiting_payment": "created",
    "pending_review": "paid",
    "approved": "paid",
    "preparing": "preparing",
    "ready_to_ship": "ready_to_ship",
    "handed_to_post": "handed_to_post",
    "shipped": "shipped",
    "delivered": "delivered",
    "cancelled": "cancelled",
}


def serialize_shipment(shipment, *, include_internal=False):
    if shipment is None:
        return None
    data = {
        "id": shipment.id,
        "carrier": shipment.carrier,
        "carrier_label": shipment.get_carrier_display(),
        "tracking_code": shipment.tracking_code,
        "shipped_at": shipment.shipped_at.isoformat() if shipment.shipped_at else None,
        "tracking_url": shipment.tracking_url,
        "notes": shipment.notes,
        "updated_at": shipment.updated_at.isoformat() if shipment.updated_at else None,
    }
    if include_internal:
        data["created_at"] = shipment.created_at.isoformat() if shipment.created_at else None
    return data


def get_order_shipment(order):
    try:
        return order.shipment
    except Exception:
        return None


def serialize_status_history(history_list, *, include_actor=False):
    result = []
    for item in history_list:
        changed_by = item.changed_by if include_actor else None
        row = {
            "id": item.id,
            "from_status": item.from_status,
            "from_status_label": STATUS_LABELS.get(item.from_status, item.from_status or ""),
            "to_status": item.to_status,
            "to_status_label": STATUS_LABELS.get(item.to_status, item.to_status),
            "note": item.note,
            "created_at": item.created_at.isoformat(),
        }
        if include_actor:
            row["changed_by_name"] = (
                changed_by.get_full_name() if changed_by else None
            )
            row["changed_by_mobile"] = changed_by.mobile if changed_by else None
        result.append(row)
    return result


def _history_for(order):
    try:
        return list(order.status_history.all())
    except Exception:
        return []


def build_order_timeline(order, history=None, shipment=None):
    """ساخت تایم‌لاین مبتنی بر واقعیت دیتابیس برای نمایش به مشتری و ادمین."""
    history = history if history is not None else _history_for(order)
    shipment = shipment if shipment is not None else get_order_shipment(order)

    events = {}
    for item in history:
        if item.from_status != item.to_status:
            events.setdefault(item.to_status, item)
        elif item.to_status == order.status:
            # رویدادهای تکمیلی همان وضعیت (مثل ثبت کد رهگیری) زمان آخرین تغییر را نگه می‌دارند
            events.setdefault(f"__extra_{item.to_status}", item)

    def _at(value):
        return value.isoformat() if value else None

    completed = {}
    completed["created"] = _at(order.created_at)
    if order.payment_status == "successful":
        paid_event = events.get("pending_review")
        paid_time = order.paid_at or (paid_event.created_at if paid_event else order.updated_at)
        completed["paid"] = _at(paid_time)
    for status_key in (
        "preparing",
        "ready_to_ship",
        "handed_to_post",
        "shipped",
        "delivered",
        "cancelled",
    ):
        ev = events.get(status_key)
        if ev is not None:
            completed[status_key] = _at(ev.created_at)
    if "shipped" not in completed and shipment is not None and shipment.shipped_at:
        completed["shipped"] = _at(shipment.shipped_at)
    if order.status == "cancelled":
        completed.setdefault("cancelled", _at(order.updated_at))

    current_stage = STATUS_TO_STAGE.get(order.status, "created")
    timeline = []
    for key, label in TIMELINE_STAGES:
        done = key in completed
        timeline.append(
            {
                "key": key,
                "label": label,
                "completed": done,
                "current": key == current_stage,
                "at": completed.get(key),
            }
        )
    return timeline


def serialize_order_core(order, *, include_internal=False):
    """ساخت دیکشنری مشترک سفارش (اطلاعات پایه، آیتم‌ها، ارسال، تاریخچه و تایم‌لاین)."""
    shipment = get_order_shipment(order)
    history = _history_for(order)
    data = {
        "id": order.id,
        "order_number": order.order_number,
        "user": order.user_id,
        "guest_name": order.guest_name,
        "guest_mobile": order.guest_mobile,
        "guest_province": order.guest_province,
        "guest_city": order.guest_city,
        "guest_address": order.guest_address,
        "guest_postal_code": order.guest_postal_code,
        "shipping_cost": order.shipping_cost,
        "discount_amount": order.discount_amount,
        "discount_code": order.discount.code if order.discount_id and order.discount else None,
        "subtotal": order.subtotal,
        "total_amount": order.total_amount,
        "status": order.status,
        "status_label": STATUS_LABELS.get(order.status, order.status),
        "payment_status": order.payment_status,
        "payment_status_label": PAYMENT_STATUS_LABELS.get(
            order.payment_status, order.payment_status
        ),
        "inventory_state": order.inventory_state,
        "reservation_expires_at": _at(order.reservation_expires_at),
        "cancellation_reason": order.cancellation_reason,
        "paid_at": _at(order.paid_at),
        "shipment": serialize_shipment(shipment, include_internal=include_internal),
        "status_history": serialize_status_history(history, include_actor=include_internal),
        "timeline": build_order_timeline(order, history=history, shipment=shipment),
        "items": [
            {
                "id": item.id,
                "variant": item.variant_id,
                "product_name_snapshot": item.product_name_snapshot,
                "color": item.color,
                "size": item.size,
                "quantity": item.quantity,
                "unit_price": item.unit_price,
                "total_price": item.total_price,
            }
            for item in order.items.all()
        ],
        "items_count": len(list(order.items.all())),
        "created_at": _at(order.created_at),
        "updated_at": _at(order.updated_at),
    }
    if include_internal:
        data.update(
            {
                "user_mobile": order.user.mobile if order.user_id and order.user else None,
                "user_name": order.user.get_full_name() if order.user_id and order.user else None,
                "user_email": order.user.email if order.user_id and order.user else None,
                "admin_note": order.admin_note,
            }
        )
    return data


def _at(value):
    return value.isoformat() if value else None
