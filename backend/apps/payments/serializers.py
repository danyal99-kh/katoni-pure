from rest_framework import serializers

from .models import PaymentTransaction


class PaymentTransactionListSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    order_number = serializers.CharField()
    transaction_id = serializers.CharField()
    amount = serializers.IntegerField()
    status = serializers.ChoiceField(choices=PaymentTransaction.STATUS_CHOICES)
    provider = serializers.CharField()
    reference_id = serializers.CharField(allow_blank=True)
    created_at = serializers.DateTimeField()


class PaymentListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    transactions = PaymentTransactionListSerializer(many=True)


class PaymentInitiateRequestSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    guest_token = serializers.CharField(required=False, allow_blank=True)


class PaymentInitiateResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    transaction_id = serializers.CharField(required=False)
    amount = serializers.IntegerField(required=False)
    status = serializers.CharField(required=False)
    payment_url = serializers.CharField(required=False)
    provider = serializers.CharField(required=False)
    message = serializers.CharField(required=False)
    error = serializers.CharField(required=False)


class PaymentStatusResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    transaction_id = serializers.CharField(required=False)
    order_number = serializers.CharField(required=False)
    status = serializers.CharField(required=False)
    payment_status = serializers.CharField(required=False)
    order_status = serializers.CharField(required=False)
    amount = serializers.IntegerField(required=False)
    verified = serializers.BooleanField(required=False)
    error = serializers.CharField(required=False)


class PaymentCallbackRequestSerializer(serializers.Serializer):
    tx = serializers.CharField(required=False, allow_blank=True)
    transaction_id = serializers.CharField(required=False, allow_blank=True)
    Authority = serializers.CharField(required=False, allow_blank=True)
    authority = serializers.CharField(required=False, allow_blank=True)
    Status = serializers.CharField(required=False, allow_blank=True)
    status = serializers.CharField(required=False, allow_blank=True)


class PaymentCallbackResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    transaction_id = serializers.CharField(required=False)
    status = serializers.CharField(required=False)
    order_number = serializers.CharField(required=False)
    message = serializers.CharField(required=False)
    error = serializers.CharField(required=False)
