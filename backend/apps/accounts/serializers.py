import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import serializers

from .models import Address

User = get_user_model()
MOBILE_RE = re.compile(r"^09\d{9}$")


def normalize_mobile(value):
    """شماره موبایل را نرمال می‌کند: اعداد فارسی -> انگلیسی و حذف فاصله‌ها."""
    if value is None:
        return value
    return str(value).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")).replace(" ", "")


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id",
            "mobile",
            "email",
            "first_name",
            "last_name",
            "default_address",
            "city",
            "province",
            "postal_code",
            "phone_verified",
            "date_joined",
            "last_login",
            "is_active",
            "is_staff",
            "is_superuser",
        ]
        read_only_fields = [
            "id",
            "mobile",
            "phone_verified",
            "date_joined",
            "last_login",
            "is_active",
            "is_staff",
            "is_superuser",
        ]

    def validate_first_name(self, value):
        return str(value or "").strip()

    def validate_last_name(self, value):
        return str(value or "").strip()

    def validate_email(self, value):
        return str(value or "").strip()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["mobile", "password", "email", "first_name", "last_name"]

    def validate_mobile(self, value):
        value = normalize_mobile(value)
        if not MOBILE_RE.match(value):
            raise serializers.ValidationError("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.")
        if User.objects.filter(mobile=value).exists():
            raise serializers.ValidationError("کاربری با این شماره موبایل قبلاً ثبت شده است.")
        return value

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate_email(self, value):
        value = str(value or "").strip()
        if value and "@" not in value:
            raise serializers.ValidationError("ایمیل نامعتبر است.")
        return value

    def create(self, validated_data):
        try:
            user = User.objects.create_user(
                mobile=validated_data["mobile"],
                password=validated_data["password"],
                email=validated_data.get("email", ""),
                first_name=validated_data.get("first_name", ""),
                last_name=validated_data.get("last_name", ""),
            )
        except IntegrityError:
            raise serializers.ValidationError(
                {"mobile": "کاربری با این شماره موبایل قبلاً ثبت شده است."}
            )
        return user


class LoginSerializer(serializers.Serializer):
    mobile = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate_mobile(self, value):
        value = normalize_mobile(value)
        if not MOBILE_RE.match(value):
            raise serializers.ValidationError("شماره موبایل نامعتبر است.")
        return value


class TokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class AuthResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class MeResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    user = UserSerializer()


class ChangePasswordRequestSerializer(serializers.Serializer):
    old_password = serializers.CharField()
    new_password = serializers.CharField()
    confirm_password = serializers.CharField(required=False, allow_blank=True)


class ChangePasswordResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    message = serializers.CharField()


class AddressSerializer(serializers.ModelSerializer):
    """اعتبارسنجی و سریالایز آدرس‌های مشتری."""

    class Meta:
        model = Address
        fields = [
            "id",
            "title",
            "recipient_name",
            "recipient_mobile",
            "province",
            "city",
            "address",
            "postal_code",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_recipient_mobile(self, value):
        value = normalize_mobile(value)
        value = (
            value.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
            .replace("-", "")
            .replace(" ", "")
        )
        if value and not MOBILE_RE.match(value):
            raise serializers.ValidationError("شماره موبایل گیرنده باید ۱۱ رقم و با ۰۹ شروع شود.")
        return value

    def validate_postal_code(self, value):
        value = (
            str(value or "")
            .translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
            .strip()
        )
        if not re.match(r"^\d{10}$", value):
            raise serializers.ValidationError("کد پستی باید ۱۰ رقم باشد.")
        return value

    def validate_province(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("استان الزامی است.")
        return value

    def validate_city(self, value):
        value = str(value or "").strip()
        if not value:
            raise serializers.ValidationError("شهر الزامی است.")
        return value

    def validate_address(self, value):
        value = str(value or "").strip()
        if len(value) < 10:
            raise serializers.ValidationError("نشانی کامل باید حداقل ۱۰ کاراکتر باشد.")
        return value

    def validate_recipient_name(self, value):
        return str(value or "").strip()

    def validate_title(self, value):
        return str(value or "").strip()


class AddressListResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    results = AddressSerializer(many=True)


class AddressResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    result = AddressSerializer()
