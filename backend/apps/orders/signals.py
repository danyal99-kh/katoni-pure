"""
سیگنال‌های اپ سفارشات KATONI PURE.
هنگام ایجاد سفارش جدید، اعلان بلادرنگ به مدیران broadcast می‌شود.
"""

import logging

from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from .models import Order

logger = logging.getLogger(__name__)


def _broadcast_order(order_id):
    try:
        instance = Order.objects.select_related("user").filter(pk=order_id).first()
        if not instance:
            return
        channel_layer = get_channel_layer()
        if channel_layer is None:
            return
        customer_name = instance.guest_name or (
            instance.user.get_full_name() if instance.user else ""
        )
        async_to_sync(channel_layer.group_send)(
            "admin_orders",
            {
                "type": "order.created",
                "order_number": instance.order_number,
                "total_amount": instance.total_amount,
                "customer_name": customer_name,
                "created_at": instance.created_at.isoformat(),
            },
        )
    except Exception:  # اعلان نباید ثبت سفارش را متوقف کند
        logger.warning("Failed to broadcast new order notification", exc_info=True)


@receiver(post_save, sender=Order)
def notify_new_order(sender, instance, created, **kwargs):
    """
    هنگام ثبت سفارش جدید، اعلان به گروه مدیران ارسال می‌شود.
    """
    if not created:
        return
    transaction.on_commit(lambda: _broadcast_order(instance.pk))
