"""تست‌های کاتالوگ و موجودی KATONI PURE."""

import json

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from .models import Brand, Category, Product, ProductVariant


class CatalogTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.category = Category.objects.create(
            name="مردانه", slug="men", is_active=True
        )
        self.brand = Brand.objects.create(name="نایکی", slug="nike", is_active=True)
        self.product = Product.objects.create(
            name="کتانی تست",
            slug="test-shoe",
            description="توضیحات تست",
            category=self.category,
            brand=self.brand,
            gender="male",
            base_price=1_000_000,
            status="published",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            color="سفید",
            size="41",
            sku="NIKE-WHT-41",
            stock=10,
            is_active=True,
        )
        self.staff = User.objects.create_user(
            mobile="09120000010",
            password="Kx9!mPq2#Lm7",
            is_staff=True,
            is_superuser=True,
        )
        self.regular = User.objects.create_user(
            mobile="09120000011",
            password="Kx9!mPq2#Lm7",
        )

    def _make_product(self, **kwargs):
        defaults = dict(
            name="محصول دوم",
            slug="second-shoe",
            description="توضیح",
            category=self.category,
            brand=self.brand,
            gender="male",
            base_price=800_000,
            status="published",
        )
        defaults.update(kwargs)
        return Product.objects.create(**defaults)

    def test_public_list_only_published_active(self):
        draft = self._make_product(name="پیش‌نویس", slug="draft", status="draft")
        inactive_cat = Category.objects.create(name="غیرفعال", slug="hidden", is_active=False)
        hidden = self._make_product(
            name="مخفی", slug="hidden-product", category=inactive_cat
        )
        response = self.client.get(reverse("product-list"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [p["id"] for p in response.data["results"]]
        self.assertIn(self.product.id, ids)
        self.assertNotIn(draft.id, ids)
        self.assertNotIn(hidden.id, ids)

    def test_product_detail_and_public_variant_fields(self):
        response = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], self.product.name)
        variant = response.data["variants"][0]
        self.assertIn("available_stock", variant)
        self.assertNotIn("stock", variant)
        self.assertNotIn("reserved_stock", variant)

    def test_draft_detail_hidden_public(self):
        draft = self._make_product(name="پیش‌نویس", slug="draft-detail", status="draft")
        response = self.client.get(
            reverse("product-detail", kwargs={"slug": draft.slug})
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_filters_search_price_size_color_stock_order(self):
        cheap_brand = Brand.objects.create(name="آدیداس", slug="adidas", is_active=True)
        women_cat = Category.objects.create(name="زنانه", slug="women", is_active=True)
        p2 = self._make_product(
            name="کتانی زنانه",
            slug="female-shoe",
            gender="female",
            brand=cheap_brand,
            category=women_cat,
            base_price=500_000,
        )
        v2 = ProductVariant.objects.create(
            product=p2, color="مشکی", size="38", sku="ADI-BLK-38", stock=3
        )
        self.variant.stock = 2
        self.variant.reserved_stock = 2
        self.variant.save()

        r = self.client.get(reverse("product-list"), {"category": "men"})
        self.assertEqual([p["id"] for p in r.data["results"]], [self.product.id])

        r = self.client.get(reverse("product-list"), {"brand": "adidas"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"gender": "female"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"search": "زنانه"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"price_max": 600000})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"size": "38", "color": "مشکی"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"in_stock": "true"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id])

        r = self.client.get(reverse("product-list"), {"ordering": "price"})
        self.assertEqual([p["id"] for p in r.data["results"]], [p2.id, self.product.id])

        r = self.client.get(reverse("product-list"), {"page_size": 1})
        self.assertEqual(len(r.data["results"]), 1)
        self.assertEqual(r.data["count"], 2)

    def test_category_filter_includes_all_descendant_categories(self):
        parent = Category.objects.create(name="والد", slug="parent-cat", is_active=True)
        child = Category.objects.create(
            name="فرزند", slug="child-cat", parent=parent, is_active=True
        )
        grandchild = Category.objects.create(
            name="نوه", slug="grandchild-cat", parent=child, is_active=True
        )
        child_product = self._make_product(
            name="محصول فرزند", slug="child-product", category=child
        )
        grandchild_product = self._make_product(
            name="محصول نوه", slug="grandchild-product", category=grandchild
        )
        sibling = Category.objects.create(name="دیگر", slug="other-cat", is_active=True)
        other_product = self._make_product(
            name="محصول دیگر", slug="other-product", category=sibling
        )

        by_slug = self.client.get(reverse("product-list"), {"category": "parent-cat"})
        ids = {p["id"] for p in by_slug.data["results"]}
        self.assertEqual(ids, {child_product.id, grandchild_product.id})
        self.assertNotIn(other_product.id, ids)

        by_id = self.client.get(reverse("product-list"), {"category_id": parent.id})
        self.assertEqual(
            {p["id"] for p in by_id.data["results"]},
            {child_product.id, grandchild_product.id},
        )

        child_only = self.client.get(reverse("product-list"), {"category": "child-cat"})
        self.assertEqual(
            {p["id"] for p in child_only.data["results"]},
            {child_product.id, grandchild_product.id},
        )

        missing = self.client.get(reverse("product-list"), {"category": "missing-cat"})
        self.assertEqual(missing.data["results"], [])

    def test_shop_listing_excludes_non_published_products(self):
        inactive_status = self._make_product(
            name="غیرفعال", slug="inactive-status-shoe", status="inactive"
        )
        draft = self._make_product(
            name="پیش‌نویس دوم", slug="draft-second-shoe", status="draft"
        )
        published = self._make_product(
            name="منتشرشده دوم", slug="published-second-shoe"
        )
        response = self.client.get(reverse("product-list"), {"page_size": 50})
        ids = {p["id"] for p in response.data["results"]}
        self.assertIn(self.product.id, ids)
        self.assertIn(published.id, ids)
        self.assertNotIn(inactive_status.id, ids)
        self.assertNotIn(draft.id, ids)

    def test_gender_filter_only_returns_exact_group(self):
        female = self._make_product(
            name="زنانه تست", slug="female-group-shoe", gender="female"
        )
        unisex = self._make_product(
            name="یونیسکس تست", slug="unisex-group-shoe", gender="unisex"
        )
        r_female = self.client.get(reverse("product-list"), {"gender": "female"})
        self.assertEqual([p["id"] for p in r_female.data["results"]], [female.id])
        r_male = self.client.get(reverse("product-list"), {"gender": "male"})
        self.assertEqual([p["id"] for p in r_male.data["results"]], [self.product.id])
        r_unisex = self.client.get(reverse("product-list"), {"gender": "unisex"})
        self.assertEqual([p["id"] for p in r_unisex.data["results"]], [unisex.id])
        r_unknown = self.client.get(reverse("product-list"), {"gender": "unknown"})
        self.assertEqual(r_unknown.data["results"], [])

    def test_shop_discount_filter_returns_only_real_active_discounts(self):
        from datetime import timedelta
        from django.utils import timezone

        now = timezone.now()

        active = self._make_product(
            name="کتانی تخفیف فعال", slug="active-shop-discount",
            base_price=1_000_000,
        )
        active.discount_percent = 50
        active.discount_starts_at = now - timedelta(hours=2)
        active.discount_ends_at = now + timedelta(hours=2)
        active.save()

        female_active = self._make_product(
            name="کتانی زنانه تخفیف", slug="female-shop-discount",
            gender="female", base_price=600_000,
        )
        female_active.discount_percent = 40
        female_active.discount_starts_at = now - timedelta(days=1)
        female_active.discount_ends_at = now + timedelta(days=1)
        female_active.save()

        expired = self._make_product(
            name="تخفیف منقضی", slug="expired-shop-discount",
            base_price=300_000,
        )
        expired.discount_percent = 60
        expired.discount_starts_at = now - timedelta(days=3)
        expired.discount_ends_at = now - timedelta(days=1)
        expired.save()

        future = self._make_product(
            name="تخفیف آینده", slug="future-shop-discount",
            base_price=200_000,
        )
        future.discount_percent = 80
        future.discount_starts_at = now + timedelta(days=1)
        future.discount_ends_at = now + timedelta(days=3)
        future.save()

        zero_price = self._make_product(
            name="تخفیف قیمت صفر", slug="zero-shop-discount", base_price=0
        )
        zero_price.discount_percent = 50
        zero_price.save()

        self._make_product(
            name="بدون تخفیف", slug="no-shop-discount", base_price=450_000
        )
        draft_discount = self._make_product(
            name="تخفیف پیش‌نویس", slug="draft-shop-discount",
            base_price=800_000, status="draft",
        )
        draft_discount.discount_percent = 50
        draft_discount.save()

        response = self.client.get(
            reverse("product-list"), {"discount": "true", "page_size": 50}
        )
        ids = [p["id"] for p in response.data["results"]]
        # مرتب‌سازی پیش‌فرض تخفیف‌دارها بر اساس بیشترین درصد تخفیف فعال است
        self.assertEqual(ids, [active.id, female_active.id])

        by_id = {p["id"]: p for p in response.data["results"]}
        self.assertEqual(by_id[active.id]["final_price"], 500_000)
        self.assertEqual(by_id[active.id]["original_price"], 1_000_000)
        self.assertEqual(by_id[active.id]["discount_percent"], 50)
        self.assertTrue(by_id[active.id]["is_discounted"])
        self.assertEqual(by_id[female_active.id]["final_price"], 360_000)
        self.assertEqual(by_id[female_active.id]["discount_percent"], 40)
        self.assertNotIn(expired.id, by_id)
        self.assertNotIn(future.id, by_id)
        self.assertNotIn(zero_price.id, by_id)
        self.assertNotIn(draft_discount.id, by_id)

        # سازگاری با لینک قدیمی shop?section=discounted و اکشن API
        r_section = self.client.get(
            reverse("product-list"), {"section": "discounted", "page_size": 50}
        )
        self.assertEqual(
            [p["id"] for p in r_section.data["results"]],
            [active.id, female_active.id],
        )
        r_action = self.client.get("/api/catalog/products/discounted/")
        self.assertEqual(
            [p["id"] for p in r_action.data["results"]],
            [active.id, female_active.id],
        )

        # ترکیب با جنسیت، جست‌وجو، مرتب‌سازی و صفحه‌بندی
        r_gender = self.client.get(
            reverse("product-list"), {"discount": "true", "gender": "female"}
        )
        self.assertEqual(
            [p["id"] for p in r_gender.data["results"]], [female_active.id]
        )
        r_search = self.client.get(
            reverse("product-list"), {"discount": "true", "search": "زنانه"}
        )
        self.assertEqual(
            [p["id"] for p in r_search.data["results"]], [female_active.id]
        )
        r_price = self.client.get(
            reverse("product-list"), {"discount": "true", "ordering": "price"}
        )
        self.assertEqual(
            [p["id"] for p in r_price.data["results"]],
            [female_active.id, active.id],
        )
        r_page = self.client.get(
            reverse("product-list"),
            {"discount": "true", "page_size": 1, "page": 2},
        )
        self.assertEqual(r_page.data["count"], 2)
        self.assertEqual(
            [p["id"] for p in r_page.data["results"]], [female_active.id]
        )

    def test_category_list_children_avoids_n_plus_one_queries(self):
        parent = Category.objects.create(name="والد", slug="tree-parent", is_active=True)
        child = Category.objects.create(
            name="فرزند", slug="tree-child", parent=parent, is_active=True
        )
        Category.objects.create(
            name="نوه", slug="tree-grandchild", parent=child, is_active=True
        )
        Category.objects.create(
            name="فرزند غیرفعال",
            slug="tree-inactive-child",
            parent=parent,
            is_active=False,
        )
        for index in range(5):
            Category.objects.create(
                name=f"فرزند {index}",
                slug=f"tree-child-{index}",
                parent=parent,
                is_active=True,
            )
        with self.assertNumQueries(3):
            response = self.client.get(reverse("category-list"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [item["slug"] for item in response.data["results"]]
        self.assertIn("tree-parent", names)
        parent_payload = next(
            item for item in response.data["results"] if item["slug"] == "tree-parent"
        )
        child_slugs = {item["slug"] for item in parent_payload["children"]}
        self.assertEqual(len(child_slugs), 6)
        self.assertNotIn("tree-inactive-child", child_slugs)
        child_payload = next(
            item for item in parent_payload["children"] if item["slug"] == "tree-child"
        )
        self.assertEqual(
            [item["slug"] for item in child_payload["children"]],
            ["tree-grandchild"],
        )

    def test_inactive_category_and_brand_hidden(self):
        inactive = Category.objects.create(name="غیرفعال", slug="off", is_active=False)
        response = self.client.get(reverse("category-list"))
        ids = [c["id"] for c in response.data["results"]]
        self.assertNotIn(inactive.id, ids)

    def test_variant_stock_operations(self):
        self.assertTrue(self.variant.reserve(4))
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.available_stock, 6)
        self.assertFalse(self.variant.reserve(7))
        self.assertTrue(self.variant.confirm_sale(4))
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 6)
        self.assertEqual(self.variant.reserved_stock, 0)

        self.assertTrue(self.variant.reserve(3))
        self.assertTrue(self.variant.release_reservation(2))
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 1)

        # آزادسازی بیشتر از رزرو نباید منفی شود
        self.variant.release_reservation(10)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_variant_clean_rejects_stock_below_reserved(self):
        self.variant.reserved_stock = 5
        self.variant.stock = 4
        with self.assertRaises(ValidationError):
            self.variant.clean()

    def test_confirm_sale_without_reservation_fails(self):
        self.assertFalse(self.variant.confirm_sale(1))

    def test_public_cannot_write_products(self):
        payload = {
            "name": "جدید",
            "description": "توضیح",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "male",
            "base_price": 100000,
            "status": "draft",
        }
        self.assertEqual(
            self.client.post(reverse("product-list"), payload, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.client.force_authenticate(self.regular)
        self.assertEqual(
            self.client.post(reverse("product-list"), payload, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_staff_create_product_with_variants(self):
        self.client.force_authenticate(self.staff)
        payload = {
            "name": "محصول ادمین",
            "description": "توضیح کامل",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "unisex",
            "base_price": 900_000,
            "status": "published",
            "variants": [
                {"color": "قرمز", "size": "42", "sku": "ADM-RED-42", "stock": 5, "is_active": True}
            ],
        }
        response = self.client.post(reverse("product-list"), payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        product = Product.objects.get(slug=response.data["slug"])
        self.assertEqual(product.variants.count(), 1)
        self.assertEqual(product.variants.first().stock, 5)

    def test_published_product_requires_active_variant(self):
        self.client.force_authenticate(self.staff)
        payload = {
            "name": "بدون واریانت",
            "description": "توضیح",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "unisex",
            "base_price": 100_000,
            "status": "published",
            "variants": [],
        }
        response = self.client.post(reverse("product-list"), payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_category_image_rejected(self):
        self.client.force_authenticate(self.staff)
        bad = SimpleUploadedFile("bad.jpg", b"not-an-image", content_type="image/jpeg")
        response = self.client.post(
            reverse("category-list"),
            {"name": "دسته جدید", "image": bad},
            format="multipart",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


    def test_color_hex_validation_and_public_exposure(self):
        colored = ProductVariant.objects.create(
            product=self.product,
            color="سفید",
            color_hex="#112233",
            size="42",
            sku="NIKE-WHT-42",
            stock=3,
            is_active=True,
        )
        response = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        by_id = {v["id"]: v for v in response.data["variants"]}
        self.assertEqual(by_id[colored.id]["color_hex"], "#112233")
        self.assertEqual(by_id[self.variant.id]["color_hex"], "#CCCCCC")

        colored.color_hex = "blue"
        with self.assertRaises(ValidationError):
            colored.full_clean()
        colored.color_hex = "#12345"
        with self.assertRaises(ValidationError):
            colored.full_clean()

    def test_staff_create_product_normalizes_and_validates_color_hex(self):
        self.client.force_authenticate(self.staff)
        payload = {
            "name": "محصول رنگی",
            "description": "توضیح کامل",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "unisex",
            "base_price": 900_000,
            "status": "published",
            "variants": [
                {
                    "color": "کرم",
                    "color_hex": "fafafa",
                    "size": "40",
                    "sku": "HEX-CREAM-40",
                    "stock": 4,
                    "is_active": True,
                },
                {
                    "color": "مشکی",
                    "color_hex": "#111111",
                    "size": "41",
                    "sku": "HEX-BLK-41",
                    "stock": 0,
                    "is_active": True,
                },
            ],
        }
        response = self.client.post(reverse("product-list"), payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        product = Product.objects.get(slug=response.data["slug"])
        variants = {v.sku: v for v in product.variants.all()}
        self.assertEqual(variants["HEX-CREAM-40"].color_hex, "#FAFAFA")
        self.assertEqual(variants["HEX-BLK-41"].color_hex, "#111111")

        bad_payload = dict(payload)
        bad_payload["name"] = "محصول رنگ نامعتبر"
        bad_payload["variants"] = [
            {
                "color": "سبز",
                "color_hex": "سبز",
                "size": "40",
                "sku": "HEX-GREEN-40",
                "stock": 2,
                "is_active": True,
            }
        ]
        bad = self.client.post(reverse("product-list"), bad_payload, format="json")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(
            Product.objects.filter(name="محصول رنگ نامعتبر").exists()
        )

    def test_admin_product_api_persists_and_validates_color_hex(self):
        self.client.force_authenticate(self.staff)
        payload = {
            "name": "محصول پنل ادمین",
            "slug": "",
            "description": "توضیح",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "unisex",
            "base_price": 850_000,
            "status": "published",
            "placements": [],
            "variants": [
                {
                    "color": "سرمه‌ای",
                    "color_hex": "#1a2b3c",
                    "size": "42",
                    "sku": "PANEL-NAVY-42",
                    "stock": 6,
                    "is_active": True,
                },
                {
                    "color": "سرمه‌ای",
                    "color_hex": "#1A2B3C",
                    "size": "43",
                    "sku": "PANEL-NAVY-43",
                    "stock": 0,
                    "is_active": True,
                },
            ],
        }
        created = self.client.post(
            "/api/admin/products/", payload, format="json"
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        result = created.data["result"]
        self.assertEqual(
            {v["color_hex"] for v in result["variants"]}, {"#1A2B3C"}
        )
        product = Product.objects.get(pk=result["id"])
        self.assertEqual(product.variants.count(), 2)

        bad_payload = dict(payload)
        bad_payload["name"] = "محصول رنگ غلط پنل"
        bad_payload["variants"] = [
            {
                "color": "قرمز",
                "color_hex": "#GGGGGG",
                "size": "40",
                "sku": "PANEL-RED-40",
                "stock": 1,
                "is_active": True,
            }
        ]
        bad = self.client.post(
            "/api/admin/products/", bad_payload, format="json"
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(
            Product.objects.filter(name="محصول رنگ غلط پنل").exists()
        )

    def test_admin_partial_variant_patch_preserves_omitted_fields(self):
        self.client.force_authenticate(self.staff)
        self.variant.sku = "KEEP-SKU-41"
        self.variant.color_hex = "#112233"
        self.variant.stock = 10
        self.variant.reserved_stock = 2
        self.variant.price_modifier = 50_000
        self.variant.save()

        response = self.client.patch(
            f"/api/admin/products/{self.product.id}/",
            {"variants": [{"id": self.variant.id}]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.color, "سفید")
        self.assertEqual(self.variant.size, "41")
        self.assertEqual(self.variant.color_hex, "#112233")
        self.assertEqual(self.variant.sku, "KEEP-SKU-41")
        self.assertEqual(self.variant.stock, 10)
        self.assertEqual(self.variant.price_modifier, 50_000)
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertTrue(self.variant.is_active)

        # تغییر صریح موجودی/تغییر قیمت اعمال می‌شود و SKU خالی قبلی حفظ می‌شود.
        response = self.client.patch(
            f"/api/admin/products/{self.product.id}/",
            {
                "variants": [
                    {
                        "id": self.variant.id,
                        "stock": 8,
                        "price_modifier": 0,
                        "sku": "",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 8)
        self.assertEqual(self.variant.price_modifier, 0)
        self.assertEqual(self.variant.sku, "KEEP-SKU-41")
        self.assertEqual(self.variant.reserved_stock, 2)

    def test_public_api_variant_update_preserves_sku_and_requires_new_sku(self):
        self.client.force_authenticate(self.staff)
        url = reverse("product-detail", kwargs={"slug": self.product.slug})
        response = self.client.patch(
            url,
            {
                "variants": [
                    {
                        "id": self.variant.id,
                        "color": "سفید",
                        "size": "41",
                        "stock": 4,
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 4)
        self.assertEqual(self.variant.sku, "NIKE-WHT-41")

        response = self.client.patch(
            url,
            {
                "variants": [
                    {
                        "id": self.variant.id,
                        "color": "سفید",
                        "size": "41",
                        "stock": 4,
                    },
                    {"color": "مشکی", "size": "42", "stock": 2},
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.product.variants.count(), 1)

    def test_public_pricing_ignores_unavailable_variants(self):
        from .models import ProductPlacement

        hidden = ProductVariant.objects.create(
            product=self.product,
            color="مشکی",
            color_hex="#000000",
            size="42",
            sku="HIDDEN-CHEAP-42",
            stock=0,
            price_modifier=-900_000,
            is_active=True,
        )
        other = self._make_product(
            name="محصول ارزان‌تر", slug="other-public-price", base_price=500_000
        )
        ProductVariant.objects.create(
            product=other,
            color="سفید",
            size="41",
            sku="OTHER-WHT-41",
            stock=5,
        )
        ProductPlacement.objects.create(product=self.product, section="cheapest")
        ProductPlacement.objects.create(product=other, section="cheapest")

        detail = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["final_price"], 1_000_000)
        self.assertEqual(detail.data["original_price"], 1_000_000)
        self.assertEqual(
            [v["id"] for v in detail.data["variants"]], [self.variant.id]
        )

        listing = self.client.get(reverse("product-list"), {"ordering": "price"})
        self.assertEqual(
            [p["id"] for p in listing.data["results"]],
            [other.id, self.product.id],
        )
        filtered = self.client.get(reverse("product-list"), {"price_max": 600_000})
        self.assertEqual(
            [p["id"] for p in filtered.data["results"]], [other.id]
        )
        section = self.client.get("/api/catalog/home/cheapest/")
        self.assertEqual(section.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [p["id"] for p in section.data["section"]["products"]],
            [other.id, self.product.id],
        )

        # کارکنان همه واریانت‌های فعال و قیمت آن‌ها را می‌بینند.
        self.client.force_authenticate(self.staff)
        staff_detail = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(staff_detail.data["final_price"], 100_000)
        self.assertEqual(
            {v["id"] for v in staff_detail.data["variants"]},
            {self.variant.id, hidden.id},
        )

    def test_public_hides_zero_and_reserved_out_of_stock_variants(self):
        zero = ProductVariant.objects.create(
            product=self.product,
            color="سفید",
            color_hex="#FFFFFF",
            size="42",
            sku="NIKE-WHT-42-Z",
            stock=0,
            is_active=True,
        )
        reserved_full = ProductVariant.objects.create(
            product=self.product,
            color="سفید",
            color_hex="#FFFFFF",
            size="43",
            sku="NIKE-WHT-43-R",
            stock=3,
            reserved_stock=3,
            is_active=True,
        )
        detail = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        visible_ids = {v["id"] for v in detail.data["variants"]}
        self.assertEqual(visible_ids, {self.variant.id})
        self.assertNotIn(zero.id, visible_ids)
        self.assertNotIn(reserved_full.id, visible_ids)

        listing = self.client.get(reverse("variant-list"))
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        listed = listing.data["results"] if isinstance(listing.data, dict) else listing.data
        listed_ids = {v["id"] for v in listed}
        self.assertIn(self.variant.id, listed_ids)
        self.assertNotIn(zero.id, listed_ids)
        self.assertNotIn(reserved_full.id, listed_ids)

        # کارکنان همه واریانت‌ها را برای مدیریت موجودی می‌بینند.
        self.client.force_authenticate(self.staff)
        staff_detail = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(
            {v["id"] for v in staff_detail.data["variants"]},
            {self.variant.id, zero.id, reserved_full.id},
        )

        # صفر شدن موجودی تنها سایز موجود هم محصول را ناموجود می‌کند.
        self.variant.stock = 0
        self.variant.save(update_fields=["stock"])
        self.client.force_authenticate(None)
        out = self.client.get(
            reverse("product-detail", kwargs={"slug": self.product.slug})
        )
        self.assertEqual(out.data["variants"], [])
        self.assertFalse(out.data["in_stock"])
        self.assertFalse(out.data["is_purchasable"])

    def test_staff_edits_size_inventory_and_deletes_size(self):
        self.client.force_authenticate(self.staff)
        payload = {
            "name": "محصول چندسایز",
            "description": "توضیح کامل",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "male",
            "base_price": 700_000,
            "status": "published",
            "variants": [
                {
                    "color": "مشکی",
                    "color_hex": "#000000",
                    "size": "40",
                    "sku": "MULTI-BLK-40",
                    "stock": 5,
                    "is_active": True,
                },
                {
                    "color": "مشکی",
                    "color_hex": "#000000",
                    "size": "41",
                    "sku": "MULTI-BLK-41",
                    "stock": 2,
                    "is_active": True,
                },
            ],
        }
        created = self.client.post(reverse("product-list"), payload, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        product = Product.objects.get(slug=created.data["slug"])
        variants = {v.size: v for v in product.variants.all()}
        self.assertEqual(set(variants), {"40", "41"})

        # صفر کردن موجودی سایز ۴۰ آن را از نمای عمومی حذف می‌کند.
        updated = self.client.patch(
            reverse("product-detail", kwargs={"slug": product.slug}),
            {
                "variants": [
                    {
                        "id": variants["40"].id,
                        "color": "مشکی",
                        "color_hex": "#000000",
                        "size": "40",
                        "sku": "MULTI-BLK-40",
                        "stock": 0,
                        "is_active": True,
                    },
                    {
                        "id": variants["41"].id,
                        "color": "مشکی",
                        "color_hex": "#000000",
                        "size": "41",
                        "sku": "MULTI-BLK-41",
                        "stock": 7,
                        "is_active": True,
                    },
                ]
            },
            format="json",
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK, updated.data)
        variants["41"].refresh_from_db()
        self.assertEqual(variants["41"].stock, 7)
        self.client.force_authenticate(None)
        public_detail = self.client.get(
            reverse("product-detail", kwargs={"slug": product.slug})
        )
        self.assertEqual(
            [v["size"] for v in public_detail.data["variants"]], ["41"]
        )

        # حذف کامل سایز ۴۰ (بدون رزرو/سفارش) ممکن است.
        self.client.force_authenticate(self.staff)
        removed = self.client.patch(
            reverse("product-detail", kwargs={"slug": product.slug}),
            {
                "variants": [
                    {
                        "id": variants["41"].id,
                        "color": "مشکی",
                        "color_hex": "#000000",
                        "size": "41",
                        "sku": "MULTI-BLK-41",
                        "stock": 7,
                        "is_active": True,
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(removed.status_code, status.HTTP_200_OK)
        self.assertEqual(list(product.variants.values_list("size", flat=True)), ["41"])


class HomePlacementTests(TestCase):
    """تست‌های کامل سیستم نمایش داینامیک محصولات در صفحه اصلی."""

    def setUp(self):
        from datetime import timedelta
        from django.utils import timezone
        from apps.orders.models import Order, OrderItem
        from .models import HomeSection, ProductPlacement, ProductFavorite

        self.Order = Order
        self.OrderItem = OrderItem
        self.HomeSection = HomeSection
        self.ProductPlacement = ProductPlacement
        self.ProductFavorite = ProductFavorite
        self.timezone = timezone
        self.timedelta = timedelta

        self.client = APIClient()
        self.admin_client = APIClient()
        self.category = Category.objects.create(name="مردانه", slug="men-home", is_active=True)
        self.brand = Brand.objects.create(name="نایکی", slug="nike-home", is_active=True)
        self.staff = User.objects.create_user(
            mobile="09120000031",
            password="SI_SECRET_PASSWORD_HOME_ADMIN_1",
            is_staff=True,
            is_superuser=True,
        )
        self.regular = User.objects.create_user(
            mobile="09120000032",
            password="SI_SECRET_PASSWORD_HOME_USER_1",
        )
        self.admin_client.force_authenticate(self.staff)

    def _make_product(self, name, slug, base_price=1_000_000, stock=10, **kwargs):
        defaults = dict(
            name=name,
            slug=slug,
            description="توضیح تست",
            short_description="توضیح کوتاه",
            category=self.category,
            brand=self.brand,
            gender="unisex",
            base_price=base_price,
            status="published",
        )
        defaults.update(kwargs)
        product = Product.objects.create(**defaults)
        variant = ProductVariant.objects.create(
            product=product,
            color="سفید",
            size="42",
            sku=f"SKU-{slug}",
            stock=stock,
            is_active=True,
        )
        return product, variant

    def _place(self, product, section, sort_order=0):
        return self.ProductPlacement.objects.update_or_create(
            product=product, section=section, defaults={"sort_order": sort_order}
        )[0]

    def _admin_create_payload(self, **overrides):
        payload = {
            "name": "محصول چندجایگاهی",
            "slug": "multi-placement-shoe",
            "description": "توضیح کامل",
            "short_description": "کوتاه",
            "category": self.category.id,
            "brand": self.brand.id,
            "gender": "unisex",
            "base_price": 800_000,
            "status": "published",
            "variants": [
                {
                    "color": "مشکی",
                    "size": "42",
                    "sku": "MULTI-BLK-42",
                    "stock": 7,
                    "is_active": True,
                }
            ],
        }
        payload.update(overrides)
        return payload

    def _public_section(self, key):
        response = self.client.get(f"/api/catalog/home/{key}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data["section"]

    def test_admin_creates_product_with_multiple_placements_and_appears_in_all(self):
        payload = self._admin_create_payload(
            placements=[
                {"section": "editor_pick", "sort_order": 1},
                {"section": "special", "sort_order": 2},
                {"section": "newest", "sort_order": 0},
            ]
        )
        multipart_payload = dict(payload)
        multipart_payload["placements"] = json.dumps(payload["placements"])
        multipart_payload["variants"] = json.dumps(payload["variants"])
        response = self.admin_client.post(
            "/api/admin/products/", multipart_payload, format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        result = response.data["result"]
        product_id = result["id"]
        product = Product.objects.get(pk=product_id)
        self.assertEqual(
            set(product.placements.values_list("section", flat=True)),
            {"editor_pick", "special", "newest"},
        )
        self.assertTrue(product.is_featured)
        self.assertTrue(product.is_new)
        self.assertFalse(product.is_bestseller)

        home = self.client.get("/api/catalog/home/")
        self.assertEqual(home.status_code, status.HTTP_200_OK)
        sections = {s["key"]: s for s in home.data["sections"]}
        for key in ("editor_pick", "special", "newest"):
            self.assertIn(key, sections)
            self.assertIn(product_id, [p["id"] for p in sections[key]["products"]])

    def test_edit_placements_and_remove_from_one_section_only(self):
        product, _variant = self._make_product("محصول جایگاه", "placement-edit-shoe")
        self._place(product, "editor_pick", 1)
        self._place(product, "special", 2)
        self._place(product, "newest", 0)

        # ویرایش جایگاه‌ها از فرم محصول: حذف special و افزودن discounted
        patch = self.admin_client.patch(
            f"/api/admin/products/{product.id}/",
            {
                "placements": [
                    {"section": "editor_pick", "sort_order": 5},
                    {"section": "newest", "sort_order": 0},
                    {"section": "discounted", "sort_order": 0},
                ]
            },
            format="json",
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK, patch.data)
        self.assertEqual(
            set(product.placements.values_list("section", flat=True)),
            {"editor_pick", "newest", "discounted"},
        )
        self.assertEqual(
            product.placements.get(section="editor_pick").sort_order, 5
        )

        # حذف از یک بخش از طریق API مدیریت صفحه اصلی
        delete_res = self.admin_client.delete(
            f"/api/admin/homepage/sections/editor_pick/products/{product.id}/"
        )
        self.assertEqual(delete_res.status_code, status.HTTP_200_OK)
        self.assertTrue(Product.objects.filter(pk=product.id).exists())
        self.assertEqual(
            set(product.placements.values_list("section", flat=True)),
            {"newest", "discounted"},
        )
        self.assertNotIn(
            product.id,
            [p["id"] for p in self._public_section("editor_pick")["products"]],
        )
        self.assertIn(
            product.id,
            [p["id"] for p in self._public_section("newest")["products"]],
        )
        product.refresh_from_db()
        self.assertFalse(product.is_featured)
        legacy_featured = self.client.get("/api/catalog/products/featured/")
        self.assertNotIn(
            product.id, [p["id"] for p in legacy_featured.data["results"]]
        )

        # افزودن مستقیم از API مدیریت صفحه اصلی هم پرچم قدیمی را همگام می‌کند
        add_res = self.admin_client.post(
            "/api/admin/homepage/sections/bestsellers/products/",
            {"product_id": product.id, "sort_order": 0},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_201_CREATED, add_res.data)
        product.refresh_from_db()
        self.assertTrue(product.is_bestseller)
        self.assertIn(
            product.id,
            [p["id"] for p in self.client.get("/api/catalog/products/bestsellers/").data["results"]],
        )

    def test_newest_and_cheapest_real_ordering(self):
        now = self.timezone.now()
        older, _ = self._make_product("قدیمی", "older-shoe", base_price=900_000)
        newer, _ = self._make_product("جدید", "newer-shoe", base_price=700_000)
        cheap, _ = self._make_product("ارزان با تخفیف", "cheap-discount-shoe", base_price=600_000)
        mid, _ = self._make_product("گران‌تر", "mid-shoe", base_price=500_000)

        for p in (older, newer, cheap, mid):
            self._place(p, "newest")
            self._place(p, "cheapest")

        # قیمت نهایی cheap با تخفیف فعال 50 درصدی برابر 300,000 و از همه کمتر می‌شود
        cheap.discount_percent = 50
        cheap.discount_starts_at = now - self.timedelta(days=1)
        cheap.discount_ends_at = now + self.timedelta(days=1)
        cheap.save()

        # پس از ذخیره محصول، تاریخ ایجاد را برای تست مرتب‌سازی جدیدترین‌ها تنظیم می‌کنیم
        Product.objects.filter(pk=older.pk).update(created_at=now - self.timedelta(days=5))
        Product.objects.filter(pk=newer.pk).update(created_at=now - self.timedelta(days=1))
        Product.objects.filter(pk=cheap.pk).update(created_at=now - self.timedelta(days=3))
        Product.objects.filter(pk=mid.pk).update(created_at=now - self.timedelta(days=2))

        newest = self._public_section("newest")
        self.assertEqual(
            [p["id"] for p in newest["products"]],
            [newer.id, mid.id, cheap.id, older.id],
        )

        cheapest = self._public_section("cheapest")
        ids = [p["id"] for p in cheapest["products"]]
        self.assertEqual(ids[0], cheap.id)
        cheap_item = cheapest["products"][0]
        self.assertEqual(cheap_item["final_price"], 300_000)
        self.assertEqual(cheap_item["original_price"], 600_000)
        self.assertTrue(cheap_item["is_discounted"])
        self.assertEqual(cheap_item["discount_percent"], 50)
        self.assertLess(
            ids.index(mid.id) if mid.id in ids else len(ids),
            len(ids),
        )
        # قیمت‌های نهایی باقی محصولات به ترتیب صعودی هستند
        finals = [p["final_price"] for p in cheapest["products"]]
        self.assertEqual(finals, sorted(finals))

    def test_bestsellers_uses_real_paid_sales_not_cancelled(self):
        p1, v1 = self._make_product("پرفروش واقعی", "best-real-shoe")
        p2, v2 = self._make_product("فروش کم", "best-low-shoe")
        p3, v3 = self._make_product("فقط لغوشده", "best-cancelled-shoe")
        for p in (p1, p2, p3):
            self._place(p, "bestsellers")

        def add_order(variant, qty, payment_status="successful", order_status="delivered"):
            order = self.Order.objects.create(
                payment_status=payment_status, status=order_status
            )
            self.OrderItem.objects.create(
                order=order,
                variant=variant,
                product_name_snapshot=variant.product.name,
                color=variant.color,
                size=variant.size,
                quantity=qty,
                unit_price=100_000,
                total_price=100_000 * qty,
            )

        add_order(v1, 2)
        add_order(v2, 5)
        add_order(v2, 1, payment_status="pending")
        add_order(v3, 20, order_status="cancelled")
        add_order(v1, 1)

        section = self._public_section("bestsellers")
        ids = [p["id"] for p in section["products"]]
        self.assertEqual(ids[0], p2.id)
        self.assertEqual(ids[1], p1.id)
        counts = {p["id"]: p["sales_count"] for p in section["products"]}
        self.assertEqual(counts[p1.id], 3)
        self.assertEqual(counts[p2.id], 5)

    def test_popular_uses_real_favorite_counts_and_toggle_api(self):
        p1, _ = self._make_product("محبوب‌ترین", "popular-top-shoe")
        p2, _ = self._make_product("محبوب دوم", "popular-second-shoe")
        self._place(p1, "popular", 0)
        self._place(p2, "popular", 1)

        for visitor in ("visitor-aaaaaaaa", "visitor-bbbbbbbb", "visitor-cccccccc"):
            res = self.client.post(
                f"/api/catalog/products/{p1.slug}/favorite/",
                {"visitor_key": visitor, "action": "add"},
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_200_OK)
        # تکرار همان بازدیدکننده نباید شمارش را زیاد کند
        self.client.post(
            f"/api/catalog/products/{p1.slug}/favorite/",
            {"visitor_key": "visitor-aaaaaaaa", "action": "add"},
            format="json",
        )
        self.client.post(
            f"/api/catalog/products/{p2.slug}/favorite/",
            {"visitor_key": "visitor-dddddddd", "action": "toggle"},
            format="json",
        )
        self.assertEqual(self.ProductFavorite.objects.filter(product=p1).count(), 3)
        self.assertEqual(self.ProductFavorite.objects.filter(product=p2).count(), 1)

        section = self._public_section("popular")
        ids = [p["id"] for p in section["products"]]
        self.assertEqual(ids, [p1.id, p2.id])
        self.assertEqual(section["products"][0]["favorite_count"], 3)

        # حذف علاقه‌مندی واقعی از طریق همان API
        res = self.client.post(
            f"/api/catalog/products/{p2.slug}/favorite/",
            {"visitor_key": "visitor-dddddddd", "action": "remove"},
            format="json",
        )
        self.assertEqual(res.data["favorite_count"], 0)
        self.assertFalse(res.data["favorited"])

        bad = self.client.post(
            f"/api/catalog/products/{p1.slug}/favorite/",
            {"visitor_key": "x", "action": "add"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_discounted_section_requires_active_valid_discount(self):
        now = self.timezone.now()
        active, _ = self._make_product("تخفیف فعال", "active-discount-shoe", base_price=400_000)
        active.discount_percent = 25
        active.discount_starts_at = now - self.timedelta(hours=2)
        active.discount_ends_at = now + self.timedelta(hours=2)
        active.save()

        expired, _ = self._make_product("تخفیف منقضی", "expired-discount-shoe", base_price=300_000)
        expired.discount_percent = 60
        expired.discount_starts_at = now - self.timedelta(days=3)
        expired.discount_ends_at = now - self.timedelta(days=1)
        expired.save()

        future, _ = self._make_product("تخفیف آینده", "future-discount-shoe", base_price=200_000)
        future.discount_percent = 80
        future.discount_starts_at = now + self.timedelta(days=1)
        future.discount_ends_at = now + self.timedelta(days=3)
        future.save()

        not_selected, _ = self._make_product("بدون جایگاه", "no-placement-discount", base_price=100_000)
        not_selected.discount_percent = 90
        not_selected.save()

        for p in (active, expired, future):
            self._place(p, "discounted")

        section = self._public_section("discounted")
        ids = [p["id"] for p in section["products"]]
        self.assertEqual(ids, [active.id])
        self.assertEqual(section["products"][0]["final_price"], 300_000)
        self.assertFalse(expired.has_active_discount)
        self.assertFalse(future.has_active_discount)
        self.assertEqual(not_selected.variants.first().final_price, 10_000)
        self.assertEqual(active.variants.first().final_price, 300_000)

    def test_visibility_filters_limit_manual_order_and_section_toggle(self):
        p1, v1 = self._make_product("منتشرشده", "visible-shoe")
        p2, _ = self._make_product("ناموجود", "out-of-stock-shoe", stock=0)
        draft, _ = self._make_product("پیش‌نویس", "draft-home-shoe", status="draft")
        inactive_cat = Category.objects.create(name="مخفی", slug="hidden-home", is_active=False)
        hidden, _ = self._make_product(
            "دسته مخفی", "hidden-cat-home-shoe", category=inactive_cat
        )
        zero_price, _ = self._make_product("قیمت صفر", "zero-price-shoe", base_price=0)
        for p in (p1, p2, draft, hidden, zero_price):
            self._place(p, "editor_pick")

        section = self._public_section("editor_pick")
        ids = [p["id"] for p in section["products"]]
        self.assertIn(p1.id, ids)
        self.assertIn(p2.id, ids)
        self.assertIn(zero_price.id, ids)
        self.assertNotIn(draft.id, ids)
        self.assertNotIn(hidden.id, ids)
        by_id = {p["id"]: p for p in section["products"]}
        self.assertFalse(by_id[p2.id]["in_stock"])
        self.assertFalse(by_id[p2.id]["is_purchasable"])
        self.assertTrue(by_id[p1.id]["in_stock"])
        self.assertTrue(by_id[p1.id]["is_purchasable"])
        self.assertFalse(by_id[zero_price.id]["is_purchasable"])

        # ترتیب دستی
        self.admin_client.patch(
            "/api/admin/homepage/sections/editor_pick/products/",
            {
                "items": [
                    {"product_id": p1.id, "sort_order": 2},
                    {"product_id": p2.id, "sort_order": 1},
                    {"product_id": zero_price.id, "sort_order": 3},
                ]
            },
            format="json",
        )
        section = self._public_section("editor_pick")
        ids = [p["id"] for p in section["products"]]
        self.assertEqual(ids[:2], [p2.id, p1.id])

        # محدودیت تعداد نمایش
        limit_res = self.admin_client.patch(
            "/api/admin/homepage/sections/editor_pick/",
            {"display_limit": 1},
            format="json",
        )
        self.assertEqual(limit_res.status_code, status.HTTP_200_OK)
        section = self._public_section("editor_pick")
        self.assertEqual(len(section["products"]), 1)
        self.assertEqual(section["total_count"], 3)

        # غیرفعال‌سازی بخش
        toggle = self.admin_client.patch(
            "/api/admin/homepage/sections/editor_pick/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(toggle.status_code, status.HTTP_200_OK)
        home = self.client.get("/api/catalog/home/")
        self.assertNotIn("editor_pick", [s["key"] for s in home.data["sections"]])
        detail = self.client.get("/api/catalog/home/editor_pick/")
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_admin_permissions_validation_and_section_settings(self):
        anon = APIClient()
        self.assertEqual(
            anon.get("/api/admin/homepage/sections/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        regular = APIClient()
        regular.force_authenticate(self.regular)
        self.assertEqual(
            regular.get("/api/admin/homepage/sections/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            regular.patch(
                "/api/admin/homepage/sections/editor_pick/",
                {"is_active": False},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            regular.post(
                "/api/admin/products/", self._admin_create_payload(), format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        bad_section = self.admin_client.get("/api/admin/homepage/sections/unknown/")
        self.assertEqual(bad_section.status_code, status.HTTP_404_NOT_FOUND)

        dup = self.admin_client.post(
            "/api/admin/products/",
            self._admin_create_payload(
                slug="dup-placement-shoe",
                placements=[
                    {"section": "editor_pick", "sort_order": 1},
                    {"section": "editor_pick", "sort_order": 2},
                ],
            ),
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", dup.data)

        bad_discount = self.admin_client.post(
            "/api/admin/products/",
            self._admin_create_payload(slug="bad-discount-shoe", discount_percent=120),
            format="json",
        )
        self.assertEqual(bad_discount.status_code, status.HTTP_400_BAD_REQUEST)

        now = self.timezone.now()
        bad_range = self.admin_client.post(
            "/api/admin/products/",
            self._admin_create_payload(
                slug="bad-range-shoe",
                discount_percent=10,
                discount_starts_at=now.isoformat(),
                discount_ends_at=(now - self.timedelta(days=1)).isoformat(),
            ),
            format="json",
        )
        self.assertEqual(bad_range.status_code, status.HTTP_400_BAD_REQUEST)

        listed = self.admin_client.get("/api/admin/homepage/sections/")
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {s["key"] for s in listed.data["sections"]},
            {
                "editor_pick", "bestsellers", "newest", "cheapest",
                "discounted", "special", "popular",
            },
        )

        update = self.admin_client.patch(
            "/api/admin/homepage/sections/special/",
            {
                "title": "ویترین ویژه",
                "subtitle": "توضیح تازه",
                "display_limit": 6,
                "sort_order": 9,
                "show_view_all": False,
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(update.status_code, status.HTTP_200_OK)
        section = update.data["section"]
        self.assertEqual(section["title"], "ویترین ویژه")
        self.assertEqual(section["display_limit"], 6)
        self.assertFalse(section["show_view_all"])

        invalid_limit = self.admin_client.patch(
            "/api/admin/homepage/sections/special/",
            {"display_limit": 0},
            format="json",
        )
        self.assertEqual(invalid_limit.status_code, status.HTTP_400_BAD_REQUEST)

    def test_legacy_flags_remain_compatible_with_placements(self):
        product, _ = self._make_product("سازگاری پرچم", "legacy-flag-shoe")
        patch = self.admin_client.patch(
            f"/api/admin/products/{product.id}/",
            {"is_featured": True, "is_bestseller": True},
            format="json",
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK, patch.data)
        self.assertEqual(
            set(product.placements.values_list("section", flat=True)),
            {"editor_pick", "bestsellers"},
        )
        self.assertIn(
            product.id,
            [p["id"] for p in self._public_section("editor_pick")["products"]],
        )
        # APIهای قدیمی همچنان کار می‌کنند
        legacy = self.client.get("/api/catalog/products/featured/")
        self.assertEqual(legacy.status_code, status.HTTP_200_OK)
        self.assertIn(product.id, [p["id"] for p in legacy.data["results"]])

    def test_homepage_query_count_is_bounded(self):
        for idx in range(5):
            p, _ = self._make_product(f"محصول {idx}", f"query-shoe-{idx}", base_price=100_000 + idx)
            self._place(p, "newest")
            self._place(p, "cheapest")
            self._place(p, "editor_pick")
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get("/api/catalog/home/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # تعداد کوئری‌ها باید محدود بماند و با افزایش تعداد محصولات N+1 ایجاد نشود
        self.assertLessEqual(len(ctx.captured_queries), 40)


class HomeDiscountPricingTests(TestCase):
    """هماهنگی تخفیف محصول با صفحه اصلی و قیمت‌گذاری سمت سرور سفارش."""

    def setUp(self):
        self.client = APIClient()
        self.admin_client = APIClient()
        self.category = Category.objects.create(name="مردانه", slug="men-price", is_active=True)
        self.brand = Brand.objects.create(name="تست", slug="brand-price", is_active=True)
        self.staff = User.objects.create_user(
            mobile="09120000041",
            password="SI_SECRET_PASSWORD_PRICE_ADMIN",
            is_staff=True,
            is_superuser=True,
        )
        self.admin_client.force_authenticate(self.staff)
        self.product = Product.objects.create(
            name="محصول قیمت‌گذاری",
            slug="pricing-shoe",
            description="تست",
            category=self.category,
            brand=self.brand,
            gender="male",
            base_price=1_000_000,
            status="published",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            color="مشکی",
            size="42",
            sku="PRICE-BLK-42",
            stock=5,
            is_active=True,
        )

    def test_admin_discount_edit_updates_homepage_and_order_price(self):
        from .models import ProductPlacement

        ProductPlacement.objects.create(product=self.product, section="discounted")
        ProductPlacement.objects.create(product=self.product, section="cheapest")

        res = self.admin_client.patch(
            f"/api/admin/products/{self.product.id}/",
            {"discount_percent": 25},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(res.data["result"]["final_price"], 750_000)
        self.assertTrue(res.data["result"]["is_discounted"])

        discounted = self.client.get("/api/catalog/home/discounted/")
        self.assertEqual(discounted.status_code, status.HTTP_200_OK)
        item = discounted.data["section"]["products"][0]
        self.assertEqual(item["id"], self.product.id)
        self.assertEqual(item["final_price"], 750_000)
        self.assertEqual(item["discount_percent"], 25)

        cheapest = self.client.get("/api/catalog/home/cheapest/")
        self.assertEqual(cheapest.data["section"]["products"][0]["final_price"], 750_000)

        detail = self.client.get(f"/api/catalog/products/{self.product.slug}/")
        self.assertEqual(detail.data["final_price"], 750_000)
        self.assertEqual(detail.data["variants"][0]["final_price"], 750_000)
        self.assertEqual(detail.data["variants"][0]["original_price"], 1_000_000)

        order_res = self.client.post(
            "/api/orders/",
            {
                "guest_name": "مهمان قیمت",
                "guest_mobile": "09120000042",
                "guest_province": "تهران",
                "guest_city": "تهران",
                "guest_address": "خیابان تست",
                "guest_postal_code": "1234567890",
                "items": [{"variant": self.variant.id, "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED, order_res.data)
        self.assertEqual(order_res.data["subtotal"], 750_000)
        self.assertEqual(order_res.data["items"][0]["unit_price"], 750_000)

        # حذف تخفیف باید فوراً از بخش تخفیف‌دار حذف شود و قیمت به حالت عادی برگردد
        remove = self.admin_client.patch(
            f"/api/admin/products/{self.product.id}/",
            {"discount_percent": 0},
            format="json",
        )
        self.assertEqual(remove.status_code, status.HTTP_200_OK)
        discounted = self.client.get("/api/catalog/home/discounted/")
        self.assertEqual(discounted.data["section"]["products"], [])
        detail = self.client.get(f"/api/catalog/products/{self.product.slug}/")
        self.assertEqual(detail.data["final_price"], 1_000_000)
        self.assertFalse(detail.data["is_discounted"])


class CategoryManagementTests(TestCase):
    """مدیریت پویا، ترتیب، حذف ایمن و اعتبارسنجی دسته‌بندی‌ها."""

    def setUp(self):
        self.client = APIClient()
        self.admin_client = APIClient()
        self.staff = User.objects.create_user(
            mobile="09120000055",
            password="SI_SECRET_PASSWORD_CAT_9K2LMN",
            is_staff=True,
            is_superuser=True,
        )
        self.admin_client.force_authenticate(self.staff)
        self.brand = Brand.objects.create(name="برند تست", slug="test-brand", is_active=True)

    def _category(self, name, slug, **kwargs):
        return Category.objects.create(name=name, slug=slug, **kwargs)

    def _product(self, category, slug="cat-product"):
        return Product.objects.create(
            name="محصول دسته‌بندی",
            slug=slug,
            description="توضیح",
            category=category,
            brand=self.brand,
            gender="unisex",
            base_price=500_000,
            status="published",
        )

    def test_admin_reorder_persists_and_public_order_matches(self):
        first = self._category("اول", "first", sort_order=0)
        second = self._category("دوم", "second", sort_order=1)
        third = self._category("سوم", "third", sort_order=2)

        res = self.admin_client.post(
            "/api/admin/categories/reorder/",
            {
                "items": [
                    {"id": third.id, "sort_order": 0},
                    {"id": first.id, "sort_order": 1},
                    {"id": second.id, "sort_order": 2},
                ]
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(
            list(Category.objects.order_by("sort_order").values_list("id", flat=True)),
            [third.id, first.id, second.id],
        )
        public = self.client.get(reverse("category-list"))
        self.assertEqual(
            [item["id"] for item in public.data["results"]],
            [third.id, first.id, second.id],
        )

        # کاربر عادی اجازه تغییر ترتیب ندارد
        regular = User.objects.create_user(
            mobile="09120000056", password="SI_SECRET_PASSWORD_CAT_REG_2"
        )
        self.client.force_authenticate(regular)
        denied = self.client.post(
            "/api/admin/categories/reorder/",
            {"items": [{"id": first.id, "sort_order": 0}]},
            format="json",
        )
        self.assertIn(denied.status_code, (401, 403))

    def test_admin_create_category_slug_uniqueness_and_visibility(self):
        existing = self._category("موجود", "existing-slug")
        dup = self.admin_client.post(
            "/api/admin/categories/",
            {"name": "تکراری", "slug": "existing-slug"},
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        created = self.admin_client.post(
            "/api/admin/categories/",
            {"name": "دسته جدید", "slug": "", "is_active": True, "sort_order": 5},
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        new_id = created.data["result"]["id"]
        self.assertTrue(Category.objects.get(pk=new_id).slug)

        # ایجاد دسته دیگر با همان نام باید slug یکتا بسازد
        second = self.admin_client.post(
            "/api/admin/categories/",
            {"name": "دسته جدید", "slug": "", "is_active": True},
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED, second.data)
        self.assertNotEqual(
            Category.objects.get(pk=new_id).slug,
            Category.objects.get(pk=second.data["result"]["id"]).slug,
        )

        # API عمومی فقط دسته‌های فعال را برمی‌گرداند
        public_ids = [c["id"] for c in self.client.get(reverse("category-list")).data["results"]]
        self.assertIn(new_id, public_ids)
        self.assertIn(existing.id, public_ids)
        self.admin_client.patch(
            f"/api/admin/categories/{new_id}/", {"is_active": False}, format="json"
        )
        public_ids = [c["id"] for c in self.client.get(reverse("category-list")).data["results"]]
        self.assertNotIn(new_id, public_ids)

    def test_admin_list_includes_product_count(self):
        category = self._category("پر محصول", "with-products")
        self._product(category)
        res = self.admin_client.get("/api/admin/categories/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        row = next(item for item in res.data["results"] if item["id"] == category.id)
        self.assertEqual(row["product_count"], 1)
        self.assertEqual(row["children_count"], 0)

    def test_delete_category_with_products_or_children_is_blocked(self):
        category = self._category("دارای محصول", "has-products")
        product = self._product(category)
        res = self.admin_client.delete(f"/api/admin/categories/{category.id}/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(Product.objects.filter(pk=product.pk).exists())
        self.assertTrue(Category.objects.filter(pk=category.id).exists())

        # حذف از مسیر عمومی کاتالوگ هم باید مسدود شود
        self.admin_client.delete(f"/api/admin/categories/{category.id}/")
        catalog_delete = self.admin_client.delete(
            reverse("category-detail", kwargs={"slug": category.slug})
        )
        self.assertEqual(catalog_delete.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(Product.objects.filter(pk=product.pk).exists())

        parent = self._category("والد", "parent-cat")
        self._category("فرزند", "child-cat", parent=parent)
        child_block = self.admin_client.delete(f"/api/admin/categories/{parent.id}/")
        self.assertEqual(child_block.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(Category.objects.filter(pk=parent.id).exists())

        empty = self._category("خالی", "empty-cat")
        ok = self.admin_client.delete(f"/api/admin/categories/{empty.id}/")
        self.assertEqual(ok.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Category.objects.filter(pk=empty.id).exists())

    def test_inactive_parent_hides_children_and_products(self):
        parent = self._category("والد غیرفعال", "inactive-parent", is_active=False)
        child = self._category("فرزند فعال", "active-child", parent=parent, is_active=True)
        product = self._product(child, slug="child-product-hidden")

        public_categories = [
            c["id"] for c in self.client.get(reverse("category-list")).data["results"]
        ]
        self.assertNotIn(parent.id, public_categories)
        self.assertNotIn(child.id, public_categories)

        public_products = self.client.get(reverse("product-list"))
        self.assertNotIn(
            product.id, [item["id"] for item in public_products.data["results"]]
        )
        detail = self.client.get(reverse("product-detail", kwargs={"slug": product.slug}))
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

        # فعال کردن والد، فرزند و محصول را دوباره نمایش می‌دهد
        self.admin_client.patch(
            f"/api/admin/categories/{parent.id}/", {"is_active": True}, format="json"
        )
        public_categories = [
            c["id"] for c in self.client.get(reverse("category-list")).data["results"]
        ]
        self.assertIn(child.id, public_categories)
        detail = self.client.get(reverse("product-detail", kwargs={"slug": product.slug}))
        self.assertEqual(detail.status_code, status.HTTP_200_OK)

    def test_category_serializer_rejects_duplicate_slug_and_parent_cycle(self):
        first = self._category("اول", "slug-one")
        second = self._category("دوم", "slug-two")
        self.admin_client.force_authenticate(self.staff)
        dup = self.admin_client.post(
            reverse("category-list"),
            {"name": "سه", "slug": "slug-one"},
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)
        cycle = self.admin_client.patch(
            reverse("category-detail", kwargs={"slug": second.slug}),
            {"parent": first.id},
            format="json",
        )
        self.assertEqual(cycle.status_code, status.HTTP_200_OK)
        # تبدیل والد به فرزندِ خودش (چرخه) باید رد شود
        cycle_back = self.admin_client.patch(
            reverse("category-detail", kwargs={"slug": first.slug}),
            {"parent": second.id},
            format="json",
        )
        self.assertEqual(cycle_back.status_code, status.HTTP_400_BAD_REQUEST)
