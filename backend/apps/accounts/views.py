from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.throttling import ScopedRateThrottle

from .models import Address, User
from .serializers import (
    AddressListResponseSerializer,
    AddressResponseSerializer,
    AddressSerializer,
    AuthResponseSerializer,
    ChangePasswordRequestSerializer,
    ChangePasswordResponseSerializer,
    LoginSerializer,
    MeResponseSerializer,
    RegisterSerializer,
    UserSerializer,
)
from apps.core.schema import APIErrorSerializer


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=RegisterSerializer,
        responses={201: AuthResponseSerializer, 400: APIErrorSerializer},
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "success": True,
                "user": UserSerializer(user).data,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=LoginSerializer,
        responses={200: AuthResponseSerializer, 401: APIErrorSerializer},
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        mobile = serializer.validated_data["mobile"]
        password = serializer.validated_data["password"]

        user = User.objects.filter(mobile=mobile).first()
        if user is None or not user.check_password(password):
            return Response(
                {"success": False, "error": {"non_field_errors": ["شماره موبایل یا رمز عبور نامعتبر است."]}},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not user.is_active:
            return Response(
                {"success": False, "error": {"non_field_errors": ["حساب کاربری غیرفعال است."]}},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        update_last_login(None, user)
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "success": True,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            }
        )


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=MeResponseSerializer)
    def get(self, request):
        return Response({"success": True, "user": UserSerializer(request.user).data})

    @extend_schema(request=UserSerializer, responses=MeResponseSerializer)
    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"success": True, "user": UserSerializer(request.user).data})


def _sync_default_address(user):
    """اطمینان از وجود یک آدرس پیش‌فرض و همگام‌سازی اطلاعات آدرس کاربر."""
    addresses = Address.objects.filter(user=user).order_by("-is_default", "-updated_at")
    default = addresses.filter(is_default=True).first()
    if default is None and addresses.exists():
        default = addresses.first()
        Address.objects.filter(pk=default.pk).update(is_default=True)
        default.is_default = True
    if default is not None:
        User.objects.filter(pk=user.pk).update(
            default_address=default.address,
            province=default.province,
            city=default.city,
            postal_code=default.postal_code,
        )


class AddressListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="auth_addresses_list", responses=AddressListResponseSerializer)
    def get(self, request):
        qs = Address.objects.filter(user=request.user)
        return Response(
            {
                "success": True,
                "results": AddressSerializer(qs, many=True).data,
            }
        )

    @extend_schema(
        request=AddressSerializer,
        responses={201: AddressResponseSerializer, 400: APIErrorSerializer},
    )
    def post(self, request):
        serializer = AddressSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            address = serializer.save(user=request.user)
            _sync_default_address(request.user)
        return Response(
            {"success": True, "result": AddressSerializer(address).data},
            status=status.HTTP_201_CREATED,
        )


class AddressDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        return get_object_or_404(Address, pk=pk, user=request.user)

    @extend_schema(operation_id="auth_addresses_retrieve", responses=AddressResponseSerializer)
    def get(self, request, pk):
        address = self.get_object(request, pk)
        return Response({"success": True, "result": AddressSerializer(address).data})

    @extend_schema(request=AddressSerializer, responses=AddressResponseSerializer)
    def patch(self, request, pk):
        with transaction.atomic():
            address = self.get_object(request, pk)
            serializer = AddressSerializer(address, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            new_default = request.data.get("is_default")
            updated = serializer.save()
            if new_default is not None and not updated.is_default and updated.pk:
                other = (
                    Address.objects.filter(user=request.user)
                    .exclude(pk=updated.pk)
                    .order_by("-updated_at")
                    .first()
                )
                if other is not None:
                    Address.objects.filter(pk=other.pk).update(is_default=True)
                    Address.objects.filter(pk=updated.pk).update(is_default=False)
                    updated.is_default = False
                else:
                    Address.objects.filter(pk=updated.pk).update(is_default=True)
                    updated.is_default = True
            _sync_default_address(request.user)
        return Response({"success": True, "result": AddressSerializer(updated).data})

    @extend_schema(responses={204: OpenApiResponse(description="No Content")})
    def delete(self, request, pk):
        with transaction.atomic():
            address = self.get_object(request, pk)
            address.delete()
            _sync_default_address(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AddressSetDefaultView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses=AddressResponseSerializer)
    def post(self, request, pk):
        with transaction.atomic():
            address = get_object_or_404(Address, pk=pk, user=request.user)
            Address.objects.filter(user=request.user).exclude(pk=address.pk).update(
                is_default=False
            )
            Address.objects.filter(pk=address.pk).update(is_default=True)
            address.refresh_from_db()
            _sync_default_address(request.user)
        return Response({"success": True, "result": AddressSerializer(address).data})


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=ChangePasswordRequestSerializer,
        responses={200: ChangePasswordResponseSerializer, 400: APIErrorSerializer},
    )
    def post(self, request):
        old_password = str(request.data.get("old_password") or "")
        new_password = str(request.data.get("new_password") or "")
        confirm = request.data.get("confirm_password")
        if not old_password or not new_password:
            return Response(
                {"success": False, "error": "رمز عبور فعلی و رمز عبور جدید الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = request.user
        if not user.check_password(old_password):
            return Response(
                {"success": False, "error": "رمز عبور فعلی نامعتبر است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if confirm is not None and new_password != str(confirm):
            return Response(
                {"success": False, "error": "تکرار رمز عبور جدید با آن مطابقت ندارد."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if old_password == new_password:
            return Response(
                {"success": False, "error": "رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(new_password, user)
        except DjangoValidationError as exc:
            return Response(
                {"success": False, "error": " ".join(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(new_password)
        user.save(update_fields=["password"])
        return Response({"success": True, "message": "رمز عبور با موفقیت تغییر کرد."})
