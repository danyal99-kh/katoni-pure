"""APIهای اعلان‌های درون‌پنلی مشتریان."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import CustomerNotification


def _serialize_notification(item):
    return {
        "id": item.id,
        "kind": item.kind,
        "kind_label": item.get_kind_display(),
        "title": item.title,
        "message": item.message,
        "metadata": item.metadata or {},
        "is_read": item.is_read,
        "order_id": item.order_id,
        "order_number": item.order.order_number if item.order_id and item.order else None,
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = CustomerNotification.objects.filter(user=request.user).select_related("order")
        unread_count = qs.filter(is_read=False).count()
        unread_only = str(request.query_params.get("unread") or "").lower() in (
            "1",
            "true",
            "yes",
        )
        if unread_only:
            qs = qs.filter(is_read=False)
        try:
            page = max(int(request.query_params.get("page", 1)), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = int(request.query_params.get("page_size", 20))
        except (TypeError, ValueError):
            page_size = 20
        page_size = min(max(page_size, 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        items = qs.order_by("-created_at", "-id")[start : start + page_size]
        return Response(
            {
                "success": True,
                "count": total,
                "unread_count": unread_count,
                "page": page,
                "page_size": page_size,
                "next": f"?page={page + 1}" if start + page_size < total else None,
                "previous": f"?page={page - 1}" if page > 1 else None,
                "results": [_serialize_notification(item) for item in items],
            }
        )


class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        item = CustomerNotification.objects.filter(pk=pk, user=request.user).first()
        if item is None:
            return Response(
                {"success": False, "error": "اعلان یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not item.is_read:
            item.is_read = True
            item.save(update_fields=["is_read", "updated_at"])
        unread_count = CustomerNotification.objects.filter(
            user=request.user, is_read=False
        ).count()
        return Response(
            {
                "success": True,
                "notification": _serialize_notification(item),
                "unread_count": unread_count,
            }
        )


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated = CustomerNotification.objects.filter(
            user=request.user, is_read=False
        ).update(is_read=True)
        return Response(
            {
                "success": True,
                "updated": updated,
                "unread_count": 0,
                "message": "همه اعلان‌ها خوانده شدند.",
            }
        )
