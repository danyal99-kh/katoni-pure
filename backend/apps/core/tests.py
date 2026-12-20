"""تست‌های APIهای عمومی فروشگاه (خبرنامه و ...)."""

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import NewsletterSubscriber


class NewsletterSubscribeTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = "/api/store/newsletter/"

    def test_subscribe_creates_subscriber(self):
        response = self.client.post(
            self.url, {"email": "Buyer@Example.com"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["success"])
        self.assertFalse(response.data["already_subscribed"])
        subscriber = NewsletterSubscriber.objects.get()
        self.assertEqual(subscriber.email, "buyer@example.com")
        self.assertTrue(subscriber.is_active)
        self.assertEqual(subscriber.source, "homepage")

    def test_duplicate_subscription_is_idempotent(self):
        first = self.client.post(self.url, {"email": "buyer@example.com"}, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self.client.post(self.url, {"email": "BUYER@example.com"}, format="json")
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertTrue(second.data["already_subscribed"])
        self.assertEqual(NewsletterSubscriber.objects.count(), 1)

    def test_inactive_subscriber_is_reactivated(self):
        subscriber = NewsletterSubscriber.objects.create(
            email="old@example.com", is_active=False
        )
        response = self.client.post(self.url, {"email": "old@example.com"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        subscriber.refresh_from_db()
        self.assertTrue(subscriber.is_active)

    def test_invalid_email_rejected(self):
        for email in ["", "not-an-email", "a@b"]:
            response = self.client.post(self.url, {"email": email}, format="json")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(NewsletterSubscriber.objects.count(), 0)

    def test_get_not_allowed(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class StoreSettingsAdminTests(TestCase):
    def setUp(self):
        from apps.accounts.models import User

        self.admin = User.objects.create_user(
            mobile="09121112233", password="StrongPass!234", is_staff=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_admin_can_update_contact_shipping_and_content(self):
        payload = {
            "phone": "02100000000",
            "support_hours": "شنبه تا پنجشنبه ۹ تا ۱۸",
            "shipping_methods": "پست\nتیپاکس",
            "delivery_time": "۲ تا ۴ روز کاری",
            "terms_content": "## ثبت سفارش\n- اطلاعات صحیح وارد کنید",
            "size_guide_content": "## اندازه‌گیری\n- طول پا را اندازه بگیرید",
            "size_chart": [{"size": "42", "foot_length_cm": "26.5", "note": "نمونه"}],
            "faq_items": [{"question": "سوال؟", "answer": "پاسخ"}],
        }
        response = self.client.patch("/api/admin/settings/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        result = response.data["result"]
        self.assertEqual(result["support_hours"], payload["support_hours"])
        self.assertEqual(result["delivery_time"], payload["delivery_time"])
        self.assertEqual(result["faq_items"], payload["faq_items"])
        self.assertEqual(result["size_chart"], payload["size_chart"])

        public = APIClient().get("/api/store/settings/")
        self.assertEqual(public.status_code, status.HTTP_200_OK)
        self.assertEqual(public.data["settings"]["shipping_methods"], "پست\nتیپاکس")
        self.assertEqual(public.data["settings"]["terms_content"], payload["terms_content"])
        self.assertEqual(public.data["settings"]["size_guide_content"], payload["size_guide_content"])
        self.assertEqual(public.data["settings"]["size_chart"], payload["size_chart"])

    def test_invalid_size_chart_rejected(self):
        response = self.client.patch(
            "/api/admin/settings/",
            {"size_chart": [{"size": "42"}]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_faq_items_rejected(self):
        response = self.client.patch(
            "/api/admin/settings/",
            {"faq_items": [{"question": "فقط سوال"}]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
