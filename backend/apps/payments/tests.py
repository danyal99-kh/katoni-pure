"""تست‌های درگاه پرداخت و چرخه تایید سفارش KATONI PURE."""

from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.catalog.models import Brand, Category, Product, ProductVariant
from apps.core.models import StoreSetting
from apps.orders.models import Order
from apps.orders.services import confirm_order_paid
from . import gateway
from .gateway import PaymentConfigurationError
from .models import PaymentTransaction

PAYMENT_SETTINGS = dict(
    PAYMENT_PROVIDER="zarinpal",
    PAYMENT_MERCHANT_ID="merchant-test-id",
    PAYMENT_CALLBACK_URL="http://testserver/api/payments/callback/",
    PAYMENT_RETURN_URL="http://localhost:3000/payment/result",
)

AUTHORITY = "A00000000000000000000000000000000001"
REQ_RESULT = {
    "provider": "zarinpal",
    "authority": AUTHORITY,
    "payment_url": f"https://payment.zarinpal.com/pg/StartPay/{AUTHORITY}",
    "raw": {"data": {"code": 100, "authority": AUTHORITY}},
}


class PaymentTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.category = Category.objects.create(name="تست", slug="test", is_active=True)
        self.brand = Brand.objects.create(name="تست", slug="test-brand", is_active=True)
        self.product = Product.objects.create(
            name="تست پرداخت",
            slug="test-payment-shoe",
            description="تست",
            category=self.category,
            brand=self.brand,
            gender="male",
            base_price=500_000,
            status="published",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            color="آبی",
            size="40",
            sku="TEST-PAY-40",
            stock=10,
            is_active=True,
        )
        self.settings_obj = StoreSetting.load()

    def _create_order(self, quantity=1):
        response = self.client.post(
            "/api/orders/",
            {
                "guest_name": "پرداخت تست",
                "guest_mobile": "09120000030",
                "guest_province": "تهران",
                "guest_city": "تهران",
                "guest_address": "خیابان تست",
                "guest_postal_code": "1234567890",
                "items": [{"variant": self.variant.id, "quantity": quantity}],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def _initiate(self, order, token=None):
        return self.client.post(
            "/api/payments/initiate/",
            {
                "order_id": order["id"],
                "guest_token": order.get("guest_token") if token is None else token,
            },
            format="json",
        )

    @override_settings(PAYMENT_PROVIDER="", PAYMENT_MERCHANT_ID="", PAYMENT_CALLBACK_URL="")
    def test_initiate_without_gateway_never_fakes_success(self):
        order = self._create_order()
        response = self._initiate(order)
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(response.data["success"])
        self.assertNotIn("payment_url", response.data)

        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "cancelled")
        self.assertEqual(db_order.payment_status, "failed")
        self.assertEqual(db_order.inventory_state, "released")
        tx = PaymentTransaction.objects.get(order=db_order)
        self.assertEqual(tx.status, "failed")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(self.variant.stock, 10)

    @override_settings(**PAYMENT_SETTINGS)
    def test_initiate_requires_valid_guest_token(self):
        order = self._create_order()
        response = self._initiate(order, token="wrong-token")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        response = self.client.post(
            "/api/payments/initiate/", {"order_id": order["id"]}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "awaiting_payment")
        self.assertEqual(PaymentTransaction.objects.count(), 0)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_initiate_creates_gateway_transaction_and_keeps_reservation(self, request_mock):
        order = self._create_order(quantity=2)
        response = self._initiate(order)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        self.assertEqual(response.data["payment_url"], REQ_RESULT["payment_url"])
        self.assertEqual(request_mock.call_count, 1)
        self.assertEqual(request_mock.call_args.kwargs["amount_toman"], 1_000_000)

        tx = PaymentTransaction.objects.get(order_id=order["id"])
        self.assertEqual(tx.status, "pending")
        self.assertEqual(tx.reference_id, AUTHORITY)
        self.assertEqual(tx.amount, 1_000_000)
        # پرداخت هنوز موفق نشده؛ موجودی فقط رزرو است
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 10)
        self.assertEqual(self.variant.reserved_stock, 2)
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.payment_status, "pending")
        self.assertEqual(db_order.inventory_state, "reserved")

        # درخواست مجدد همان تراکنش در انتظار را برمی‌گرداند
        again = self._initiate(order)
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data["payment_url"], REQ_RESULT["payment_url"])
        self.assertEqual(request_mock.call_count, 1)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_verified_success_confirms_sale_idempotently(self, request_mock, verify_mock):
        verify_mock.return_value = {
            "verified": True,
            "provider": "zarinpal",
            "code": 100,
            "ref_id": "REF-12345",
            "card_pan": "603799******1234",
        }
        order = self._create_order(quantity=2)
        initiate = self._initiate(order)
        tx_id = initiate.data["transaction_id"]

        response = self.client.get(
            "/api/payments/callback/",
            {"Authority": AUTHORITY, "Status": "OK"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        self.assertEqual(verify_mock.call_count, 1)

        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "pending_review")
        self.assertEqual(db_order.payment_status, "successful")
        self.assertEqual(db_order.inventory_state, "sold")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(self.variant.reserved_stock, 0)

        tx = PaymentTransaction.objects.get(transaction_id=tx_id)
        self.assertEqual(tx.status, "successful")
        self.assertEqual(tx.reference_id, AUTHORITY)
        self.assertEqual(tx.callback_data["ref_id"], "REF-12345")

        # فراخوانی دوباره callback نباید فروش را دوباره اعمال کند
        again = self.client.get(
            "/api/payments/callback/",
            {"tx": tx_id, "Authority": AUTHORITY, "Status": "OK"},
        )
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertTrue(again.data["success"])
        self.assertEqual(verify_mock.call_count, 1)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(self.variant.reserved_stock, 0)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_status_endpoint_returns_server_truth(self, request_mock, verify_mock):
        verify_mock.return_value = {
            "verified": True,
            "provider": "zarinpal",
            "code": 100,
            "ref_id": "REF-STATUS",
            "card_pan": "",
        }
        order = self._create_order()
        initiate = self._initiate(order)
        tx_id = initiate.data["transaction_id"]

        response = self.client.get(
            "/api/payments/status/",
            {"transaction_id": tx_id, "order_number": order["order_number"]},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "pending")
        self.assertFalse(response.data["verified"])

        wrong = self.client.get(
            "/api/payments/status/",
            {"transaction_id": tx_id, "order_number": "FRV-WRONG"},
        )
        self.assertEqual(wrong.status_code, status.HTTP_404_NOT_FOUND)

        self.assertEqual(
            self.client.get("/api/payments/status/").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(
                "/api/payments/status/", {"transaction_id": "KATONI-UNKNOWN"}
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        self.client.get(
            "/api/payments/callback/", {"Authority": AUTHORITY, "Status": "OK"}
        )
        verified = self.client.get(
            "/api/payments/status/", {"transaction_id": tx_id}
        )
        self.assertEqual(verified.status_code, status.HTTP_200_OK)
        self.assertEqual(verified.data["status"], "successful")
        self.assertEqual(verified.data["payment_status"], "successful")
        self.assertTrue(verified.data["verified"])

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_verified_payment_after_reservation_deadline_still_confirms_sale(
        self, request_mock, verify_mock
    ):
        verify_mock.return_value = {
            "verified": True,
            "provider": "zarinpal",
            "code": 100,
            "ref_id": "REF-LATE",
            "card_pan": "",
        }
        order = self._create_order()
        self._initiate(order)
        Order.objects.filter(pk=order["id"]).update(
            reservation_expires_at=timezone.now() - timedelta(minutes=5)
        )
        response = self.client.get(
            "/api/payments/callback/", {"Authority": AUTHORITY, "Status": "OK"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "pending_review")
        self.assertEqual(db_order.payment_status, "successful")
        self.assertEqual(db_order.inventory_state, "sold")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 9)
        self.assertEqual(self.variant.reserved_stock, 0)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_nok_releases_reservation(self, request_mock, verify_mock):
        order = self._create_order()
        self._initiate(order)
        response = self.client.get(
            "/api/payments/callback/",
            {"Authority": AUTHORITY, "Status": "NOK"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["success"])
        verify_mock.assert_not_called()
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "cancelled")
        self.assertEqual(db_order.payment_status, "cancelled")
        self.assertEqual(db_order.inventory_state, "released")
        tx = PaymentTransaction.objects.get(order=db_order)
        self.assertEqual(tx.status, "cancelled")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(self.variant.stock, 10)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_unverified_releases_reservation(self, request_mock, verify_mock):
        verify_mock.return_value = {"verified": False, "message": "ناموفق"}
        order = self._create_order()
        self._initiate(order)
        response = self.client.get(
            "/api/payments/callback/", {"Authority": AUTHORITY, "Status": "OK"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["success"])
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "cancelled")
        self.assertEqual(db_order.payment_status, "failed")
        self.assertEqual(db_order.inventory_state, "released")
        tx = PaymentTransaction.objects.get(order=db_order)
        self.assertEqual(tx.status, "failed")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_rejects_mismatched_authority(self, request_mock, verify_mock):
        order = self._create_order()
        initiate = self._initiate(order)
        response = self.client.get(
            "/api/payments/callback/",
            {"tx": initiate.data["transaction_id"], "Authority": "FAKE", "Status": "OK"},
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data["success"])
        verify_mock.assert_not_called()
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.payment_status, "pending")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 1)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_amount_mismatch_fails(self, request_mock, verify_mock):
        verify_mock.return_value = {"verified": True, "code": 100, "ref_id": "R1"}
        order = self._create_order()
        self._initiate(order)
        tx = PaymentTransaction.objects.get(order_id=order["id"])
        tx.amount = 100_000
        tx.save(update_fields=["amount"])
        response = self.client.get(
            "/api/payments/callback/", {"Authority": AUTHORITY, "Status": "OK"}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data["success"])
        tx.refresh_from_db()
        self.assertEqual(tx.status, "failed")
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "cancelled")
        self.assertEqual(db_order.inventory_state, "released")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(self.variant.stock, 10)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.verify_payment")
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_unknown_transaction_returns_404(self, request_mock, verify_mock):
        response = self.client.get(
            "/api/payments/callback/", {"Authority": "UNKNOWN", "Status": "OK"}
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        verify_mock.assert_not_called()

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_initiate_rejects_already_paid_order(self, request_mock):
        order = self._create_order()
        db_order = Order.objects.get(pk=order["id"])
        confirm_order_paid(db_order)
        response = self._initiate(order)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data["success"])
        self.assertEqual(request_mock.call_count, 0)

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway.request_payment", return_value=REQ_RESULT)
    def test_callback_redirects_browser_to_frontend_result(self, request_mock):
        order = self._create_order()
        self._initiate(order)
        with patch("apps.payments.gateway.verify_payment", return_value={"verified": False, "message": "x"}):
            response = self.client.get(
                "/api/payments/callback/",
                {"Authority": AUTHORITY, "Status": "OK"},
                HTTP_ACCEPT="text/html,application/xhtml+xml",
            )
        self.assertEqual(response.status_code, 302)
        self.assertIn("/payment/result", response["Location"])
        self.assertIn("status=failed", response["Location"])


class GatewayUnitTests(TestCase):
    @override_settings(PAYMENT_PROVIDER="placeholder", PAYMENT_MERCHANT_ID="")
    def test_unconfigured_provider_raises_before_network(self):
        with self.assertRaises(PaymentConfigurationError):
            gateway.request_payment(
                amount_toman=1000,
                description="تست",
                callback_url="http://example.com/cb",
            )

    @override_settings(
        PAYMENT_PROVIDER="zarinpal",
        PAYMENT_MERCHANT_ID="",
        PAYMENT_CALLBACK_URL="http://example.com/cb",
    )
    def test_missing_merchant_raises(self):
        with self.assertRaises(PaymentConfigurationError):
            gateway.request_payment(amount_toman=1000, description="تست")

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway._post_json")
    def test_verify_amount_in_rial_and_accepts_code_101(self, post_mock):
        post_mock.return_value = {
            "data": {"code": 101, "ref_id": "123456", "card_pan": "603799******1234"}
        }
        result = gateway.verify_payment(authority=AUTHORITY, amount_toman=25_000)
        self.assertTrue(result["verified"])
        self.assertEqual(result["ref_id"], "123456")
        payload = post_mock.call_args.args[1]
        self.assertEqual(payload["amount"], 250_000)
        self.assertEqual(payload["authority"], AUTHORITY)
        self.assertEqual(payload["merchant_id"], "merchant-test-id")

    @override_settings(**PAYMENT_SETTINGS)
    @patch("apps.payments.gateway._post_json")
    def test_verify_failed_code_returns_not_verified(self, post_mock):
        post_mock.return_value = {"errors": {"message": "Transaction failed", "code": -51}}
        result = gateway.verify_payment(authority=AUTHORITY, amount_toman=25_000)
        self.assertFalse(result["verified"])
