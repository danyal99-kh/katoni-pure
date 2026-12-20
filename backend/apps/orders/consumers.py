"""
WebSocket Consumer برای اعلان سفارش جدید در پنل مدیریت KATONI PURE.
"""

import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser


class OrderNotificationConsumer(AsyncWebsocketConsumer):
    """
    مدیران به گروه 'admin_orders' اضافه می‌شوند و هنگام ثبت سفارش جدید،
    اعلان بلافاصله به آنها Broadcast می‌شود.
    """

    async def connect(self):
        self.user = self.scope["user"]
        if isinstance(self.user, AnonymousUser) or not self.user.is_staff:
            await self.close()
            return

        self.group_name = "admin_orders"

        # عضویت در گروه مدیران
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        # ارسال تعداد سفارش‌های بررسی‌نشده در زمان اتصال
        pending_count = await self.get_pending_orders_count()
        await self.send(
            text_data=json.dumps(
                {
                    "type": "pending_count",
                    "count": pending_count,
                }
            )
        )

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(
                self.group_name, self.channel_name
            )

    async def receive(self, text_data):
        """
        دریافت پیام از سمت کلاینت (مثلاً فعال/غیرفعال کردن صدا).
        """
        try:
            data = json.loads(text_data)
            message_type = data.get("type")

            if message_type == "toggle_sound":
                # پاسخ به تغییر وضعیت صدا
                await self.send(
                    text_data=json.dumps(
                        {
                            "type": "sound_toggled",
                            "enabled": data.get("enabled", True),
                        }
                    )
                )
        except json.JSONDecodeError:
            pass

    # پردازش رویداد broadcast شده از طریق گروه
    async def order_created(self, event):
        """
       when a new order is created, send notification to connected admins.
        """
        await self.send(
            text_data=json.dumps(
                {
                    "type": "order_created",
                    "order_number": event["order_number"],
                    "total_amount": event["total_amount"],
                    "customer_name": event.get("customer_name", ""),
                    "created_at": event["created_at"],
                    "sound": True,
                }
            )
        )

    @database_sync_to_async
    def get_pending_orders_count(self):
        from apps.orders.models import Order

        return Order.objects.filter(
            status="awaiting_payment", payment_status="pending"
        ).count()