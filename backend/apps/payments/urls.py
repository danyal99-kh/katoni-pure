from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import PaymentViewSet
from .card_views import (
    CardPaymentDetailView,
    CardPaymentListCreateView,
    CardPaymentReceiptView,
    CardPaymentStartView,
    CardPaymentSubmitView,
    CardSettingsView,
)

router = DefaultRouter()
router.register(r"", PaymentViewSet, basename="payment")

urlpatterns = [
    # پرداخت کارت‌به‌کارت (مسیرهای اختصاصی پیش از router عمومی)
    path("card/settings/", CardSettingsView.as_view(), name="card-payment-settings"),
    path("card/start/", CardPaymentStartView.as_view(), name="card-payment-start"),
    path("card/", CardPaymentListCreateView.as_view(), name="card-payment-list"),
    path("card/<int:pk>/", CardPaymentDetailView.as_view(), name="card-payment-detail"),
    path("card/<int:pk>/submit/", CardPaymentSubmitView.as_view(), name="card-payment-submit"),
    path("card/<int:pk>/receipt/", CardPaymentReceiptView.as_view(), name="card-payment-receipt"),
    path("", include(router.urls)),
]
