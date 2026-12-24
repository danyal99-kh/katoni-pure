"""تست‌های جامع پرداخت کارت‌به‌کارت با تایید مدیر."""

import io
import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import Brand, Category, Product, ProductVariant
from apps.core.models import AuditLog, CustomerNotification, StoreSetting
from apps.orders.models import Order, OrderStatusHistory
from apps.payments.models import (
    CardTransferPayment,
    CardTransferPaymentStatusHistory,
)
from apps.payments.storage import private_receipt_storage


def image_bytes(fmt="JPEG", size=(120, 90), color=(220, 20, 60)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


class CardPaymentTestBase(TestCase):
    def setUp(self):
        self.tmpdir = tempfile.mkdtemp(prefix="katoni-private-media-")
        self.addCleanup(shutil.rmtree, self.tmpdir, ignore_errors=True)
        self.settings_override = override_settings(PRIVATE_MEDIA_ROOT=self.tmpdir)
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)

        self.client = APIClient()
        self.admin_client = APIClient()
        self.staff = User.objects.create_user(
            mobile="09120000090",
            password="AdminStrongPass123!",
            is_staff=True,
            is_superuser=True,
        )
        self.admin_client.force_authenticate(user=self.staff)

        self.user = User.objects.create_user(
            mobile="09120000091",
            password="UserStrongPass123!",
            first_name="سارا",
            last_name="احمدی",
            email="sara@example.test",
        )
        self.user.province = "تهران"
        self.user.city = "تهران"
        self.user.default_address = "خیابان تست، پلاک ۱۲، واحد ۳"
        self.user.postal_code = "1234567890"
        self.user.save()
        self.other_user = User.objects.create_user(
            mobile="09120000092",
            password="OtherStrongPass123!",
            first_name="مریم",
            last_name="کریمی",
        )
        self.user_client = APIClient()
        self.user_client.force_authenticate(user=self.user)
        self.other_client = APIClient()
        self.other_client.force_authenticate(user=self.other_user)
        self.guest_client = APIClient()

        self.category = Category.objects.create(name="زنانه", slug="women-card", is_active=True)
        self.brand = Brand.objects.create(name="کتونی", slug="katoni-card", is_active=True)
        self.product = Product.objects.create(
            name="کتانی تست کارت‌به‌کارت",
            slug="card-payment-shoe",
            description="تست",
            category=self.category,
            brand=self.brand,
            gender="female",
            base_price=500_000,
            status="published",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            color="سفید",
            size="38",
            sku="CARD-TEST-38",
            stock=10,
            is_active=True,
        )
        self.store_setting = StoreSetting.load()
        self.store_setting.card_payment_enabled = True
        self.store_setting.card_payment_account_name = "سارا احمدی"
        self.store_setting.card_payment_bank_name = "بانک ملت"
        self.store_setting.card_payment_card_number = "6104337812345678"
        self.store_setting.card_payment_instructions = "لطفاً مبلغ دقیق را واریز و رسید را بارگذاری کنید."
        self.store_setting.save()

    def create_user_order(self, client=None, quantity=1):
        client = client or self.user_client
        response = client.post(
            "/api/orders/",
            {"items": [{"variant": self.variant.id, "quantity": quantity}]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data

    def create_guest_order(self, quantity=1):
        response = self.guest_client.post(
            "/api/orders/",
            {
                "guest_name": "مهمان تست",
                "guest_mobile": "09121112233",
                "guest_province": "تهران",
                "guest_city": "تهران",
                "guest_address": "خیابان مهمان، پلاک ۵",
                "guest_postal_code": "1234567890",
                "items": [{"variant": self.variant.id, "quantity": quantity}],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data

    def start_payment(self, order, client=None, **extra):
        payload = {"order_id": order["id"]}
        if order.get("guest_token"):
            payload["guest_token"] = order["guest_token"]
        payload.update(extra)
        client = client or self.user_client
        return client.post("/api/payments/card/start/", payload, format="json")

    def submit_payment(
        self,
        payment_id,
        *,
        client=None,
        order=None,
        paid_amount=None,
        receipt_bytes=None,
        receipt_name="receipt.jpg",
        receipt_type="image/jpeg",
        include_receipt=True,
        **extra,
    ):
        client = client or self.user_client
        expected = paid_amount
        if expected is None and order is not None:
            expected = order["total_amount"]
        data = {
            "paid_amount": str(expected if expected is not None else 0),
            "tracking_code": extra.pop("tracking_code", "123456789"),
            "paid_at": extra.pop("paid_at", timezone.now().isoformat()),
        }
        if order and order.get("guest_token"):
            data["guest_token"] = order["guest_token"]
        data.update(extra)
        if include_receipt:
            data["receipt"] = SimpleUploadedFile(
                receipt_name,
                receipt_bytes if receipt_bytes is not None else image_bytes(),
                content_type=receipt_type,
            )
        return client.post(
            f"/api/payments/card/{payment_id}/submit/", data, format="multipart"
        )


class CardPaymentAdminSettingsTests(CardPaymentTestBase):
    def test_public_settings_exposes_card_config_only_when_enabled(self):
        self.store_setting.card_payment_enabled = False
        self.store_setting.save()
        response = self.client.get("/api/store/settings/")
        self.assertEqual(response.status_code, 200)
        card = response.data["settings"]["card_payment"]
        self.assertFalse(card["enabled"])
        self.assertEqual(card["card_number"], "")

        response = self.client.get("/api/payments/card/settings/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["card_payment"]["enabled"])

        self.store_setting.card_payment_enabled = True
        self.store_setting.save()
        response = self.client.get("/api/store/settings/")
        card = response.data["settings"]["card_payment"]
        self.assertTrue(card["enabled"])
        self.assertEqual(card["card_number"], "6104337812345678")
        self.assertEqual(card["account_name"], "سارا احمدی")
        self.assertEqual(card["bank_name"], "بانک ملت")

    def test_admin_settings_validation_and_toggle(self):
        url = "/api/admin/settings/"
        # فعال‌سازی بدون اطلاعات کارت باید رد شود
        res = self.admin_client.patch(
            url,
            {
                "card_payment_enabled": True,
                "card_payment_account_name": "",
                "card_payment_bank_name": "",
                "card_payment_card_number": "",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        res = self.admin_client.patch(
            url,
            {
                "card_payment_enabled": True,
                "card_payment_account_name": "فروشگاه کتونی",
                "card_payment_bank_name": "بانک سامان",
                "card_payment_card_number": "۶۲۱۹-۸۶۱۹-۱۲۳۴-۵۶۷۸",
                "card_payment_instructions": "مبلغ سفارش را دقیقاً واریز کنید.",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        result = res.data["result"]
        self.assertTrue(result["card_payment_enabled"])
        self.assertEqual(result["card_payment_card_number"], "6219861912345678")
        self.assertTrue(result["card_payment_available"])

        # شماره کارت نامعتبر
        res = self.admin_client.patch(
            url, {"card_payment_card_number": "1234"}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # غیرفعال‌سازی باعث مخفی شدن اطلاعات در API عمومی می‌شود
        res = self.admin_client.patch(
            url, {"card_payment_enabled": False}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        public = self.client.get("/api/store/settings/").data["settings"]["card_payment"]
        self.assertFalse(public["enabled"])
        self.assertEqual(public["card_number"], "")

    def test_admin_settings_requires_staff(self):
        res = self.user_client.patch(
            "/api/admin/settings/", {"card_payment_enabled": True}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_start_rejected_when_card_payment_disabled(self):
        self.store_setting.card_payment_enabled = False
        self.store_setting.save()
        order = self.create_user_order()
        res = self.start_payment(order)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("فعال", res.data["error"])


class CardPaymentFlowTests(CardPaymentTestBase):
    def test_full_flow_submit_review_and_approve_once(self):
        order = self.create_user_order(quantity=2)
        self.assertEqual(order["total_amount"], 1_000_000)

        start = self.start_payment(order)
        self.assertEqual(start.status_code, status.HTTP_201_CREATED, start.data)
        payment = start.data["payment"]
        self.assertEqual(payment["status"], "awaiting_payment")
        self.assertEqual(payment["expected_amount"], 1_000_000)
        self.assertEqual(payment["order_number"], order["order_number"])
        payment_id = payment["id"]

        submitted = self.submit_payment(
            payment_id, order=order, tracking_code="TRK-9988"
        )
        self.assertEqual(submitted.status_code, status.HTTP_201_CREATED, submitted.data)
        self.assertTrue(submitted.data["success"])
        self.assertEqual(submitted.data["status"], "pending_review")
        self.assertEqual(submitted.data["order_number"], order["order_number"])
        self.assertFalse(submitted.data["amount_mismatch"])
        detail = submitted.data["payment"]
        self.assertEqual(detail["paid_amount"], 1_000_000)
        self.assertEqual(detail["tracking_code"], "TRK-9988")
        self.assertEqual(detail["expected_amount"], 1_000_000)
        self.assertTrue(detail["has_receipt"])

        # سفارش تا تایید مدیر پرداخت‌شده نیست و موجودی همچنان رزرو است
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "awaiting_payment")
        self.assertEqual(db_order.payment_status, "pending")
        self.assertEqual(db_order.inventory_state, "reserved")
        self.assertIsNone(db_order.paid_at)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertEqual(self.variant.stock, 10)

        # ذخیره امن رسید در مسیر خصوصی (نه media عمومی)
        stored = CardTransferPayment.objects.get(pk=payment_id)
        self.assertTrue(stored.has_receipt)
        self.assertTrue(stored.receipt_image.name.startswith("receipts/"))
        self.assertTrue(stored.receipt_image.name.endswith(".jpg"))
        full_path = private_receipt_storage.path(stored.receipt_image.name)
        self.assertTrue(full_path.startswith(self.tmpdir))
        with self.assertRaises(ValueError):
            stored.receipt_image.url

        # اعلان ثبت موفقیت‌آمیز رسید
        self.assertEqual(
            CustomerNotification.objects.filter(
                user=self.user, kind="card_payment_submitted"
            ).count(),
            1,
        )

        # ارسال مجدد رسید همان درخواست (idempotent)
        again = self.submit_payment(payment_id, order=order)
        self.assertEqual(again.status_code, status.HTTP_200_OK, again.data)
        self.assertTrue(again.data["reused"])
        self.assertEqual(CardTransferPayment.objects.count(), 1)
        self.assertEqual(
            CustomerNotification.objects.filter(
                user=self.user, kind="card_payment_submitted"
            ).count(),
            1,
        )
        # شروع مجدد پرداخت در حین بررسی نیز همان درخواست را برمی‌گرداند
        restart = self.start_payment(order)
        self.assertEqual(restart.status_code, status.HTTP_200_OK)
        self.assertTrue(restart.data["reused"])
        self.assertEqual(restart.data["payment"]["id"], payment_id)

        # لیست مدیریت و فیلترها
        admin_list = self.admin_client.get(
            f"/api/admin/card-payments/?status=pending_review&q={order['order_number']}"
        )
        self.assertEqual(admin_list.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_list.data["count"], 1)
        self.assertEqual(admin_list.data["tab_counts"]["pending_review"], 1)
        self.assertEqual(admin_list.data["results"][0]["id"], payment_id)
        self.assertEqual(admin_list.data["results"][0]["expected_amount"], 1_000_000)

        detail_res = self.admin_client.get(f"/api/admin/card-payments/{payment_id}/")
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            len(detail_res.data["result"]["status_history"]), 2
        )

        # دریافت تصویر رسید توسط مدیر
        receipt_res = self.admin_client.get(
            f"/api/admin/card-payments/{payment_id}/receipt/"
        )
        self.assertEqual(receipt_res.status_code, status.HTTP_200_OK)
        self.assertEqual(receipt_res["Content-Type"], "image/jpeg")
        self.assertEqual(receipt_res["X-Content-Type-Options"], "nosniff")
        self.assertIn("private", receipt_res["Cache-Control"])
        body = b"".join(receipt_res.streaming_content)
        self.assertTrue(body.startswith(b"\xff\xd8\xff"))

        # تایید توسط مدیر
        approve = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/approve/",
            {"note": "واریز تایید شد"},
            format="json",
        )
        self.assertEqual(approve.status_code, status.HTTP_200_OK, approve.data)
        self.assertTrue(approve.data["changed"])
        self.assertEqual(approve.data["result"]["status"], "approved")
        self.assertEqual(approve.data["result"]["reviewed_by_name"], self.staff.get_full_name())

        db_order.refresh_from_db()
        self.assertEqual(db_order.status, "pending_review")
        self.assertEqual(db_order.payment_status, "successful")
        self.assertEqual(db_order.inventory_state, "sold")
        self.assertIsNotNone(db_order.paid_at)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(self.variant.reserved_stock, 0)

        approved_payment = CardTransferPayment.objects.get(pk=payment_id)
        self.assertEqual(approved_payment.status, "approved")
        self.assertEqual(approved_payment.reviewed_by_id, self.staff.id)
        self.assertIsNotNone(approved_payment.reviewed_at)
        self.assertEqual(
            CardTransferPaymentStatusHistory.objects.filter(
                payment_id=payment_id, to_status="approved"
            ).count(),
            1,
        )
        self.assertTrue(
            OrderStatusHistory.objects.filter(
                order=db_order, note__icontains="تایید پرداخت کارت‌به‌کارت"
            ).exists()
        )
        self.assertEqual(
            CustomerNotification.objects.filter(
                user=self.user, kind="card_payment_approved"
            ).count(),
            1,
        )
        self.assertTrue(
            AuditLog.objects.filter(action="card_payment_approved").exists()
        )

        # تایید دوباره: idempotent، بدون تکرار رویداد/اعلان/فروش
        history_count = OrderStatusHistory.objects.filter(order=db_order).count()
        approve_again = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/approve/",
            {"note": "تکرار"},
            format="json",
        )
        self.assertEqual(approve_again.status_code, status.HTTP_200_OK)
        self.assertFalse(approve_again.data["changed"])
        self.assertEqual(
            OrderStatusHistory.objects.filter(order=db_order).count(), history_count
        )
        self.assertEqual(
            CustomerNotification.objects.filter(
                user=self.user, kind="card_payment_approved"
            ).count(),
            1,
        )
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)

        # اعلان‌های درون‌پنلی مشتری
        notif = self.user_client.get("/api/notifications/")
        self.assertEqual(notif.status_code, status.HTTP_200_OK)
        self.assertEqual(notif.data["unread_count"], 2)
        self.assertEqual(notif.data["count"], 2)
        first_id = notif.data["results"][0]["id"]
        read = self.user_client.post(f"/api/notifications/{first_id}/read/")
        self.assertEqual(read.status_code, status.HTTP_200_OK)
        self.assertEqual(read.data["unread_count"], 1)
        # کاربر دیگر به اعلان دسترسی ندارد
        forbidden = self.other_client.post(f"/api/notifications/{first_id}/read/")
        self.assertEqual(forbidden.status_code, status.HTTP_404_NOT_FOUND)
        read_all = self.user_client.post("/api/notifications/read-all/")
        self.assertEqual(read_all.status_code, status.HTTP_200_OK)
        self.assertEqual(read_all.data["unread_count"], 0)

        # پس از تایید، ارسال/شروع مجدد پرداخت مجاز نیست
        blocked = self.start_payment(order)
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_requires_reason_resets_order_and_allows_reupload(self):
        order = self.create_user_order()
        start = self.start_payment(order)
        payment_id = start.data["payment"]["id"]
        submit = self.submit_payment(payment_id, order=order)
        self.assertEqual(submit.status_code, status.HTTP_201_CREATED)

        # بدون دلیل رد نمی‌شود
        no_reason = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/reject/", {}, format="json"
        )
        self.assertEqual(no_reason.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            CardTransferPayment.objects.get(pk=payment_id).status, "pending_review"
        )

        reject = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/reject/",
            {"reason": "تصویر رسید ناخوانا است."},
            format="json",
        )
        self.assertEqual(reject.status_code, status.HTTP_200_OK, reject.data)
        self.assertTrue(reject.data["changed"])
        self.assertEqual(reject.data["result"]["status"], "rejected")
        self.assertEqual(
            reject.data["result"]["rejection_reason"], "تصویر رسید ناخوانا است."
        )

        db_payment = CardTransferPayment.objects.get(pk=payment_id)
        self.assertEqual(db_payment.status, "rejected")
        self.assertEqual(db_payment.reviewed_by_id, self.staff.id)
        self.assertTrue(db_payment.has_receipt)  # اطلاعات قبلی حذف نمی‌شود
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.status, "awaiting_payment")
        self.assertEqual(db_order.payment_status, "pending")
        self.assertEqual(db_order.inventory_state, "reserved")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 1)

        rejected_notif = CustomerNotification.objects.get(
            user=self.user, kind="card_payment_rejected"
        )
        self.assertIn("ناخوانا", rejected_notif.message)
        self.assertEqual(rejected_notif.metadata.get("reason"), "تصویر رسید ناخوانا است.")

        # رد دوباره idempotent است
        reject_again = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/reject/",
            {"reason": "دلیل دیگر"},
            format="json",
        )
        self.assertEqual(reject_again.status_code, status.HTTP_200_OK)
        self.assertFalse(reject_again.data["changed"])

        # امکان ارسال رسید جدید (درخواست جدید) با مبلغ نامطابق
        new_start = self.start_payment(order)
        self.assertEqual(new_start.status_code, status.HTTP_201_CREATED, new_start.data)
        new_payment = new_start.data["payment"]
        self.assertNotEqual(new_payment["id"], payment_id)
        self.assertEqual(new_payment["status"], "awaiting_payment")

        # تلاش برای ارسال مجدد رسید روی درخواست ردشده مجاز نیست
        old_again = self.submit_payment(payment_id, order=order)
        self.assertEqual(old_again.status_code, status.HTTP_409_CONFLICT)

        second_submit = self.submit_payment(
            new_payment["id"],
            order=order,
            paid_amount=300_000,
            receipt_bytes=image_bytes("PNG"),
            receipt_name="receipt.png",
            receipt_type="image/png",
        )
        self.assertEqual(second_submit.status_code, status.HTTP_201_CREATED, second_submit.data)
        self.assertTrue(second_submit.data["amount_mismatch"])
        self.assertEqual(second_submit.data["payment"]["expected_amount"], 500_000)
        self.assertEqual(second_submit.data["payment"]["paid_amount"], 300_000)

        # مدیر می‌تواند درخواست نامطابق را ببیند و تایید کند
        mismatch_list = self.admin_client.get(
            "/api/admin/card-payments/?amount_mismatch=true"
        )
        self.assertEqual(mismatch_list.data["count"], 1)
        approve = self.admin_client.post(
            f"/api/admin/card-payments/{new_payment['id']}/approve/",
            {"note": "تایید پس از بررسی مبلغ"},
            format="json",
        )
        self.assertEqual(approve.status_code, status.HTTP_200_OK, approve.data)
        db_order.refresh_from_db()
        self.assertEqual(db_order.payment_status, "successful")

    def test_approve_rejected_payment_is_not_allowed(self):
        order = self.create_user_order()
        payment_id = self.start_payment(order).data["payment"]["id"]
        self.submit_payment(payment_id, order=order)
        self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/reject/",
            {"reason": "رسید اشتباه"},
            format="json",
        )
        res = self.admin_client.post(
            f"/api/admin/card-payments/{payment_id}/approve/", {}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_list_filters_search_tabs_and_date(self):
        order1 = self.create_user_order()
        p1 = self.start_payment(order1).data["payment"]["id"]
        self.submit_payment(p1, order=order1, tracking_code="FINDME-111")
        order2 = self.create_user_order()
        p2 = self.start_payment(order2).data["payment"]["id"]
        self.submit_payment(p2, order=order2, tracking_code="OTHER-222")
        self.admin_client.post(
            f"/api/admin/card-payments/{p2}/reject/",
            {"reason": "تصویر مبهم"},
            format="json",
        )
        res = self.admin_client.get("/api/admin/card-payments/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 2)
        self.assertEqual(res.data["tab_counts"]["pending_review"], 1)
        self.assertEqual(res.data["tab_counts"]["rejected"], 1)
        self.assertEqual(res.data["tab_counts"]["approved"], 0)

        res = self.admin_client.get("/api/admin/card-payments/?status=rejected")
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["id"], p2)

        res = self.admin_client.get("/api/admin/card-payments/?q=FINDME-111")
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["id"], p1)

        res = self.admin_client.get("/api/admin/card-payments/?q=09120000091")
        self.assertEqual(res.data["count"], 2)

        today = timezone.localdate().isoformat()
        res = self.admin_client.get(
            f"/api/admin/card-payments/?date_from={today}&date_to={today}"
        )
        self.assertEqual(res.data["count"], 2)
        res = self.admin_client.get("/api/admin/card-payments/?date_from=2099-01-01")
        self.assertEqual(res.data["count"], 0)
        res = self.admin_client.get("/api/admin/card-payments/?date_from=bad-date")
        self.assertEqual(res.status_code, 400)

    def test_start_reuses_existing_and_prevents_duplicates(self):
        order = self.create_user_order()
        first = self.start_payment(order)
        self.assertEqual(first.status_code, 201)
        second = self.start_payment(order)
        self.assertEqual(second.status_code, 200)
        self.assertTrue(second.data["reused"])
        self.assertEqual(second.data["payment"]["id"], first.data["payment"]["id"])
        self.assertEqual(CardTransferPayment.objects.filter(order_id=order["id"]).count(), 1)

    def test_order_amount_is_always_server_side(self):
        order = self.create_user_order()
        pid = self.start_payment(order).data["payment"]["id"]
        res = self.submit_payment(
            pid, order=order, paid_amount=1, expected_amount=1, amount_mismatch=False
        )
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data["amount_mismatch"])
        payment = CardTransferPayment.objects.get(pk=pid)
        self.assertEqual(payment.expected_amount, order["total_amount"])
        self.assertEqual(payment.paid_amount, 1)
        self.assertTrue(payment.amount_mismatch)


class CardPaymentSecurityTests(CardPaymentTestBase):
    def _started(self, order=None):
        order = order or self.create_user_order()
        res = self.start_payment(order)
        self.assertEqual(res.status_code, 201, res.data)
        return order, res.data["payment"]["id"]

    def test_rejects_fake_mime_html_svg_and_mismatched_image(self):
        order, pid = self._started()
        cases = [
            (b"<html><script>alert(1)</script></html>", "receipt.jpg", "image/jpeg"),
            (b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "receipt.svg", "image/jpeg"),
            (image_bytes("JPEG"), "receipt.png", "image/png"),
            (b"MZ\x90\x00\x03\x00\x00\x00", "receipt.jpg", "image/jpeg"),
            (b"", "receipt.jpg", "image/jpeg"),
        ]
        for content, name, ctype in cases:
            res = self.submit_payment(
                pid,
                order=order,
                receipt_bytes=content,
                receipt_name=name,
                receipt_type=ctype,
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, (name, ctype, res.data))
            self.assertFalse(res.data["success"])
        self.assertEqual(CardTransferPayment.objects.get(pk=pid).status, "awaiting_payment")
        self.assertEqual(CardTransferPayment.objects.get(pk=pid).receipt_image.name, "")

    def test_rejects_disallowed_content_type_and_oversized_file(self):
        order, pid = self._started()
        res = self.submit_payment(
            pid, order=order, receipt_bytes=image_bytes("GIF"), receipt_name="a.gif", receipt_type="image/gif"
        )
        self.assertEqual(res.status_code, 400)
        huge = b"\xff\xd8\xff" + b"0" * (6 * 1024 * 1024)
        res = self.submit_payment(
            pid, order=order, receipt_bytes=huge, receipt_name="big.jpg", receipt_type="image/jpeg"
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("۵ مگابایت", res.data["error"])

    def test_invalid_paid_amount_and_date(self):
        order, pid = self._started()
        res = self.submit_payment(pid, order=order, paid_amount=0)
        self.assertEqual(res.status_code, 400)
        res = self.submit_payment(pid, order=order, paid_amount="abc")
        self.assertEqual(res.status_code, 400)
        res = self.submit_payment(
            pid,
            order=order,
            paid_at=(timezone.now() + timedelta(days=2)).isoformat(),
        )
        self.assertEqual(res.status_code, 400)

    def test_ownership_and_receipt_access_control(self):
        order, pid = self._started()
        submit = self.submit_payment(pid, order=order)
        self.assertEqual(submit.status_code, 201)

        # کاربر دیگر نه جزئیات، نه رسید، نه ثبت و نه شروع پرداخت
        self.assertEqual(
            self.other_client.get(f"/api/payments/card/{pid}/").status_code, 404
        )
        self.assertEqual(
            self.other_client.get(f"/api/payments/card/{pid}/receipt/").status_code, 404
        )
        self.assertEqual(
            self.other_client.post(
                "/api/payments/card/start/",
                {"order_id": order["id"]},
                format="json",
            ).status_code,
            404,
        )
        self.assertEqual(
            self.other_client.get(f"/api/payments/card/?order_id={order['id']}").status_code,
            404,
        )
        # مهمان بدون توکن معتبر
        self.assertEqual(
            self.guest_client.get(f"/api/payments/card/{pid}/receipt/").status_code, 404
        )
        self.assertEqual(
            self.guest_client.post(
                f"/api/payments/card/{pid}/submit/", {}, format="multipart"
            ).status_code,
            404,
        )
        # لیست کاربر فقط پرداخت‌های خودش را دارد
        other_list = self.other_client.get("/api/payments/card/")
        self.assertEqual(other_list.status_code, 200)
        self.assertEqual(other_list.data["count"], 0)
        # صاحب سفارش
        own_detail = self.user_client.get(f"/api/payments/card/{pid}/")
        self.assertEqual(own_detail.status_code, 200)
        own_receipt = self.user_client.get(f"/api/payments/card/{pid}/receipt/")
        self.assertEqual(own_receipt.status_code, 200)
        self.assertEqual(own_receipt["Content-Type"], "image/jpeg")
        self.assertIn("private", own_receipt["Cache-Control"])
        listing = self.user_client.get(f"/api/payments/card/?order_id={order['id']}")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(listing.data["results"][0]["id"], pid)

    def test_guest_flow_with_token_and_identity_check(self):
        order = self.create_guest_order()
        token = order["guest_token"]
        self.assertTrue(token)
        # بدون توکن درست
        res = self.guest_client.post(
            "/api/payments/card/start/",
            {"order_id": order["id"], "guest_token": "wrong"},
            format="json",
        )
        self.assertEqual(res.status_code, 404)

        start = self.guest_client.post(
            "/api/payments/card/start/",
            {"order_id": order["id"], "guest_token": token},
            format="json",
        )
        self.assertEqual(start.status_code, 201, start.data)
        pid = start.data["payment"]["id"]

        # ثبت با شماره سفارش + موبایل مهمان (بدون توکن) نیز مجاز است
        res = self.guest_client.post(
            f"/api/payments/card/{pid}/submit/",
            {
                "order_number": order["order_number"],
                "mobile": "09121112233",
                "paid_amount": order["total_amount"],
                "tracking_code": "GUEST-1",
                "receipt": SimpleUploadedFile(
                    "r.jpg", image_bytes(), content_type="image/jpeg"
                ),
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["status"], "pending_review")

        # لیست با توکن مهمان
        listing = self.guest_client.get(
            f"/api/payments/card/?order_id={order['id']}",
            HTTP_X_GUEST_TOKEN=token,
        )
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        # لیست با موبایل اشتباه
        bad = self.guest_client.get(
            f"/api/payments/card/?order_number={order['order_number']}&mobile=09120000000"
        )
        self.assertEqual(bad.status_code, 404)
        # دریافت رسید با توکن مهمان
        receipt = self.guest_client.get(
            f"/api/payments/card/{pid}/receipt/",
            HTTP_X_GUEST_TOKEN=token,
        )
        self.assertEqual(receipt.status_code, 200)

        # مدیر تایید می‌کند و سفارش مهمان پرداخت‌شده می‌شود
        approve = self.admin_client.post(
            f"/api/admin/card-payments/{pid}/approve/", {}, format="json"
        )
        self.assertEqual(approve.status_code, 200, approve.data)
        db_order = Order.objects.get(pk=order["id"])
        self.assertEqual(db_order.payment_status, "successful")
        self.assertEqual(db_order.inventory_state, "sold")

        # توکن رهگیری مهمان دیگر توکن پرداخت را برنمی‌گرداند
        track = self.guest_client.post(
            "/api/orders/track/",
            {"order_number": order["order_number"], "mobile": "09121112233"},
            format="json",
        )
        self.assertEqual(track.status_code, 200)
        self.assertNotIn("guest_token", track.data)

    def test_private_storage_is_outside_public_media(self):
        from django.conf import settings

        self.assertFalse(
            str(private_receipt_storage.location).startswith(str(settings.MEDIA_ROOT))
        )
        with self.assertRaises(ValueError):
            private_receipt_storage.path("../outside.jpg")


class CardPaymentNotificationFallbackTests(CardPaymentTestBase):
    def test_submit_on_guest_order_has_no_user_notification_but_status_is_tracked(self):
        order = self.create_guest_order()
        pid = self.guest_client.post(
            "/api/payments/card/start/",
            {"order_id": order["id"], "guest_token": order["guest_token"]},
            format="json",
        ).data["payment"]["id"]
        res = self.guest_client.post(
            f"/api/payments/card/{pid}/submit/",
            {
                "guest_token": order["guest_token"],
                "paid_amount": order["total_amount"],
                "receipt": SimpleUploadedFile(
                    "r.png", image_bytes("PNG"), content_type="image/png"
                ),
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(CustomerNotification.objects.count(), 0)
        stored = CardTransferPayment.objects.get(pk=pid)
        self.assertEqual(stored.status, "pending_review")
        # خروجی تصویر بازکدگذاری‌شده JPEG است حتی اگر ورودی PNG باشد
        self.assertTrue(stored.receipt_image.name.endswith(".jpg"))
