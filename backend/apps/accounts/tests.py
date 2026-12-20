"""تست‌های احراز هویت KATONI PURE."""

from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from .models import User

PASSWORD = "Kx9!mPq2#Lm7"


class AuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.register_url = reverse("register")
        self.login_url = reverse("login")
        self.user_data = {
            "mobile": "09120000001",
            "password": PASSWORD,
            "email": "user@katonipure.test",
            "first_name": "تست",
            "last_name": "کاربر",
        }

    def test_register_user_returns_tokens(self):
        response = self.client.post(self.register_url, self.user_data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["success"])
        self.assertEqual(response.data["user"]["mobile"], "09120000001")
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertTrue(User.objects.filter(mobile="09120000001").exists())

    def test_register_duplicate_mobile(self):
        self.client.post(self.register_url, self.user_data, format="json")
        response = self.client.post(self.register_url, self.user_data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_invalid_mobile(self):
        data = {**self.user_data, "mobile": "12345"}
        response = self.client.post(self.register_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_weak_password(self):
        data = {**self.user_data, "password": "12345678"}
        response = self.client.post(self.register_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_normalizes_persian_mobile(self):
        data = {**self.user_data, "mobile": "۰۹۱۲۰۰۰۰۰۰۱"}
        response = self.client.post(self.register_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(mobile="09120000001").exists())

    def test_login_success(self):
        self.client.post(self.register_url, self.user_data, format="json")
        response = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["mobile"], "09120000001")

    def test_login_wrong_password(self):
        self.client.post(self.register_url, self.user_data, format="json")
        response = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": "WrongPass#2024"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_inactive_user_rejected(self):
        user = User.objects.create_user(mobile="09120000009", password=PASSWORD)
        user.is_active = False
        user.save()
        response = self.client.post(
            self.login_url,
            {"mobile": "09120000009", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_errors_do_not_reveal_user_existence(self):
        self.client.post(self.register_url, self.user_data, format="json")
        wrong = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": "SI_SECRET_PASSWORD_WRONG1"},
            format="json",
        )
        missing = self.client.post(
            self.login_url,
            {"mobile": "09120000008", "password": "SI_SECRET_PASSWORD_WRONG1"},
            format="json",
        )
        self.assertEqual(wrong.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(missing.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(wrong.data["error"], missing.data["error"])

    def test_password_is_hashed(self):
        self.client.post(self.register_url, self.user_data, format="json")
        user = User.objects.get(mobile="09120000001")
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))

    def test_me_requires_auth_and_blocks_privilege_escalation(self):
        self.assertEqual(self.client.get(reverse("me")).status_code, 401)
        self.client.post(self.register_url, self.user_data, format="json")
        login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        response = self.client.patch(
            reverse("me"),
            {
                "first_name": "نام جدید",
                "mobile": "09999999999",
                "is_staff": True,
                "is_superuser": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user = User.objects.get(mobile="09120000001")
        self.assertEqual(user.first_name, "نام جدید")
        self.assertEqual(user.mobile, "09120000001")
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_refresh_token(self):
        register = self.client.post(self.register_url, self.user_data, format="json")
        response = self.client.post(
            reverse("token-refresh"),
            {"refresh": register.data["refresh"]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)

    def test_profile_update_validation_and_protected_fields(self):
        self.client.post(self.register_url, self.user_data, format="json")
        login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

        response = self.client.patch(
            reverse("me"),
            {
                "first_name": "سارا",
                "last_name": "احمدی",
                "email": "sara@katonipure.test",
                "mobile": "09120000999",
                "is_active": False,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["first_name"], "سارا")
        self.assertEqual(response.data["user"]["mobile"], "09120000001")
        self.assertTrue(response.data["user"]["is_active"])

        invalid = self.client.patch(reverse("me"), {"email": "invalid-email"}, format="json")
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_address_crud_default_handling_and_ownership(self):
        self.assertEqual(self.client.get(reverse("address-list")).status_code, 401)
        self.client.post(self.register_url, self.user_data, format="json")
        login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

        first_payload = {
            "title": "خانه",
            "recipient_name": "تست کاربر",
            "recipient_mobile": "۰۹۱۲۰۰۰۰۰۰۱",
            "province": "تهران",
            "city": "تهران",
            "address": "خیابان اول، کوچه دوم، پلاک ۱۰",
            "postal_code": "۱۲۳۴۵۶۷۸۹۰",
            "is_default": False,
        }
        first = self.client.post(reverse("address-list"), first_payload, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertTrue(first.data["result"]["is_default"])
        self.assertEqual(first.data["result"]["postal_code"], "1234567890")
        first_id = first.data["result"]["id"]

        second = self.client.post(
            reverse("address-list"),
            {**first_payload, "title": "محل کار", "city": "کرج", "is_default": True},
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        second_id = second.data["result"]["id"]
        self.assertTrue(second.data["result"]["is_default"])
        listing = self.client.get(reverse("address-list"))
        by_id = {item["id"]: item for item in listing.data["results"]}
        self.assertFalse(by_id[first_id]["is_default"])
        self.assertTrue(by_id[second_id]["is_default"])

        default_action = self.client.post(
            reverse("address-default", args=[first_id]), format="json"
        )
        self.assertEqual(default_action.status_code, status.HTTP_200_OK)
        self.assertTrue(default_action.data["result"]["is_default"])
        user = User.objects.get(mobile="09120000001")
        self.assertEqual(user.city, "تهران")
        self.assertEqual(user.postal_code, "1234567890")

        # حذف آدرس پیش‌فرض، آدرس باقی‌مانده را پیش‌فرض می‌کند
        deleted = self.client.delete(reverse("address-detail", args=[first_id]))
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        remaining = self.client.get(reverse("address-detail", args=[second_id]))
        self.assertTrue(remaining.data["result"]["is_default"])

        # کاربر دیگر نمی‌تواند آدرس این کاربر را ببیند یا تغییر دهد
        other = User.objects.create_user(
            mobile="09120000077", password="SI_SECRET_PASSWORD_OTHER7X"
        )
        self.client.force_authenticate(other)
        self.assertEqual(
            self.client.get(reverse("address-detail", args=[second_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                reverse("address-detail", args=[second_id]),
                {"title": "هک"},
                format="json",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.delete(reverse("address-detail", args=[second_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        self.assertEqual(
            self.client.post(
                reverse("address-list"),
                {**first_payload, "postal_code": "123"},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_change_password_validates_and_updates_login(self):
        self.client.post(self.register_url, self.user_data, format="json")
        login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

        wrong = self.client.post(
            reverse("change-password"),
            {
                "old_password": "SI_SECRET_PASSWORD_WRONG1",
                "new_password": "SI_SECRET_PASSWORD_NEW99X",
                "confirm_password": "SI_SECRET_PASSWORD_NEW99X",
            },
            format="json",
        )
        self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)
        mismatch = self.client.post(
            reverse("change-password"),
            {
                "old_password": PASSWORD,
                "new_password": "SI_SECRET_PASSWORD_NEW99X",
                "confirm_password": "SI_SECRET_PASSWORD_NEW98X",
            },
            format="json",
        )
        self.assertEqual(mismatch.status_code, status.HTTP_400_BAD_REQUEST)
        weak = self.client.post(
            reverse("change-password"),
            {
                "old_password": PASSWORD,
                "new_password": "12345678",
                "confirm_password": "12345678",
            },
            format="json",
        )
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)
        changed = self.client.post(
            reverse("change-password"),
            {
                "old_password": PASSWORD,
                "new_password": "SI_SECRET_PASSWORD_NEW99X",
                "confirm_password": "SI_SECRET_PASSWORD_NEW99X",
            },
            format="json",
        )
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.client.credentials()
        old_login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(old_login.status_code, status.HTTP_401_UNAUTHORIZED)
        new_login = self.client.post(
            self.login_url,
            {"mobile": "09120000001", "password": "SI_SECRET_PASSWORD_NEW99X"},
            format="json",
        )
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(new_login.data["user"]["last_login"])
