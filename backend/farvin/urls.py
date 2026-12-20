from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.contrib.sitemaps.views import sitemap
from django.http import HttpResponse
from apps.catalog.sitemaps import ProductSitemap, CategorySitemap
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

urlpatterns = [
    path("django-admin/", admin.site.urls),
    # API
    path("api/", include("apps.core.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/catalog/", include("apps.catalog.urls")),
    path("api/orders/", include("apps.orders.urls")),
    path("api/payments/", include("apps.payments.urls")),
    path("api/discounts/", include("apps.discounts.urls")),
    path("api/banners/", include("apps.banners.urls")),
    # API Schema
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Sitemap & Robots (SEO)
    path(
        "sitemap.xml",
        sitemap,
        {"sitemaps": {"products": ProductSitemap, "categories": CategorySitemap}},
        name="django-sitemap",
    ),
    path(
        "robots.txt",
        lambda r: HttpResponse(
            "User-agent: *\n"
            "Allow: /api/\n"
            "Disallow: /admin/\n"
            "Disallow: /django-admin/\n"
            "Disallow: /api/auth/\n"
            "Sitemap: /sitemap.xml\n",
            content_type="text/plain",
        ),
        name="robots-txt",
    ),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)