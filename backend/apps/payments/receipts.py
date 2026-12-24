"""اعتبارسنجی امن و بازکدگذاری رسیدهای پرداخت کارت‌به‌کارت.

اصول امنیتی:
- فقط تصویر واقعی JPEG/PNG/WebP پذیرفته می‌شود (نه بر اساس پسوند یا ادعای کلاینت).
- Content-Type اعلامی، امضای جادویی فایل و خروجی واقعی Pillow باید هم‌خوان باشند.
- فایل با Pillow کاملاً دیکود و به JPEG سالم بازکدگذاری می‌شود تا متادیتا،
  محتوای اجرایی و ساختارهای مخرب حذف شوند.
- حجم ورودی حداکثر ۵ مگابایت، ابعاد و تعداد پیکسل‌ها محدود است.
"""

import io
import re
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_RECEIPT_BYTES = 5 * 1024 * 1024
MAX_IMAGE_SIDE = 3000
MAX_SOURCE_PIXELS = 40_000_000
REENCODE_QUALITY = 88

ALLOWED_CONTENT_TYPES = {
    "image/jpeg": "JPEG",
    "image/jpg": "JPEG",
    "image/pjpeg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WEBP",
}
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

MAGIC_SIGNATURES = {
    "JPEG": lambda data: data[:3] == b"\xff\xd8\xff",
    "PNG": lambda data: data[:8] == b"\x89PNG\r\n\x1a\n",
    "WEBP": lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP",
}


class ReceiptValidationError(ValueError):
    """خطای اعتبارسنجی رسید با پیام فارسی قابل نمایش به کاربر."""


@dataclass
class ProcessedReceipt:
    content: bytes
    content_type: str = "image/jpeg"
    extension: str = "jpg"
    width: int = 0
    height: int = 0


def _normalize_content_type(value):
    return str(value or "").split(";")[0].strip().lower()


def validate_and_reencode_receipt(uploaded_file):
    """ورودی UploadedFile را بررسی و خروجی JPEG پاک‌سازی‌شده برمی‌گرداند."""
    if uploaded_file is None:
        raise ReceiptValidationError("بارگذاری تصویر رسید الزامی است.")

    size = int(getattr(uploaded_file, "size", 0) or 0)
    if size <= 0:
        raise ReceiptValidationError("فایل رسید خالی یا نامعتبر است.")
    if size > MAX_RECEIPT_BYTES:
        raise ReceiptValidationError("حجم تصویر رسید نباید بیشتر از ۵ مگابایت باشد.")

    declared_type = _normalize_content_type(getattr(uploaded_file, "content_type", ""))
    if declared_type not in ALLOWED_CONTENT_TYPES:
        raise ReceiptValidationError(
            "فرمت فایل مجاز نیست؛ فقط تصویر JPG، PNG یا WebP پذیرفته می‌شود."
        )
    expected_format = ALLOWED_CONTENT_TYPES[declared_type]

    try:
        uploaded_file.seek(0)
        raw = uploaded_file.read(MAX_RECEIPT_BYTES + 1)
    except Exception:
        raise ReceiptValidationError("خواندن فایل رسید انجام نشد.")
    finally:
        try:
            uploaded_file.seek(0)
        except Exception:
            pass

    if not raw:
        raise ReceiptValidationError("فایل رسید خالی یا نامعتبر است.")
    if len(raw) > MAX_RECEIPT_BYTES:
        raise ReceiptValidationError("حجم تصویر رسید نباید بیشتر از ۵ مگابایت باشد.")

    # بررسی امضای واقعی فایل (magic bytes) پیش از دیکود.
    detected_by_magic = None
    for fmt, matcher in MAGIC_SIGNATURES.items():
        try:
            if matcher(raw):
                detected_by_magic = fmt
                break
        except Exception:
            continue
    if detected_by_magic is None:
        raise ReceiptValidationError("فایل ارسالی تصویر معتبر نیست.")
    if detected_by_magic != expected_format:
        raise ReceiptValidationError("نوع فایل با محتوای تصویر تطابق ندارد.")

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            actual_format = (probe.format or "").upper()
            if actual_format not in ALLOWED_FORMATS:
                raise ReceiptValidationError("فرمت واقعی تصویر مجاز نیست.")
            if actual_format != expected_format:
                raise ReceiptValidationError("نوع فایل با محتوای تصویر تطابق ندارد.")
            width, height = probe.size
            if width <= 0 or height <= 0:
                raise ReceiptValidationError("ابعاد تصویر نامعتبر است.")
            if width > 12000 or height > 12000 or width * height > MAX_SOURCE_PIXELS:
                raise ReceiptValidationError("ابعاد تصویر رسید بیش از حد مجاز است.")
            probe.verify()

        # بازگشایی مجدد بعد از verify برای دیکود کامل و بازکدگذاری.
        with Image.open(io.BytesIO(raw)) as img:
            img.seek(0)
            img = ImageOps.exif_transpose(img)
            img.load()
            if img.mode in ("RGBA", "LA") or (
                img.mode == "P" and "transparency" in img.info
            ):
                rgba = img.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 255, 255))
                background.paste(rgba, mask=rgba.getchannel("A"))
                rgb = background
            else:
                rgb = img.convert("RGB")
            if max(rgb.size) > MAX_IMAGE_SIDE:
                rgb.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            rgb.save(
                output,
                format="JPEG",
                quality=REENCODE_QUALITY,
                optimize=True,
                progressive=False,
            )
            cleaned = output.getvalue()
            out_width, out_height = rgb.size
    except ReceiptValidationError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise ReceiptValidationError("فایل ارسالی تصویر معتبر نیست یا آسیب‌دیده است.")
    except Exception:
        raise ReceiptValidationError("پردازش تصویر رسید انجام نشد؛ لطفاً تصویر دیگری انتخاب کنید.")

    if not cleaned or len(cleaned) > MAX_RECEIPT_BYTES * 2:
        raise ReceiptValidationError("تصویر رسید پس از پردازش معتبر نیست.")
    # خروجی باید امضای JPEG داشته باشد.
    if not MAGIC_SIGNATURES["JPEG"](cleaned):
        raise ReceiptValidationError("خروجی پردازش تصویر معتبر نیست.")

    return ProcessedReceipt(
        content=cleaned,
        width=out_width,
        height=out_height,
    )


def normalize_persian_digits(value):
    text = str(value or "").strip()
    text = text.translate(
        str.maketrans(
            "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
            "01234567890123456789",
        )
    )
    return text


def parse_amount(value, label="مبلغ"):
    text = normalize_persian_digits(value)
    text = re.sub(r"[,\s٬،]", "", text)
    if not text:
        raise ReceiptValidationError(f"وارد کردن {label} الزامی است.")
    if not re.fullmatch(r"\d+", text):
        raise ReceiptValidationError(f"{label} باید عدد صحیح مثبت باشد.")
    amount = int(text)
    if amount <= 0:
        raise ReceiptValidationError(f"{label} باید بزرگ‌تر از صفر باشد.")
    if amount > 10**15:
        raise ReceiptValidationError(f"{label} نامعتبر است.")
    return amount
