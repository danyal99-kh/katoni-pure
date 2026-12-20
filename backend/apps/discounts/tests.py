"""تست‌های کد تخفیف KATONI PURE."""

from datetime import timedelta

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.orders.models import Order
from .models import DiscountCode


class DiscountTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        now = timezone.now()
        self.discount = DiscountCode.objects.create(
            code="KATONI10",
            type="percentage",
            value=10,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=30),
            min_order_amount=100_000,
            max_uses_per_user=1,
            is_active=True,
        )
        self.staff = User.objects.create_user(
            mobile="09120000020",
            password="Kx9!mPq2#Lm7",
            is_staff=True,
            is_superuser=True,
        )
        self.user = User.objects.create_user(
            mobile="09120000021",
            password="Kx9!mPq2#Lm7",
        )

    def test_discount_validity(self):
        self.assertTrue(self.discount.is_valid())
        self.discount.is_active = False
        self.discount.save()
        self.assertFalse(self.discount.is_valid())
        self.discount.is_active = True
        self.discount.ends_at = timezone.now() - timedelta(days=1)
        self.discount.save()
        self.assertFalse(self.discount.is_valid())

    def test_validate_endpoint_percentage_and_fixed(self):
        url = reverse("discount-validate")
        response = self.client.post(url, {"code": "katoni10", "amount": 500_000}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["discount_amount"], 50_000)
        self.assertEqual(response.data["final_amount"], 450_000)

        fixed = DiscountCode.objects.create(
            code="FIX50",
            type="fixed",
            value=50_000,
            starts_at=timezone.now() - timedelta(days=1),
            ends_at=timezone.now() + timedelta(days=30),
            is_active=True,
        )
        response = self.client.post(url, {"code": fixed.code, "amount": 200_000}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["discount_amount"], 50_000)

    def test_validate_endpoint_rejections(self):
        url = reverse("discount-validate")
        self.assertEqual(
            self.client.post(url, {"code": "NOPE", "amount": 500_000}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(url, {"code": "KATONI10", "amount": 50_000}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(url, {"code": "", "amount": 500_000}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(url, {"code": "KATONI10", "amount": 0}, format="json").status_code,
            400,
        )

    def test_validate_per_user_limit_guest(self):
        Order.objects.create(
            order_number="FRV-LIMIT-1",
            guest_mobile="09120000099",
            guest_name="مهمان",
            subtotal=500_000,
            total_amount=500_000,
            discount=self.discount,
            status="awaiting_payment",
            payment_status="pending",
        )
        url = reverse("discount-validate")
        response = self.client.post(
            url,
            {"code": "KATONI10", "amount": 500_000, "mobile": "09120000099"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        # اعتبارسنجی نمایشی بدون موبایل مجاز است اما ثبت سفارش در سرور محدودیت را اعمال می‌کند.
        response = self.client.post(
            url, {"code": "KATONI10", "amount": 500_000}, format="json"
        )
        self.assertEqual(response.status_code, 200)

        response = self.client.post(
            url,
            {"code": "KATONI10", "amount": 500_000, "mobile": "09120000098"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

    def test_admin_permissions_and_validation(self):
        list_url = reverse("discount-list")
        self.assertEqual(self.client.get(list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(list_url).status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(self.staff)
        bad = {
            "code": "BAD",
            "type": "percentage",
            "value": 150,
            "starts_at": timezone.now().isoformat(),
            "ends_at": (timezone.now() + timedelta(days=1)).isoformat(),
        }
        self.assertEqual(
            self.client.post(list_url, bad, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        dup = {
            "code": "katoni10",
            "type": "fixed",
            "value": 1000,
            "starts_at": timezone.now().isoformat(),
            "ends_at": (timezone.now() + timedelta(days=1)).isoformat(),
        }
        self.assertEqual(
            self.client.post(list_url, dup, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
