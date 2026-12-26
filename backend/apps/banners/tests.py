"""تست‌های API بنرهای صفحه اصلی KATONI PURE."""

import os
import shutil
import tempfile
from datetime import timedelta
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from .models import (
    Banner,
    BasketballBanner,
    deactivate_other_active_heroes,
    normalize_placement,
    safe_banner_link,
)


def make_image(name="banner.jpg", color="white"):
    buffer = BytesIO()
    Image.new("RGB", (40, 30), color).save(buffer, format="JPEG")
    buffer.seek(0)
    return SimpleUploadedFile(name, buffer.read(), content_type="image/jpeg")


class BannerTestBase(TestCase):
    def setUp(self):
        self.media_dir = tempfile.mkdtemp(prefix="katoni-pure-banner-tests-")
        self._media_override = override_settings(MEDIA_ROOT=self.media_dir)
        self._media_override.enable()
        self.addCleanup(self._cleanup_media)

        self.client = APIClient()
        self.admin_client = APIClient()
        self.staff = User.objects.create_user(
            mobile="09120000071",
            password="SI_SECRET_PASSWORD_BANNER_ADMIN_1",
            is_staff=True,
            is_superuser=True,
        )
        self.regular = User.objects.create_user(
            mobile="09120000072",
            password="SI_SECRET_PASSWORD_BANNER_USER_1",
        )
        self.admin_client.force_authenticate(self.staff)
        self.now = timezone.now()

    def _cleanup_media(self):
        self._media_override.disable()
        shutil.rmtree(self.media_dir, ignore_errors=True)

    def _banner(self, **kwargs):
        defaults = dict(
            title="بنر تست",
            display_title="عنوان نمایشی",
            description="توضیح نمایشی",
            button_text="مشاهده",
            image_desktop="banners/desktop.jpg",
            image_mobile="banners/mobile.jpg",
            link_url="/shop",
            placement="HERO",
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=7),
            is_active=True,
            sort_order=0,
        )
        defaults.update(kwargs)
        return Banner.objects.create(**defaults)


class BannerModelHelperTests(TestCase):
    def test_placement_normalization_accepts_new_and_legacy_values(self):
        self.assertEqual(normalize_placement("HERO"), "HERO")
        self.assertEqual(normalize_placement("promo_left"), "PROMO_LEFT")
        self.assertEqual(normalize_placement("PROMO_RIGHT"), "PROMO_RIGHT")
        self.assertEqual(normalize_placement("editorial"), "EDITORIAL")
        self.assertEqual(normalize_placement("home_hero"), "HERO")
        self.assertEqual(normalize_placement("home_side"), "PROMO_LEFT")
        with self.assertRaises(ValueError):
            normalize_placement("unknown")

    def test_safe_banner_link_blocks_unsafe_urls(self):
        self.assertEqual(safe_banner_link("/shop"), "/shop")
        self.assertEqual(safe_banner_link("https://katoni-pure.ir/x"), "https://katoni-pure.ir/x")
        self.assertEqual(safe_banner_link("javascript:alert(1)"), "")
        self.assertEqual(safe_banner_link("//evil.example"), "")
        self.assertEqual(safe_banner_link("یبیب"), "")


class BannerPublicAPITests(BannerTestBase):
    def test_active_endpoint_returns_only_active_and_date_valid_banners(self):
        hero = self._banner(title="هیرو", placement="HERO", sort_order=1)
        promo_left = self._banner(title="چپ", placement="PROMO_LEFT", sort_order=2)
        promo_right = self._banner(title="راست", placement="PROMO_RIGHT", sort_order=2)
        editorial = self._banner(title="تحریریه", placement="EDITORIAL", sort_order=3)
        self._banner(title="غیرفعال", is_active=False)
        self._banner(
            title="منقضی",
            start_date=self.now - timedelta(days=10),
            end_date=self.now - timedelta(days=1),
        )
        self._banner(
            title="آینده",
            start_date=self.now + timedelta(days=1),
            end_date=self.now + timedelta(days=10),
        )

        response = self.client.get("/api/banners/active/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        banners = response.data["banners"]
        self.assertEqual(
            [b["placement"] for b in banners],
            ["HERO", "PROMO_LEFT", "PROMO_RIGHT", "EDITORIAL"],
        )
        self.assertEqual(
            [b["id"] for b in banners],
            [hero.id, promo_left.id, promo_right.id, editorial.id],
        )
        hero_payload = banners[0]
        self.assertEqual(hero_payload["display_title"], "عنوان نمایشی")
        self.assertEqual(hero_payload["description"], "توضیح نمایشی")
        self.assertEqual(hero_payload["button_text"], "مشاهده")
        self.assertEqual(hero_payload["link_url"], "/shop")
        self.assertEqual(hero_payload["image_desktop"], "/media/banners/desktop.jpg")
        self.assertEqual(hero_payload["image_mobile"], "/media/banners/mobile.jpg")
        self.assertEqual(hero_payload["interval_ms"], 5000)
        self.assertEqual(len(hero_payload["slides"]), 1)
        self.assertEqual(hero_payload["slides"][0]["id"], hero.id)
        self.assertEqual(hero_payload["slides"][0]["image_desktop"], "/media/banners/desktop.jpg")

    def test_active_endpoint_returns_multiple_hero_slides_ordered_by_sort_order(self):
        second = self._banner(title="هیرو دوم", placement="HERO", sort_order=9)
        first = self._banner(title="هیرو اول", placement="HERO", sort_order=1)
        third = self._banner(title="هیرو سوم", placement="HERO", sort_order=5)
        self._banner(title="هیرو غیرفعال", placement="HERO", is_active=False)
        response = self.client.get("/api/banners/active/")
        banners = response.data["banners"]
        hero_slots = [b for b in banners if b["placement"] == "HERO"]
        self.assertEqual(len(hero_slots), 1)
        hero = hero_slots[0]
        self.assertEqual(hero["id"], first.id)
        self.assertEqual([s["id"] for s in hero["slides"]], [first.id, third.id, second.id])
        self.assertEqual([s["title"] for s in hero["slides"]], ["هیرو اول", "هیرو سوم", "هیرو دوم"])
        self.assertEqual(hero["title"], "هیرو اول")

    def test_active_endpoint_keeps_placement_sliders_independent(self):
        hero_a = self._banner(title="هیرو الف", placement="HERO", sort_order=1)
        hero_b = self._banner(title="هیرو ب", placement="HERO", sort_order=2)
        left_a = self._banner(title="چپ الف", placement="PROMO_LEFT", sort_order=1)
        left_b = self._banner(title="چپ ب", placement="PROMO_LEFT", sort_order=2)
        right = self._banner(title="راست", placement="PROMO_RIGHT", sort_order=1)
        response = self.client.get("/api/banners/active/")
        banners = {b["placement"]: b for b in response.data["banners"]}
        self.assertEqual([s["id"] for s in banners["HERO"]["slides"]], [hero_a.id, hero_b.id])
        self.assertEqual([s["id"] for s in banners["PROMO_LEFT"]["slides"]], [left_a.id, left_b.id])
        self.assertEqual([s["id"] for s in banners["PROMO_RIGHT"]["slides"]], [right.id])
        self.assertNotIn("EDITORIAL", banners)

    def test_legacy_placements_are_returned_as_canonical_slots(self):
        legacy_hero = self._banner(title="قدیمی اصلی", placement="home_hero")
        legacy_side = self._banner(title="قدیمی کنار", placement="home_side")
        response = self.client.get("/api/banners/active/")
        banners = {b["id"]: b for b in response.data["banners"]}
        self.assertEqual(banners[legacy_hero.id]["placement"], "HERO")
        self.assertEqual(banners[legacy_side.id]["placement"], "PROMO_LEFT")

    def test_unsafe_or_invalid_link_is_hidden_from_public_payload(self):
        banner = self._banner(link_url="یبیب")
        response = self.client.get("/api/banners/active/")
        self.assertEqual(response.data["banners"][0]["id"], banner.id)
        self.assertEqual(response.data["banners"][0]["link_url"], "")

    def test_one_sided_promo_and_missing_editorial_do_not_break_response(self):
        promo = self._banner(title="فقط راست", placement="PROMO_RIGHT")
        response = self.client.get("/api/banners/active/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([b["placement"] for b in response.data["banners"]], ["PROMO_RIGHT"])
        self.assertEqual(response.data["banners"][0]["id"], promo.id)


class BannerAdminAPITests(BannerTestBase):
    def _multipart_payload(self, **overrides):
        payload = {
            "title": "بنر مدیریت",
            "display_title": "پیشنهاد ویژه",
            "description": "توضیح کوتاه بنر",
            "button_text": "خرید کنید",
            "link_url": "/shop?section=special",
            "placement": "HERO",
            "start_date": (self.now - timedelta(hours=1)).isoformat(),
            "end_date": (self.now + timedelta(days=5)).isoformat(),
            "sort_order": 2,
            "is_active": "true",
            "image_desktop": make_image("desktop.jpg"),
            "image_mobile": make_image("mobile.jpg"),
        }
        payload.update(overrides)
        return payload

    def test_admin_banner_endpoints_require_staff(self):
        self.assertIn(
            self.client.get("/api/admin/banners/").status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )
        self.client.force_authenticate(self.regular)
        self.assertEqual(
            self.client.get("/api/admin/banners/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_admin_creates_banner_with_all_fields_and_images(self):
        response = self.admin_client.post(
            "/api/admin/banners/", self._multipart_payload(), format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        result = response.data["result"]
        self.assertEqual(result["title"], "بنر مدیریت")
        self.assertEqual(result["display_title"], "پیشنهاد ویژه")
        self.assertEqual(result["description"], "توضیح کوتاه بنر")
        self.assertEqual(result["button_text"], "خرید کنید")
        self.assertEqual(result["placement"], "HERO")
        self.assertEqual(result["priority"], 2)
        self.assertTrue(result["is_visible"])
        self.assertTrue(result["image_desktop"].startswith("/media/banners/"))
        self.assertTrue(result["image_mobile"].startswith("/media/banners/"))
        self.assertEqual(Banner.objects.count(), 1)
        banner = Banner.objects.get()
        self.assertEqual(banner.placement, "HERO")
        self.assertTrue(banner.is_visible())

    def test_admin_accepts_legacy_placement_and_button_link_alias(self):
        payload = self._multipart_payload(placement="home_hero")
        payload.pop("link_url", None)
        payload["button_link"] = "/shop"
        response = self.admin_client.post(
            "/api/admin/banners/", payload, format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["result"]["placement"], "HERO")
        self.assertEqual(response.data["result"]["link_url"], "/shop")

    def test_admin_validates_dates_placement_link_and_image(self):
        bad_placement = self._multipart_payload(placement="SIDEBAR")
        r = self.admin_client.post("/api/admin/banners/", bad_placement, format="multipart")
        self.assertEqual(r.status_code, status.HTTP_400_BAD_REQUEST)

        bad_dates = self._multipart_payload(
            start_date=(self.now + timedelta(days=2)).isoformat(),
            end_date=(self.now + timedelta(days=1)).isoformat(),
        )
        r = self.admin_client.post("/api/admin/banners/", bad_dates, format="multipart")
        self.assertEqual(r.status_code, status.HTTP_400_BAD_REQUEST)

        bad_link = self._multipart_payload(link_url="javascript:alert(1)")
        r = self.admin_client.post("/api/admin/banners/", bad_link, format="multipart")
        self.assertEqual(r.status_code, status.HTTP_400_BAD_REQUEST)

        bad_image = self._multipart_payload(
            image_desktop=SimpleUploadedFile("bad.jpg", b"not-image", content_type="image/jpeg")
        )
        r = self.admin_client.post("/api/admin/banners/", bad_image, format="multipart")
        self.assertEqual(r.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Banner.objects.count(), 0)

    def test_multiple_active_heroes_are_kept_and_returned_as_slides(self):
        first = self.admin_client.post(
            "/api/admin/banners/", self._multipart_payload(title="هیرو اول", priority=1), format="multipart"
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        first_id = first.data["result"]["id"]

        second = self.admin_client.post(
            "/api/admin/banners/", self._multipart_payload(title="هیرو دوم", priority=2), format="multipart"
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        second_id = second.data["result"]["id"]
        self.assertTrue(Banner.objects.get(pk=first_id).is_active)
        self.assertTrue(Banner.objects.get(pk=second_id).is_active)

        public = self.client.get("/api/banners/active/")
        hero = public.data["banners"][0]
        self.assertEqual(hero["placement"], "HERO")
        self.assertEqual([s["id"] for s in hero["slides"]], [first_id, second_id])

        patch = self.admin_client.patch(
            f"/api/admin/banners/{first_id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK)
        public = self.client.get("/api/banners/active/")
        self.assertEqual([s["id"] for s in public.data["banners"][0]["slides"]], [second_id])

    def test_admin_banner_smart_destination_resolution_and_legacy_links(self):
        from apps.catalog.models import Brand, Category, Product

        category = Category.objects.create(name="دسته بنر", slug="banner-category", is_active=True)
        brand = Brand.objects.create(name="برند بنر", slug="banner-brand", is_active=True)
        product = Product.objects.create(
            name="محصول بنر",
            slug="banner-product",
            description="توضیح",
            category=category,
            brand=brand,
            gender="unisex",
            base_price=500_000,
            status="published",
        )

        category_payload = self._multipart_payload(placement="PROMO_LEFT")
        category_payload.pop("link_url", None)
        category_payload.update({
            "destination_type": "category",
            "destination_category": category.id,
        })
        created = self.admin_client.post(
            "/api/admin/banners/", category_payload, format="multipart"
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        result = created.data["result"]
        self.assertEqual(result["destination_type"], "category")
        self.assertEqual(result["destination_category"], category.id)
        self.assertEqual(result["link_url"], "/categories/banner-category")
        banner_id = result["id"]

        product_patch = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {"destination_type": "product", "destination_product": product.id},
            format="json",
        )
        self.assertEqual(product_patch.status_code, status.HTTP_200_OK, product_patch.data)
        self.assertEqual(product_patch.data["result"]["link_url"], "/products/banner-product")

        brand_patch = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {"destination_type": "brand", "destination_brand": brand.id},
            format="json",
        )
        self.assertEqual(brand_patch.status_code, status.HTTP_200_OK, brand_patch.data)
        self.assertEqual(brand_patch.data["result"]["link_url"], "/shop?brand=banner-brand")

        page_patch = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {"destination_type": "page", "destination_page": "about"},
            format="json",
        )
        self.assertEqual(page_patch.status_code, status.HTTP_200_OK, page_patch.data)
        self.assertEqual(page_patch.data["result"]["link_url"], "/about")

        bad_page = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {"destination_type": "page", "destination_page": "../etc"},
            format="json",
        )
        self.assertEqual(bad_page.status_code, status.HTTP_400_BAD_REQUEST)

        bad_product = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {"destination_type": "product", "destination_product": 999999},
            format="json",
        )
        self.assertEqual(bad_product.status_code, status.HTTP_400_BAD_REQUEST)

        # لینک خارجی قدیمی بدون ارسال فیلد مقصد باید بدون تغییر حفظ شود.
        legacy_payload = self._multipart_payload(
            title="بنر خارجی", placement="PROMO_RIGHT", link_url="https://example.com/landing"
        )
        legacy_payload.pop("destination_type", None)
        legacy = self.admin_client.post(
            "/api/admin/banners/", legacy_payload, format="multipart"
        )
        self.assertEqual(legacy.status_code, status.HTTP_201_CREATED, legacy.data)
        self.assertEqual(legacy.data["result"]["destination_type"], "custom")
        self.assertEqual(legacy.data["result"]["link_url"], "https://example.com/landing")

    def test_admin_slide_interval_defaults_validates_and_syncs_placement(self):
        first = self.admin_client.post(
            "/api/admin/banners/",
            self._multipart_payload(title="اسلاید اول", placement="PROMO_LEFT", priority=1),
            format="multipart",
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data["result"]["slide_interval_ms"], 5000)
        first_id = first.data["result"]["id"]

        second = self.admin_client.post(
            "/api/admin/banners/",
            self._multipart_payload(
                title="اسلاید دوم", placement="PROMO_LEFT", priority=2, slide_interval_ms=2500
            ),
            format="multipart",
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.data["result"]["slide_interval_ms"], 2500)
        self.assertEqual(Banner.objects.get(pk=first_id).slide_interval_ms, 2500)

        public = self.client.get("/api/banners/active/")
        self.assertEqual(public.data["banners"][0]["interval_ms"], 2500)

        bad = self.admin_client.patch(
            f"/api/admin/banners/{first_id}/", {"slide_interval_ms": 200}, format="json"
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        bad_text = self.admin_client.patch(
            f"/api/admin/banners/{first_id}/", {"slide_interval_ms": "abc"}, format="json"
        )
        self.assertEqual(bad_text.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_patch_content_priority_and_single_slot_selection(self):
        create = self.admin_client.post(
            "/api/admin/banners/",
            self._multipart_payload(placement="PROMO_LEFT", priority=5),
            format="multipart",
        )
        self.assertEqual(create.status_code, status.HTTP_201_CREATED)
        banner_id = create.data["result"]["id"]

        patch = self.admin_client.patch(
            f"/api/admin/banners/{banner_id}/",
            {
                "display_title": "عنوان جدید",
                "description": "توضیح جدید",
                "button_text": "دکمه جدید",
                "button_link": "/categories/men",
                "priority": 1,
                "placement": "PROMO_RIGHT",
            },
            format="json",
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK)
        result = patch.data["result"]
        self.assertEqual(result["display_title"], "عنوان جدید")
        self.assertEqual(result["description"], "توضیح جدید")
        self.assertEqual(result["button_text"], "دکمه جدید")
        self.assertEqual(result["link_url"], "/categories/men")
        self.assertEqual(result["priority"], 1)
        self.assertEqual(result["placement"], "PROMO_RIGHT")

        public = self.client.get("/api/banners/active/")
        self.assertEqual(public.data["banners"][0]["placement"], "PROMO_RIGHT")

    def test_drf_banner_viewset_normalizes_legacy_placement(self):
        banner = self._banner(placement="PROMO_RIGHT")
        response = self.admin_client.patch(
            f"/api/banners/{banner.id}/", {"placement": "home_side"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        banner.refresh_from_db()
        self.assertEqual(banner.placement, "PROMO_LEFT")

    def test_legacy_deactivate_helper_keeps_all_hero_slides_active(self):
        hero = self._banner(placement="HERO")
        other_hero = self._banner(placement="home_hero")
        promo = self._banner(placement="PROMO_LEFT")
        updated = deactivate_other_active_heroes(hero)
        self.assertEqual(updated, 0)
        other_hero.refresh_from_db()
        promo.refresh_from_db()
        self.assertTrue(other_hero.is_active)
        self.assertTrue(promo.is_active)


PUBLIC_BASKETBALL_URL = "/api/banners/basketball-section/"
ADMIN_BASKETBALL_URL = "/api/admin/banners/basketball-banner/"

SVG_LOGO = (
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40">'
    b'<rect width="120" height="40" fill="#4DA3FF"/></svg>'
)


def make_logo(name="logo.png", fmt="PNG"):
    buffer = BytesIO()
    Image.new("RGBA", (60, 24), (77, 163, 255, 255)).save(buffer, format=fmt)
    buffer.seek(0)
    content_type = {"PNG": "image/png", "WEBP": "image/webp"}[fmt]
    return SimpleUploadedFile(name, buffer.read(), content_type=content_type)


def make_svg_logo(name="logo.svg", content=SVG_LOGO):
    return SimpleUploadedFile(name, content, content_type="image/svg+xml")


class BasketballBannerAPITests(BannerTestBase):
    """تست‌های بنر بخش دسته‌بندی تخصصی بسکتبال (عمومی و پنل مدیریت)."""

    def test_public_endpoint_serves_defaults_without_creating_record(self):
        response = self.client.get(PUBLIC_BASKETBALL_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        banner = response.data["banner"]
        self.assertTrue(banner["is_active"])
        self.assertEqual(banner["title"], "بازی رو [متفاوت] شروع کن.")
        self.assertEqual(banner["cta_text"], "کالکشن بسکتبال")
        self.assertEqual(banner["eyebrow"], "BASKETBALL COLLECTION")
        self.assertEqual(banner["tags"], ["پشتیبانی حرفه‌ای", "واکنش سریع", "چسبندگی بالا"])
        self.assertEqual(banner["title_color"], "#FFFFFF")
        self.assertEqual(banner["min_height"], 420)
        self.assertEqual(banner["border_radius"], 22)
        self.assertEqual(banner["logo"], "")
        self.assertEqual(banner["image"], "")
        self.assertTrue(banner["show_title"])
        self.assertFalse(BasketballBanner.objects.exists())

    def test_admin_endpoints_require_staff(self):
        for method, payload in (("get", None), ("patch", {"title": "تست"})):
            request = getattr(self.client, method)
            if payload is None:
                response = request(ADMIN_BASKETBALL_URL)
            else:
                response = request(ADMIN_BASKETBALL_URL, payload, format="json")
            self.assertIn(
                response.status_code,
                (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
            )

        self.client.force_authenticate(self.regular)
        self.assertEqual(
            self.client.get(ADMIN_BASKETBALL_URL).status_code, status.HTTP_403_FORBIDDEN
        )
        self.assertEqual(
            self.client.patch(ADMIN_BASKETBALL_URL, {"title": "تست"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertFalse(BasketballBanner.objects.exists())

    def test_admin_get_returns_defaults_before_first_save(self):
        response = self.admin_client.get(ADMIN_BASKETBALL_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["result"]["title"], "بازی رو [متفاوت] شروع کن.")
        self.assertFalse(BasketballBanner.objects.exists())

    def test_admin_updates_texts_links_toggles_and_persists_single_record(self):
        payload = {
            "eyebrow": "BASKETBALL 2026",
            "title": "عنوان [جدید] بنر",
            "description": "توضیح تازه برای بسکتبال",
            "tags": ["تگ یک", "تگ دو"],
            "cta_text": "خرید کالکشن",
            "cta_link": "/shop?search=basketball",
            "secondary_cta_text": "پیشنهاد ویژه",
            "secondary_cta_link": "/shop?section=discounted",
            "show_eyebrow": False,
            "show_title": True,
            "show_description": False,
            "show_tags": False,
            "show_cta": True,
            "show_secondary_cta": False,
            "show_product_count": False,
        }
        response = self.admin_client.patch(ADMIN_BASKETBALL_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        result = response.data["result"]
        self.assertEqual(result["eyebrow"], "BASKETBALL 2026")
        self.assertEqual(result["title"], "عنوان [جدید] بنر")
        self.assertEqual(result["description"], "توضیح تازه برای بسکتبال")
        self.assertEqual(result["tags"], ["تگ یک", "تگ دو"])
        self.assertEqual(result["cta_text"], "خرید کالکشن")
        self.assertEqual(result["cta_link"], "/shop?search=basketball")
        self.assertEqual(result["secondary_cta_link"], "/shop?section=discounted")
        self.assertFalse(result["show_eyebrow"])
        self.assertTrue(result["show_title"])
        self.assertFalse(result["show_description"])
        self.assertFalse(result["show_tags"])
        self.assertTrue(result["show_cta"])
        self.assertFalse(result["show_secondary_cta"])
        self.assertFalse(result["show_product_count"])

        self.assertEqual(BasketballBanner.objects.count(), 1)

        # تغییرات در API عمومی هم دیده می‌شوند
        public = self.client.get(PUBLIC_BASKETBALL_URL)
        self.assertEqual(public.data["banner"]["title"], "عنوان [جدید] بنر")
        self.assertEqual(public.data["banner"]["cta_text"], "خرید کالکشن")

        # ذخیره دوم رکورد تکراری نمی‌سازد
        self.admin_client.patch(ADMIN_BASKETBALL_URL, {"title": "عنوان دوم"}, format="json")
        self.assertEqual(BasketballBanner.objects.count(), 1)
        self.assertEqual(BasketballBanner.objects.get().title, "عنوان دوم")

    def test_admin_updates_colors_layout_and_active_flag(self):
        payload = {
            "background_color": "#101820",
            "title_color": "#ffcc00",
            "text_color": "#eee",
            "min_height": 500,
            "border_radius": 0,
            "content_align": "center",
            "media_position": "end",
            "logo_position": "media",
            "logo_height": 120,
            "is_active": False,
        }
        # رنگ سه‌رقمی نامعتبر است
        bad = self.admin_client.patch(ADMIN_BASKETBALL_URL, payload, format="json")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(BasketballBanner.objects.count(), 0)

        payload["text_color"] = "#EEEEEE"
        response = self.admin_client.patch(ADMIN_BASKETBALL_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        result = response.data["result"]
        self.assertEqual(result["background_color"], "#101820")
        self.assertEqual(result["title_color"], "#FFCC00")
        self.assertEqual(result["text_color"], "#EEEEEE")
        self.assertEqual(result["min_height"], 500)
        self.assertEqual(result["border_radius"], 0)
        self.assertEqual(result["content_align"], "center")
        self.assertEqual(result["media_position"], "end")
        self.assertEqual(result["logo_position"], "media")
        self.assertEqual(result["logo_height"], 120)
        self.assertFalse(result["is_active"])

        # خالی کردن پس‌زمینه یعنی بازگشت به پس‌زمینه پیش‌فرض سایت
        cleared = self.admin_client.patch(
            ADMIN_BASKETBALL_URL, {"background_color": "", "title_color": ""}, format="json"
        )
        self.assertEqual(cleared.status_code, status.HTTP_200_OK)
        self.assertEqual(cleared.data["result"]["background_color"], "")
        self.assertEqual(cleared.data["result"]["title_color"], "#FFFFFF")

        # غیرفعال بودن بنر در API عمومی هم مشخص است
        public = self.client.get(PUBLIC_BASKETBALL_URL)
        self.assertFalse(public.data["banner"]["is_active"])

    def test_admin_validates_links_numbers_choices_and_tags(self):
        cases = [
            {"cta_link": "javascript:alert(1)"},
            {"secondary_cta_link": "not-a-link"},
            {"min_height": 50},
            {"min_height": 5000},
            {"border_radius": 999},
            {"logo_height": 5},
            {"logo_position": "inside"},
            {"content_align": "right"},
            {"media_position": "top"},
            {"background_color": "blue"},
            {"tags": ["۱", "۲", "۳", "۴", "۵", "۶", "۷"]},
            {"tags": ["x" * 60]},
            {"title": "x" * 201},
        ]
        for payload in cases:
            response = self.admin_client.patch(ADMIN_BASKETBALL_URL, payload, format="json")
            self.assertEqual(
                response.status_code,
                status.HTTP_400_BAD_REQUEST,
                f"payload باید رد می‌شد: {payload}",
            )
        self.assertEqual(BasketballBanner.objects.count(), 0)

    def test_admin_uploads_svg_png_and_webp_logos(self):
        for upload in (
            make_svg_logo(),
            make_logo("logo.png", "PNG"),
            make_logo("logo.webp", "WEBP"),
        ):
            response = self.admin_client.patch(
                ADMIN_BASKETBALL_URL, {"logo": upload}, format="multipart"
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            logo_url = response.data["result"]["logo"]
            self.assertTrue(logo_url.startswith("/media/banners/basketball/"))
            filename = logo_url.rsplit("/", 1)[-1]
            self.assertTrue(
                os.path.exists(os.path.join(self.media_dir, "banners", "basketball", filename))
            )
        # فقط آخرین لوگو در رکورد باقی می‌ماند
        self.assertEqual(BasketballBanner.objects.count(), 1)
        banner = BasketballBanner.objects.get()
        self.assertTrue(banner.logo.name.startswith("banners/basketball/"))

    def test_admin_rejects_invalid_or_unsafe_logos(self):
        bad_files = [
            SimpleUploadedFile("logo.txt", b"not-an-image", content_type="text/plain"),
            SimpleUploadedFile("logo.gif", b"GIF89a", content_type="image/gif"),
            SimpleUploadedFile("logo.png", b"not-a-png", content_type="image/png"),
            SimpleUploadedFile("logo.jpg", b"\xff\xd8\xff", content_type="image/jpeg"),
            make_svg_logo(
                "evil.svg",
                b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
            ),
            make_svg_logo("plain.svg", b"<html><body>x</body></html>"),
            # فایل png واقعی با پسوند اشتباه webp
            SimpleUploadedFile(
                "misnamed.webp", make_logo("x.png", "PNG").read(), content_type="image/webp"
            ),
        ]
        for upload in bad_files:
            response = self.admin_client.patch(
                ADMIN_BASKETBALL_URL, {"logo": upload}, format="multipart"
            )
            self.assertEqual(
                response.status_code,
                status.HTTP_400_BAD_REQUEST,
                f"لوگو باید رد می‌شد: {upload.name}",
            )
        self.assertEqual(BasketballBanner.objects.count(), 0)

    def test_admin_replaces_and_removes_logo_and_deletes_old_file(self):
        first = self.admin_client.patch(
            ADMIN_BASKETBALL_URL, {"logo": make_logo("first.png", "PNG")}, format="multipart"
        )
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        first_name = first.data["result"]["logo"].rsplit("/", 1)[-1]
        first_path = os.path.join(self.media_dir, "banners", "basketball", first_name)
        self.assertTrue(os.path.exists(first_path))

        second = self.admin_client.patch(
            ADMIN_BASKETBALL_URL, {"logo": make_svg_logo("second.svg")}, format="multipart"
        )
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        second_url = second.data["result"]["logo"]
        self.assertTrue(second_url.endswith(".svg"))
        # فایل لوگوی قبلی پس از جایگزینی حذف می‌شود
        self.assertFalse(os.path.exists(first_path))
        second_name = second_url.rsplit("/", 1)[-1]
        second_path = os.path.join(self.media_dir, "banners", "basketball", second_name)
        self.assertTrue(os.path.exists(second_path))

        removed = self.admin_client.patch(
            ADMIN_BASKETBALL_URL, {"remove_logo": True}, format="json"
        )
        self.assertEqual(removed.status_code, status.HTTP_200_OK)
        self.assertEqual(removed.data["result"]["logo"], "")
        self.assertFalse(os.path.exists(second_path))
        self.assertEqual(BasketballBanner.objects.get().logo.name or "", "")

    def test_basketball_banner_is_singleton(self):
        first = BasketballBanner.get_solo()
        second = BasketballBanner.get_solo()
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(BasketballBanner.objects.count(), 1)
        with self.assertRaises(IntegrityError):
            BasketballBanner.objects.create(singleton_pk=1)

    def test_admin_uploads_replaces_and_removes_banner_image(self):
        first = self.admin_client.patch(
            ADMIN_BASKETBALL_URL,
            {"image": make_logo("hero.png", "PNG")},
            format="multipart",
        )
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        first_url = first.data["result"]["image"]
        self.assertTrue(first_url.startswith("/media/banners/basketball/"))
        first_name = first_url.rsplit("/", 1)[-1]
        first_path = os.path.join(self.media_dir, "banners", "basketball", first_name)
        self.assertTrue(os.path.exists(first_path))

        # تصویر در API عمومی هم دیده می‌شود
        public = self.client.get(PUBLIC_BASKETBALL_URL)
        self.assertEqual(public.data["banner"]["image"], first_url)

        # جایگزینی تصویر، فایل قبلی را حذف می‌کند
        second = self.admin_client.patch(
            ADMIN_BASKETBALL_URL,
            {"image": make_image("hero2.jpg")},
            format="multipart",
        )
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        second_url = second.data["result"]["image"]
        self.assertNotEqual(second_url, first_url)
        self.assertTrue(second_url.endswith(".jpg"))
        self.assertFalse(os.path.exists(first_path))
        second_name = second_url.rsplit("/", 1)[-1]
        second_path = os.path.join(self.media_dir, "banners", "basketball", second_name)
        self.assertTrue(os.path.exists(second_path))

        # حذف تصویر: بازگشت به تصویر پیش‌فرض فرانت‌اند و پاک شدن فایل
        removed = self.admin_client.patch(
            ADMIN_BASKETBALL_URL, {"remove_image": True}, format="json"
        )
        self.assertEqual(removed.status_code, status.HTTP_200_OK)
        self.assertEqual(removed.data["result"]["image"], "")
        self.assertFalse(os.path.exists(second_path))
        self.assertEqual(BasketballBanner.objects.count(), 1)
        self.assertEqual(BasketballBanner.objects.get().image.name or "", "")

    def test_admin_rejects_invalid_banner_images(self):
        bad_files = [
            SimpleUploadedFile("hero.txt", b"not-an-image", content_type="text/plain"),
            SimpleUploadedFile("hero.png", b"not-a-png", content_type="image/png"),
            SimpleUploadedFile("hero.svg", SVG_LOGO, content_type="image/svg+xml"),
        ]
        for upload in bad_files:
            response = self.admin_client.patch(
                ADMIN_BASKETBALL_URL, {"image": upload}, format="multipart"
            )
            self.assertEqual(
                response.status_code,
                status.HTTP_400_BAD_REQUEST,
                f"تصویر باید رد می‌شد: {upload.name}",
            )
        self.assertEqual(BasketballBanner.objects.count(), 0)
