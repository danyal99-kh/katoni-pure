"""Sitemap برای سئو محصولات و دسته‌بندی‌های KATONI PURE."""

from django.contrib.sitemaps import Sitemap
from .models import Product, Category


class ProductSitemap(Sitemap):
    changefreq = "weekly"
    priority = 0.9

    def items(self):
        return Product.objects.filter(
            status="published",
            category__is_active=True,
            brand__is_active=True,
        )

    def lastmod(self, obj):
        return obj.updated_at or obj.created_at

    def location(self, obj):
        return f"/products/{obj.slug}/"


class CategorySitemap(Sitemap):
    changefreq = "weekly"
    priority = 0.8

    def items(self):
        return Category.objects.filter(is_active=True)

    def lastmod(self, obj):
        return obj.created_at

    def location(self, obj):
        return f"/categories/{obj.slug}/"
