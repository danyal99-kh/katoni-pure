"""سریالایزرهای مشترک صرفاً برای مستندسازی OpenAPI."""

from rest_framework import serializers


class APIErrorSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    error = serializers.JSONField()
    status_code = serializers.IntegerField(required=False)
