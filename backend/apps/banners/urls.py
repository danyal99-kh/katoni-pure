from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import BasketballBannerPublicView, BannerViewSet

router = DefaultRouter()
router.register(r"", BannerViewSet, basename="banner")

urlpatterns = [
    # مسیر ثابت باید پیش از Router بیاید تا با مسیر جزئیات بنر تداخل نکند.
    path(
        "basketball-section/",
        BasketballBannerPublicView.as_view(),
        name="basketball-section-banner",
    ),
    path("", include(router.urls)),
]