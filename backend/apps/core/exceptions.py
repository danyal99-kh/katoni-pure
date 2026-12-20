"""
مدیریت سفارشی خطاهای API برای پاسخ‌های یکپارچه و امن.
"""

from django.db import IntegrityError
from django.db.models import ProtectedError
from rest_framework.response import Response
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    if isinstance(exc, ProtectedError):
        return Response(
            {
                "success": False,
                "error": "این مورد در جای دیگری استفاده شده و قابل حذف نیست.",
                "status_code": 400,
            },
            status=400,
        )
    if isinstance(exc, IntegrityError):
        return Response(
            {
                "success": False,
                "error": "مقدار تکراری یا نامعتبر است.",
                "status_code": 400,
            },
            status=400,
        )

    response = exception_handler(exc, context)

    if response is not None:
        custom_response = {
            "success": False,
            "error": response.data,
            "status_code": response.status_code,
        }
        response.data = custom_response

    return response
