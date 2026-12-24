"""فضای ذخیره‌سازی خصوصی فایل‌های حساس (رسیدهای کارت‌به‌کارت).

این فایل‌ها هرگز نباید از مسیر عمومی /media/ سرو شوند. مسیر واقعی از تنظیم
PRIVATE_MEDIA_ROOT خوانده می‌شود و در استقرار Docker روی یک والیوم جداگانه
(non-public) مانت می‌شود.
"""

import os
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage


class PrivateMediaStorage(FileSystemStorage):
    """FileSystemStorage با مسیر پویا از PRIVATE_MEDIA_ROOT و بدون URL عمومی."""

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("base_url", None)
        super().__init__(*args, **kwargs)

    @property
    def base_location(self):
        return os.path.abspath(str(settings.PRIVATE_MEDIA_ROOT))

    @property
    def location(self):
        return self.base_location

    def url(self, name):
        raise ValueError("فایل‌های خصوصی آدرس عمومی ندارند و فقط از API امن قابل دریافت‌اند.")

    def path(self, name):
        # جلوگیری از path traversal؛ مسیر نهایی باید داخل PRIVATE_MEDIA_ROOT بماند.
        safe_name = str(name or "").replace("\\", "/").lstrip("/")
        full_path = Path(self.location).joinpath(safe_name).resolve()
        root = Path(self.location).resolve()
        if root != full_path and root not in full_path.parents:
            raise ValueError("مسیر فایل خصوصی نامعتبر است.")
        return str(full_path)


private_receipt_storage = PrivateMediaStorage()
