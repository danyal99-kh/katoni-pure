"""تست‌های سفارش، رزرو موجودی، کد تخفیف و مدیریت KATONI PURE."""

from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import Brand, Category, Product, ProductVariant
from apps.core.models import StoreSetting
from apps.discounts.models import DiscountCode
from apps.payments.models import PaymentTransaction
from .models import Order
from .services import (
    cancel_order,
    confirm_order_paid,
    expire_stale_orders,
)


class OrderTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            mobile="09120000002",
            password="SI_SECRET_PASSWORD_0K0XQ5T1",
            first_name="تست",
            last_name="سفارش",
            email="user2@katonipure.test",
        )
        self.user.province = "تهران"
        self.user.city = "تهران"
        self.user.default_address = "خیابان تست پلاک ۱"
        self.user.postal_code = "1234567890"
        self.user.save()
        self.other_user = User.objects.create_user(
            mobile="09120000004",
            password="SI_SECRET_PASSWORD_WV6ZP3MF",
        )
        self.staff = User.objects.create_user(
            mobile="09120000005",
            password="SI_SECRET_PASSWORD_CYU6KO5M",
            is_staff=True,
            is_superuser=True,
        )
        self.category = Category.objects.create(name="زنانه", slug="women", is_active=True)
        self.brand = Brand.objects.create(name="آدیداس", slug="adidas", is_active=True)
        self.product = Product.objects.create(
            name="کتانی سفارش تست",
            slug="order-test-shoe",
            description="تست سفارش",
            category=self.category,
            brand=self.brand,
            gender="female",
            base_price=500_000,
            status="published",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            color="نقره‌ای",
            size="39",
            sku="ADIDAS-SLV-39",
            stock=10,
            is_active=True,
        )
        self.settings_obj = StoreSetting.load()

    def _payload(self, **overrides):
        payload = {
            "guest_name": "مهمان تست",
            "guest_mobile": "09120000003",
            "guest_province": "تهران",
            "guest_city": "تهران",
            "guest_address": "خیابان تست",
            "guest_postal_code": "1234567890",
            "items": [{"variant": self.variant.id, "quantity": 1}],
        }
        payload.update(overrides)
        return payload

    def _create_order(self, **overrides):
        response = self.client.post("/api/orders/", self._payload(**overrides), format="json")
        self.assertIn(response.status_code, (status.HTTP_200_OK, status.HTTP_201_CREATED))
        return response.data

    def test_guest_order_server_side_pricing_and_reservation(self):
        response = self.client.post(
            "/api/orders/",
            self._payload(
                items=[{"variant": self.variant.id, "quantity": 2}],
                subtotal=1,
                shipping_cost=999_999,
                discount_amount=999_999,
                total_amount=1,
            ),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data
        self.assertEqual(data["subtotal"], 1_000_000)
        self.assertEqual(data["shipping_cost"], 0)
        self.assertEqual(data["total_amount"], 1_000_000)
        self.assertEqual(data["status"], "awaiting_payment")
        self.assertEqual(data["payment_status"], "pending")
        self.assertEqual(data["inventory_state"], "reserved")
        self.assertTrue(data["guest_token"])
        self.assertEqual(len(data["items"]), 1)
        self.assertEqual(data["items"][0]["quantity"], 2)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertEqual(self.variant.stock, 10)
        self.assertIsNone(data["user"])

    def test_shipping_cost_calculation(self):
        self.settings_obj.shipping_cost = 50_000
        self.settings_obj.free_shipping_threshold = 1_000_000
        self.settings_obj.save()
        self.product.base_price = 200_000
        self.product.save()
        data = self._create_order(guest_mobile="09120000006")
        self.assertEqual(data["subtotal"], 200_000)
        self.assertEqual(data["shipping_cost"], 50_000)
        self.assertEqual(data["total_amount"], 250_000)

    def test_insufficient_stock_rejected_without_reservation(self):
        response = self.client.post(
            "/api/orders/",
            self._payload(items=[{"variant": self.variant.id, "quantity": 11}]),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 0)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_invalid_customer_fields_rejected(self):
        response = self.client.post(
            "/api/orders/", self._payload(guest_mobile="123"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.client.post(
            "/api/orders/", self._payload(guest_postal_code="123"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        payload = self._payload()
        payload.pop("guest_name")
        response = self.client.post("/api/orders/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_inactive_or_unpublished_variant_rejected(self):
        self.variant.is_active = False
        self.variant.save()
        response = self.client.post("/api/orders/", self._payload(), format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.variant.is_active = True
        self.variant.save()
        self.product.status = "draft"
        self.product.save()
        response = self.client.post("/api/orders/", self._payload(), format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_items_merged(self):
        data = self._create_order(
            items=[
                {"variant": self.variant.id, "quantity": 1},
                {"variant": self.variant.id, "quantity": 1},
            ],
            guest_mobile="09120000007",
        )
        self.assertEqual(len(data["items"]), 1)
        self.assertEqual(data["items"][0]["quantity"], 2)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)

    def test_authenticated_user_order_uses_profile(self):
        self.client.force_authenticate(self.user)
        payload = {"items": [{"variant": self.variant.id, "quantity": 1}]}
        response = self.client.post("/api/orders/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["user"], self.user.id)
        self.assertEqual(response.data["guest_mobile"], "09120000002")

    def test_coupon_applied_and_usage_counted(self):
        now = timezone.now()
        discount = DiscountCode.objects.create(
            code="KATONI10",
            type="percentage",
            value=10,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=30),
            min_order_amount=100_000,
            max_uses_per_user=1,
            is_active=True,
        )
        data = self._create_order(coupon_code="katoni10", guest_mobile="09120000008")
        self.assertEqual(data["discount_amount"], 50_000)
        self.assertEqual(data["total_amount"], 450_000)
        discount.refresh_from_db()
        self.assertEqual(discount.used_count, 1)

        # محدودیت استفاده هر کاربر (مهمان بر اساس موبایل)
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="KATONI10", guest_mobile="09120000008"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        # موبایل دیگر مجاز است
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="KATONI10", guest_mobile="09120000009"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_coupon_invalid_or_below_min_rejected(self):
        now = timezone.now()
        DiscountCode.objects.create(
            code="MIN500",
            type="fixed",
            value=10_000,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=30),
            min_order_amount=500_000,
            is_active=True,
        )
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="MIN500"), format="json"
        )
        # subtotal = 500,000 >= 500,000 so it is valid; use smaller price product
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.variant.refresh_from_db()
        self.variant.reserved_stock = 0
        self.variant.save()
        self.product.base_price = 100_000
        self.product.save()
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="MIN500", guest_mobile="09120000010"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="UNKNOWN", guest_mobile="09120000010"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_coupon_max_uses_exhausted(self):
        now = timezone.now()
        discount = DiscountCode.objects.create(
            code="ONCE",
            type="fixed",
            value=20_000,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=30),
            max_uses=1,
            max_uses_per_user=5,
            is_active=True,
        )
        self._create_order(coupon_code="ONCE", guest_mobile="09120000011")
        discount.refresh_from_db()
        self.assertEqual(discount.used_count, 1)
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="ONCE", guest_mobile="09120000012"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_idempotency_key_prevents_duplicate_orders(self):
        payload = self._payload(idempotency_key="idem-123", guest_mobile="09120000013")
        first = self.client.post("/api/orders/", payload, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self.client.post("/api/orders/", payload, format="json")
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(Order.objects.count(), 1)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 1)
        # همان کلید برای مالک دیگر قابل استفاده نیست
        third = self.client.post(
            "/api/orders/",
            self._payload(idempotency_key="idem-123", guest_mobile="09120000014"),
            format="json",
        )
        self.assertEqual(third.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 1)

    def test_track_order_by_number_and_mobile(self):
        order = self._create_order(guest_mobile="09120000015")
        response = self.client.post(
            "/api/orders/track/",
            {"order_number": order["order_number"], "mobile": "09120000015"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["order_number"], order["order_number"])
        self.assertNotIn("guest_token", response.data)

        response = self.client.post(
            "/api/orders/track/",
            {"order_number": order["order_number"], "mobile": "09120000016"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        response = self.client.post("/api/orders/track/", {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cancel_owner_releases_reservation(self):
        self.client.force_authenticate(self.user)
        order_data = self._create_order()
        response = self.client.post(
            f"/api/orders/{order_data['order_number']}/cancel/",
            {"reason": "انصراف"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["order"]["status"], "cancelled")
        self.assertEqual(response.data["order"]["inventory_state"], "released")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_order_access_isolated_between_users(self):
        self.client.force_authenticate(self.user)
        order_data = self._create_order()
        self.client.force_authenticate(self.other_user)
        response = self.client.get(f"/api/orders/{order_data['order_number']}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/orders/{order_data['order_number']}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_expire_stale_orders_releases_stock_and_cancels_transaction(self):
        order_data = self._create_order()
        order = Order.objects.get(pk=order_data["id"])
        PaymentTransaction.objects.create(
            order=order,
            transaction_id="KATONI-TX-EXP",
            amount=order.total_amount,
            status="pending",
        )
        Order.objects.filter(pk=order.pk).update(
            reservation_expires_at=timezone.now() - timedelta(minutes=1)
        )
        count = expire_stale_orders()
        self.assertEqual(count, 1)
        order.refresh_from_db()
        self.assertEqual(order.status, "cancelled")
        self.assertEqual(order.inventory_state, "released")
        self.assertEqual(order.payment_status, "cancelled")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(
            PaymentTransaction.objects.get(order=order).status, "cancelled"
        )

    def test_cancel_decrements_discount_usage(self):
        now = timezone.now()
        discount = DiscountCode.objects.create(
            code="BACK10",
            type="fixed",
            value=10_000,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=30),
            max_uses_per_user=1,
            is_active=True,
        )
        order_data = self._create_order(coupon_code="BACK10", guest_mobile="09120000017")
        discount.refresh_from_db()
        self.assertEqual(discount.used_count, 1)
        order = Order.objects.get(pk=order_data["id"])
        cancel_order(order, reason="لغو تست")
        discount.refresh_from_db()
        self.assertEqual(discount.used_count, 0)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        # می‌توان دوباره از کد استفاده کرد
        response = self.client.post(
            "/api/orders/", self._payload(coupon_code="BACK10", guest_mobile="09120000017"), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_confirm_paid_then_cancel_keeps_sold_inventory(self):
        order_data = self._create_order()
        order = Order.objects.get(pk=order_data["id"])
        confirm_order_paid(order)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, "successful")
        self.assertEqual(order.status, "pending_review")
        self.assertEqual(order.inventory_state, "sold")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 9)
        self.assertEqual(self.variant.reserved_stock, 0)
        cancel_order(order, reason="بازگشت")
        order.refresh_from_db()
        self.assertEqual(order.status, "cancelled")
        self.assertEqual(order.inventory_state, "sold")

    def test_admin_order_list_and_cancel_without_manual_payment(self):
        order_data = self._create_order()
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/admin/orders/").status_code, 403)

        self.client.force_authenticate(self.staff)
        listing = self.client.get("/api/admin/orders/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(listing.data["results"][0]["items_count"], 1)

        response = self.client.patch(
            f"/api/admin/orders/{order_data['id']}/",
            {"payment_status": "successful"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        order = Order.objects.get(pk=order_data["id"])
        self.assertEqual(order.payment_status, "pending")

        response = self.client.patch(
            f"/api/admin/orders/{order_data['id']}/",
            {"status": "cancelled", "cancellation_reason": "لغو ادمین"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["result"]["status"], "cancelled")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)

        # سفارش لغوشده قابل بازگردانی نیست
        response = self.client.patch(
            f"/api/admin/orders/{order_data['id']}/",
            {"status": "approved"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_non_super_staff_cannot_manage_other_staff_accounts(self):
        other_staff = User.objects.create_user(
            mobile="09120000018",
            password="SI_SECRET_PASSWORD_STAFF2X",
            is_staff=True,
        )
        self.client.force_authenticate(other_staff)

        response = self.client.patch(
            f"/api/admin/users/{self.staff.id}/",
            {"password": "SI_SECRET_PASSWORD_NEW1"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.staff.refresh_from_db()
        self.assertFalse(self.staff.check_password("SI_SECRET_PASSWORD_NEW1"))

        response = self.client.delete(f"/api/admin/users/{self.staff.id}/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(User.objects.filter(pk=self.staff.pk).exists())

        response = self.client.patch(
            f"/api/admin/users/{other_staff.id}/", {"is_staff": False}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        other_staff.refresh_from_db()
        self.assertTrue(other_staff.is_staff)

        response = self.client.post(
            "/api/admin/users/",
            {
                "mobile": "09120000019",
                "password": "SI_SECRET_PASSWORD_NEW2",
                "is_staff": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(User.objects.filter(mobile="09120000019").exists())

        response = self.client.patch(
            f"/api/admin/users/{other_staff.id}/", {"first_name": "کارمند"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        other_staff.refresh_from_db()
        self.assertEqual(other_staff.first_name, "کارمند")

        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/admin/users/{other_staff.id}/", {"first_name": "ویرایش مدیر"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_non_super_staff_cannot_change_other_user_password(self):
        other_staff = User.objects.create_user(
            mobile="09120000021",
            password="SI_SECRET_PASSWORD_STAFF2X",
            is_staff=True,
        )
        self.client.force_authenticate(other_staff)

        response = self.client.patch(
            f"/api/admin/users/{self.user.id}/",
            {"password": "SI_SECRET_PASSWORD_NEW9"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password("SI_SECRET_PASSWORD_NEW9"))

        # تغییر رمز خود کاربر کارمند مجاز است.
        response = self.client.patch(
            f"/api/admin/users/{other_staff.id}/",
            {"password": "SI_SECRET_PASSWORD_NEW9"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        other_staff.refresh_from_db()
        self.assertTrue(other_staff.check_password("SI_SECRET_PASSWORD_NEW9"))

        # مدیر ارشد می‌تواند رمز کاربر عادی را بازنشانی کند.
        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/admin/users/{self.user.id}/",
            {"password": "SI_SECRET_PASSWORD_NEW8"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("SI_SECRET_PASSWORD_NEW8"))

    def test_admin_cannot_move_unpaid_order_to_post_payment_status(self):
        order_data = self._create_order()
        self.client.force_authenticate(self.staff)
        for target in ("pending_review", "approved", "preparing", "shipped", "delivered"):
            response = self.client.patch(
                f"/api/admin/orders/{order_data['id']}/",
                {"status": target},
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        order = Order.objects.get(pk=order_data["id"])
        self.assertEqual(order.status, "awaiting_payment")
        self.assertEqual(order.payment_status, "pending")

        confirm_order_paid(order)
        response = self.client.patch(
            f"/api/admin/orders/{order_data['id']}/",
            {"status": "preparing"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["result"]["status"], "preparing")

        response = self.client.patch(
            f"/api/admin/orders/{order_data['id']}/",
            {"status": "awaiting_payment"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_product_patch_keeps_reserved_variants_safe(self):
        self._create_order(
            items=[{"variant": self.variant.id, "quantity": 2}],
            guest_mobile="09120000020",
        )
        self.client.force_authenticate(self.staff)
        payload = {
            "status": "published",
            "variants": [
                {
                    "id": self.variant.id,
                    "color": self.variant.color,
                    "size": self.variant.size,
                    "sku": self.variant.sku,
                    "stock": 1,
                    "price_modifier": 0,
                    "is_active": True,
                }
            ],
        }
        response = self.client.patch(
            f"/api/admin/products/{self.product.id}/", payload, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 10)
        self.assertEqual(self.variant.reserved_stock, 2)

        payload["variants"][0]["stock"] = 8
        response = self.client.patch(
            f"/api/admin/products/{self.product.id}/", payload, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(self.variant.reserved_stock, 2)

        # حذف واریانت دارای سفارش فعال نباید رکورد واریانت را پاک کند
        response = self.client.patch(
            f"/api/admin/products/{self.product.id}/",
            {"status": "draft", "variants": []},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(ProductVariant.objects.filter(pk=self.variant.pk).exists())
        self.variant.refresh_from_db()
        self.assertFalse(self.variant.is_active)
        self.assertEqual(self.variant.reserved_stock, 2)

    def test_admin_settings_and_public_settings(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/admin/settings/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["result"]["store_name"], "KATONI PURE")
        response = self.client.patch(
            "/api/admin/settings/",
            {"shipping_cost": 45_000, "free_shipping_threshold": 2_000_000, "phone": "09182751194"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["result"]["shipping_cost"], 45_000)

        self.client.force_authenticate(None)
        response = self.client.get("/api/store/settings/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["settings"]["phone"], "09182751194")

    def test_customer_order_history_timeline_and_shipment_tracking(self):
        self.client.force_authenticate(self.user)
        order_data = self._create_order(items=[{"variant": self.variant.id, "quantity": 1}])
        order = Order.objects.get(pk=order_data["id"])
        self.assertEqual(order.status_history.count(), 1)
        self.assertEqual(order.status_history.first().note, "ثبت سفارش")

        confirm_order_paid(order)
        order.refresh_from_db()
        self.assertIsNotNone(order.paid_at)
        self.assertEqual(order.status, "pending_review")

        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {"status": "preparing", "status_note": "آماده‌سازی سفارش"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        response = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {"status": "ready_to_ship"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["result"]["status"], "ready_to_ship")

        response = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {
                "status": "shipped",
                "carrier": "tipax",
                "tracking_code": "TIPAX-12345",
                "shipped_at": timezone.now().isoformat(),
                "admin_note": "بسته با دقت بسته‌بندی شد.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        result = response.data["result"]
        self.assertEqual(result["status"], "shipped")
        self.assertEqual(result["shipment"]["carrier"], "tipax")
        self.assertEqual(result["shipment"]["tracking_code"], "TIPAX-12345")
        self.assertIn("tipax.ir", result["shipment"]["tracking_url"])
        self.assertEqual(result["admin_note"], "بسته با دقت بسته‌بندی شد.")
        statuses = [h["to_status"] for h in result["status_history"]]
        self.assertIn("preparing", statuses)
        self.assertIn("ready_to_ship", statuses)
        self.assertIn("shipped", statuses)
        self.assertEqual(result["status_history"][-1]["changed_by_mobile"], self.staff.mobile)
        timeline = {item["key"]: item for item in result["timeline"]}
        self.assertTrue(timeline["created"]["completed"])
        self.assertTrue(timeline["paid"]["completed"])
        self.assertTrue(timeline["preparing"]["completed"])
        self.assertTrue(timeline["ready_to_ship"]["completed"])
        self.assertTrue(timeline["shipped"]["completed"])
        self.assertTrue(timeline["shipped"]["current"])

        # مشتری صاحب سفارش اطلاعات و کد رهگیری را می‌بیند
        self.client.force_authenticate(self.user)
        detail = self.client.get(f"/api/orders/{order.order_number}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["shipment"]["tracking_code"], "TIPAX-12345")
        self.assertEqual(detail.data["shipment"]["carrier_label"], "تیپاکس")
        self.assertNotIn("admin_note", detail.data)
        self.assertEqual(detail.data["items"][0]["size"], "39")
        self.assertEqual(detail.data["items"][0]["quantity"], 1)

        # مشتری دیگر دسترسی ندارد و مشتری نمی‌تواند وضعیت/رهگیری را تغییر دهد
        self.client.force_authenticate(self.other_user)
        self.assertEqual(
            self.client.get(f"/api/orders/{order.order_number}/").status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/admin/orders/{order.id}/",
                {"tracking_code": "HACK"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertTrue(
            self.client.patch(
                f"/api/orders/{order.order_number}/",
                {"status": "delivered", "tracking_code": "HACK"},
                format="json",
            ).status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND, status.HTTP_405_METHOD_NOT_ALLOWED)
        )
        order.refresh_from_db()
        self.assertEqual(order.status, "shipped")
        self.assertEqual(order.shipment.tracking_code, "TIPAX-12345")

    def test_guest_track_includes_shipment_without_guest_token(self):
        order_data = self._create_order(guest_mobile="09120000031")
        order = Order.objects.get(pk=order_data["id"])
        confirm_order_paid(order)
        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {
                "status": "shipped",
                "carrier": "post",
                "tracking_code": "POST-9988",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(None)
        tracked = self.client.post(
            "/api/orders/track/",
            {"order_number": order.order_number, "mobile": "09120000031"},
            format="json",
        )
        self.assertEqual(tracked.status_code, status.HTTP_200_OK)
        self.assertEqual(tracked.data["shipment"]["tracking_code"], "POST-9988")
        self.assertIn("post.ir", tracked.data["shipment"]["tracking_url"])
        self.assertNotIn("guest_token", tracked.data)
        self.assertTrue(any(item["key"] == "shipped" and item["completed"] for item in tracked.data["timeline"]))

    def test_admin_shipped_requires_tracking_and_history_note(self):
        order_data = self._create_order()
        order = Order.objects.get(pk=order_data["id"])
        confirm_order_paid(order)
        self.client.force_authenticate(self.staff)
        blocked = self.client.patch(
            f"/api/admin/orders/{order.id}/", {"status": "shipped"}, format="json"
        )
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)
        history_before = order.status_history.count()
        created = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {
                "carrier": "post",
                "tracking_code": "NEW-CODE-1",
                "shipment_notes": "تحویل به اداره پست",
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_200_OK)
        self.assertEqual(created.data["result"]["shipment"]["tracking_code"], "NEW-CODE-1")
        self.assertEqual(created.data["result"]["shipment"]["notes"], "تحویل به اداره پست")
        self.assertEqual(Order.objects.get(pk=order.pk).status_history.count(), history_before + 1)
        corrected = self.client.patch(
            f"/api/admin/orders/{order.id}/",
            {"tracking_code": "NEW-CODE-2", "status": "shipped"},
            format="json",
        )
        self.assertEqual(corrected.status_code, status.HTTP_200_OK)
        self.assertEqual(corrected.data["result"]["shipment"]["tracking_code"], "NEW-CODE-2")
        self.assertEqual(corrected.data["result"]["status"], "shipped")

    def test_admin_orders_search_filter_and_customer_management(self):
        self.client.force_authenticate(self.user)
        order_data = self._create_order(
            items=[{"variant": self.variant.id, "quantity": 1}],
            guest_name="خریدار تست",
        )
        self.client.force_authenticate(self.staff)

        by_q = self.client.get("/api/admin/orders/", {"q": order_data["order_number"]})
        self.assertEqual(by_q.status_code, status.HTTP_200_OK)
        self.assertEqual(by_q.data["count"], 1)
        by_mobile = self.client.get("/api/admin/orders/", {"q": "09120000002"})
        self.assertEqual(by_mobile.status_code, status.HTTP_200_OK)
        self.assertEqual(by_mobile.data["count"], 1)
        by_customer = self.client.get("/api/admin/orders/", {"customer": self.user.id})
        self.assertEqual(by_customer.data["count"], 1)
        by_guest = self.client.get("/api/admin/orders/", {"customer": self.other_user.id})
        self.assertEqual(by_guest.data["count"], 0)
        by_status = self.client.get("/api/admin/orders/", {"status": "awaiting_payment"})
        self.assertEqual(by_status.data["count"], 1)
        bad_date = self.client.get("/api/admin/orders/", {"date_from": "not-a-date"})
        self.assertEqual(bad_date.status_code, status.HTTP_400_BAD_REQUEST)
        future = self.client.get("/api/admin/orders/", {"date_from": "2099-01-01"})
        self.assertEqual(future.data["count"], 0)

        customers = self.client.get("/api/admin/customers/", {"q": "09120000002"})
        self.assertEqual(customers.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(customers.data["count"], 1)
        row = next(item for item in customers.data["results"] if item["id"] == self.user.id)
        self.assertEqual(row["order_count"], 1)
        self.assertEqual(row["total_spent"], 0)

        detail = self.client.get(f"/api/admin/customers/{self.user.id}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail.data["result"]["orders"]), 1)
        self.assertEqual(detail.data["result"]["orders"][0]["order_number"], order_data["order_number"])

        deactivate = self.client.patch(
            f"/api/admin/customers/{self.user.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(deactivate.status_code, status.HTTP_200_OK)
        self.assertFalse(deactivate.data["result"]["is_active"])
        self.assertFalse(User.objects.get(pk=self.user.id).is_active)
        reactivate = self.client.patch(
            f"/api/admin/customers/{self.user.id}/", {"is_active": True}, format="json"
        )
        self.assertEqual(reactivate.status_code, status.HTTP_200_OK)
        self.assertTrue(reactivate.data["result"]["is_active"])

        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/admin/customers/").status_code, status.HTTP_403_FORBIDDEN)

    def test_authenticated_order_can_use_saved_address_snapshot(self):
        from apps.accounts.models import Address

        self.client.force_authenticate(self.user)
        address = Address.objects.create(
            user=self.user,
            title="دفتر",
            recipient_name="گیرنده دفتر",
            recipient_mobile="09120000123",
            province="تهران",
            city="تهران",
            address="خیابان ولیعصر، پلاک ۲۰، واحد ۳",
            postal_code="1112223334",
            is_default=True,
        )
        response = self.client.post(
            "/api/orders/",
            {
                "address_id": address.id,
                "items": [{"variant": self.variant.id, "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["guest_name"], "گیرنده دفتر")
        self.assertEqual(response.data["guest_mobile"], "09120000123")
        self.assertEqual(response.data["guest_postal_code"], "1112223334")

        self.client.force_authenticate(self.other_user)
        forbidden = self.client.post(
            "/api/orders/",
            {
                "address_id": address.id,
                "items": [{"variant": self.variant.id, "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reserved_stock_exhaustion_blocks_second_order(self):
        self.variant.stock = 2
        self.variant.save(update_fields=["stock"])
        first = self.client.post(
            "/api/orders/",
            self._payload(items=[{"variant": self.variant.id, "quantity": 2}]),
            format="json",
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        second = self.client.post(
            "/api/orders/",
            self._payload(
                items=[{"variant": self.variant.id, "quantity": 1}],
                guest_mobile="09120000099",
            ),
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 1)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)

        public_detail = self.client.get(
            f"/api/catalog/products/{self.product.slug}/"
        )
        self.assertEqual(public_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(public_detail.data["variants"], [])
        self.assertFalse(public_detail.data["in_stock"])
        self.assertFalse(public_detail.data["is_purchasable"])

        order = Order.objects.get(pk=first.data["id"])
        cancel_order(order, reason="لغو برای آزادسازی")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        public_after = self.client.get(
            f"/api/catalog/products/{self.product.slug}/"
        )
        self.assertEqual(len(public_after.data["variants"]), 1)

    def test_paid_order_records_final_stock_for_each_size_independently(self):
        other_size = ProductVariant.objects.create(
            product=self.product,
            color="نقره‌ای",
            color_hex="#C0C0C0",
            size="40",
            sku="ADIDAS-SLV-40",
            stock=4,
            is_active=True,
        )
        response = self.client.post(
            "/api/orders/",
            self._payload(
                items=[
                    {"variant": self.variant.id, "quantity": 2},
                    {"variant": other_size.id, "quantity": 3},
                ]
            ),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.variant.refresh_from_db()
        other_size.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertEqual(other_size.reserved_stock, 3)

        order = Order.objects.get(pk=response.data["id"])
        confirm_order_paid(order)
        self.variant.refresh_from_db()
        other_size.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(other_size.stock, 1)
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(other_size.reserved_stock, 0)

        # سایز ۴۰ موجود است و سایز ۳۹ هنوز قابل خرید است؛ هر دو در نمای عمومی می‌مانند.
        public_detail = self.client.get(f"/api/catalog/products/{self.product.slug}/")
        self.assertEqual(
            {v["size"] for v in public_detail.data["variants"]}, {"39", "40"}
        )
