from rest_framework import serializers
from .models import DiscountCode


class DiscountCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiscountCode
        fields = [
            "id", "code", "type", "value", "starts_at", "ends_at",
            "min_order_amount", "max_uses", "max_uses_per_user",
            "used_count", "is_active", "applies_to_all", "created_at",
        ]
        read_only_fields = ["used_count", "created_at"]

    def validate_code(self, value):
        code = str(value or "").strip()
        if not code:
            raise serializers.ValidationError("کد تخفیف الزامی است.")
        qs = DiscountCode.objects.filter(code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("این کد تخفیف قبلاً ثبت شده است.")
        return code

    def validate(self, attrs):
        starts = attrs.get("starts_at", self.instance.starts_at if self.instance else None)
        ends = attrs.get("ends_at", self.instance.ends_at if self.instance else None)
        if starts and ends and ends <= starts:
            raise serializers.ValidationError(
                {"ends_at": "تاریخ پایان باید بعد از تاریخ شروع باشد."}
            )
        dtype = attrs.get("type", self.instance.type if self.instance else "percentage")
        value = attrs.get("value", self.instance.value if self.instance else 0)
        if value is None or value <= 0:
            raise serializers.ValidationError({"value": "مقدار تخفیف باید بزرگ‌تر از صفر باشد."})
        if dtype == "percentage" and value > 100:
            raise serializers.ValidationError({"value": "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد."})
        max_uses = attrs.get("max_uses", self.instance.max_uses if self.instance else None)
        if max_uses is not None and max_uses < 0:
            raise serializers.ValidationError({"max_uses": "حداکثر استفاده نامعتبر است."})
        per_user = attrs.get(
            "max_uses_per_user", self.instance.max_uses_per_user if self.instance else 1
        )
        if per_user is not None and per_user < 0:
            raise serializers.ValidationError(
                {"max_uses_per_user": "حد استفاده هر کاربر نامعتبر است."}
            )
        return attrs


class DiscountValidateRequestSerializer(serializers.Serializer):
    code = serializers.CharField()
    amount = serializers.IntegerField(min_value=1)
    mobile = serializers.CharField(required=False, allow_blank=True)


class DiscountValidateResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    code = serializers.CharField(required=False)
    type = serializers.ChoiceField(choices=DiscountCode.TYPE_CHOICES, required=False)
    value = serializers.IntegerField(required=False)
    discount_amount = serializers.IntegerField(required=False)
    final_amount = serializers.IntegerField(required=False)
    error = serializers.CharField(required=False)
