"""
WebSocket URL routing برای اپ سفارشات.
"""

from django.urls import re_path
from .consumers import OrderNotificationConsumer

websocket_urlpatterns = [
    re_path(r"ws/admin/orders/$", OrderNotificationConsumer.as_asgi()),
]