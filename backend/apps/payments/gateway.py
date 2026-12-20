"""
آداپتور درگاه پرداخت KATONI PURE.

فعلاً درگاه زرین‌پال (API v4) پیاده‌سازی شده است. تا زمانی که
`PAYMENT_PROVIDER=zarinpal` و `PAYMENT_MERCHANT_ID` و
`PAYMENT_CALLBACK_URL` معتبر تنظیم نشده باشند، هیچ پرداخت موفقی
شبیه‌سازی یا ثبت نمی‌شود.
"""

import json
import urllib.error
import urllib.request

from django.conf import settings


class PaymentGatewayError(Exception):
    pass


class PaymentConfigurationError(PaymentGatewayError):
    pass


class PaymentVerificationError(PaymentGatewayError):
    pass


def get_provider():
    return str(getattr(settings, "PAYMENT_PROVIDER", "") or "").strip().lower()


def ensure_configured():
    provider = get_provider()
    if provider != "zarinpal":
        raise PaymentConfigurationError(
            "درگاه پرداخت پیکربندی نشده است. PAYMENT_PROVIDER را روی zarinpal تنظیم کنید."
        )
    if not getattr(settings, "PAYMENT_MERCHANT_ID", ""):
        raise PaymentConfigurationError(
            "شناسه پذیرنده درگاه پرداخت (PAYMENT_MERCHANT_ID) تنظیم نشده است."
        )
    if not getattr(settings, "PAYMENT_CALLBACK_URL", ""):
        raise PaymentConfigurationError(
            "آدرس بازگشت درگاه پرداخت (PAYMENT_CALLBACK_URL) تنظیم نشده است."
        )
    return provider


def _post_json(url, payload, timeout=15):
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        try:
            body = exc.read().decode("utf-8")
        except Exception:
            body = ""
        raise PaymentGatewayError(f"پاسخ نامعتبر از درگاه پرداخت (HTTP {exc.code}).")
    except Exception as exc:  # timeout / DNS / connection
        raise PaymentGatewayError("ارتباط با درگاه پرداخت برقرار نشد.")
    try:
        return json.loads(body) if body else {}
    except ValueError:
        raise PaymentGatewayError("پاسخ درگاه پرداخت قابل پردازش نبود.")


def request_payment(
    *, amount_toman, description, mobile="", order_number="", callback_url=None
):
    """درخواست تراکنش از زرین‌پال؛ خروجی شامل authority و payment_url است."""
    provider = ensure_configured()
    amount_rial = int(amount_toman) * 10
    if amount_rial <= 0:
        raise PaymentGatewayError("مبلغ قابل پرداخت نامعتبر است.")

    merchant_id = settings.PAYMENT_MERCHANT_ID
    payload = {
        "merchant_id": merchant_id,
        "amount": amount_rial,
        "callback_url": callback_url or settings.PAYMENT_CALLBACK_URL,
        "description": description or f"پرداخت سفارش {order_number}",
        "metadata": {
            "mobile": mobile or "",
            "order_number": order_number or "",
        },
    }
    request_url = getattr(
        settings,
        "ZARINPAL_REQUEST_URL",
        "https://payment.zarinpal.com/pg/v4/payment/request.json",
    )
    response = _post_json(request_url, payload)
    data = response.get("data") if isinstance(response, dict) else None
    code = data.get("code") if isinstance(data, dict) else None
    authority = data.get("authority") if isinstance(data, dict) else None
    if code != 100 or not authority:
        errors = response.get("errors") if isinstance(response, dict) else None
        message = ""
        if isinstance(errors, dict):
            message = str(errors.get("message") or errors.get("code") or "")
        raise PaymentGatewayError(
            "درخواست پرداخت توسط درگاه رد شد." + (f" ({message})" if message else "")
        )

    start_pay_url = getattr(
        settings,
        "ZARINPAL_START_PAY_URL",
        "https://payment.zarinpal.com/pg/StartPay/",
    ).rstrip("/")
    return {
        "provider": provider,
        "authority": str(authority),
        "payment_url": f"{start_pay_url}/{authority}",
        "raw": response,
    }


def verify_payment(*, authority, amount_toman):
    """
    تایید پرداخت نزد درگاه. فقط وقتی این تابع موفق برگردد پرداخت واقعی
    محسوب می‌شود. کدهای 100 (موفق) و 101 (قبلاً تایید شده) معتبرند.
    """
    provider = ensure_configured()
    if not authority:
        raise PaymentVerificationError("شناسه مرجع درگاه موجود نیست.")
    amount_rial = int(amount_toman) * 10
    payload = {
        "merchant_id": settings.PAYMENT_MERCHANT_ID,
        "amount": amount_rial,
        "authority": str(authority),
    }
    verify_url = getattr(
        settings,
        "ZARINPAL_VERIFY_URL",
        "https://payment.zarinpal.com/pg/v4/payment/verify.json",
    )
    response = _post_json(verify_url, payload)
    data = response.get("data") if isinstance(response, dict) else None
    code = data.get("code") if isinstance(data, dict) else None
    if code in (100, 101):
        return {
            "verified": True,
            "provider": provider,
            "code": code,
            "ref_id": str(data.get("ref_id") or ""),
            "card_pan": str(data.get("card_pan") or ""),
            "raw": response,
        }
    errors = response.get("errors") if isinstance(response, dict) else None
    message = ""
    if isinstance(errors, dict):
        message = str(errors.get("message") or "")
    return {
        "verified": False,
        "provider": provider,
        "code": code,
        "message": message or "پرداخت توسط درگاه تایید نشد.",
        "raw": response,
    }


def get_payment_url(authority):
    start_pay_url = getattr(
        settings,
        "ZARINPAL_START_PAY_URL",
        "https://payment.zarinpal.com/pg/StartPay/",
    ).rstrip("/")
    return f"{start_pay_url}/{authority}"
