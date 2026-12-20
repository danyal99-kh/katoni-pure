from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    CategoryViewSet, BrandViewSet, ProductAttributeViewSet,
    ProductViewSet, ProductVariantViewSet, ProductImageViewSet,
    HomeSectionListView, HomeSectionDetailView,
)

router = DefaultRouter()
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"brands", BrandViewSet, basename="brand")
router.register(r"attributes", ProductAttributeViewSet, basename="attribute")
router.register(r"products", ProductViewSet, basename="product")
router.register(r"variants", ProductVariantViewSet, basename="variant")
router.register(r"images", ProductImageViewSet, basename="product-image")

urlpatterns = [
    path("home/", HomeSectionListView.as_view(), name="home-sections"),
    path("home/<str:section_key>/", HomeSectionDetailView.as_view(), name="home-section-detail"),
    path("", include(router.urls)),
]
