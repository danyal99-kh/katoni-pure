from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import DiscountCodeViewSet

router = DefaultRouter()
router.register(r"", DiscountCodeViewSet, basename="discount")

urlpatterns = [
    path("", include(router.urls)),
]