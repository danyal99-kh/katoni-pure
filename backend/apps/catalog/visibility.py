"""شرط‌های دسترسی عمومی برای دسته‌بندی‌ها (فعال بودن خود و همه والدین)."""

from django.db.models import Q


def active_ancestry_q(prefix="", depth=6):
    """فیلتر OR برای دسته‌بندی‌هایی که خودشان و همه والدینشان فعال هستند.

    ``prefix`` برای اعمال روی رابطه‌ها (مثلاً ``category``) استفاده می‌شود.
    """
    base = f"{prefix}__" if prefix else ""
    path = f"{base}parent"
    condition = Q(**{f"{path}__isnull": True})
    chain = None
    for _ in range(depth):
        step = Q(**{f"{path}__is_active": True})
        chain = step if chain is None else (chain & step)
        condition |= chain & Q(**{f"{path}__parent__isnull": True})
        path = f"{path}__parent"
    return condition
