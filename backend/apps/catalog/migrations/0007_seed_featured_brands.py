from pathlib import Path

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import migrations


ASSETS_DIR = Path(__file__).resolve().parent.parent / "seed_assets"

DEFAULT_BRANDS = [
    ("Nike", "nike", "nike.svg", 1),
    ("Jordan", "jordan", "jordan.svg", 2),
    ("Adidas", "adidas", "adidas.svg", 3),
    ("Puma", "puma", "puma.svg", 4),
    ("Under Armour", "under-armour", "under-armour.svg", 5),
]


def seed_featured_brands(apps, schema_editor):
    Brand = apps.get_model("catalog", "Brand")
    # فقط روی دیتابیس‌های دارای داده اجرا می‌شود تا داده‌های فعلی حفظ شوند و
    # دیتابیس تست/خالی با رکوردهای پیش‌فرض آلوده نشود.
    if not Brand.objects.exists():
        return
    for name, slug, logo_file, sort_order in DEFAULT_BRANDS:
        if Brand.objects.filter(slug=slug).exists():
            continue
        source = ASSETS_DIR / logo_file
        logo_name = None
        if source.exists():
            with source.open("rb") as fh:
                logo_name = default_storage.save(
                    f"brands/{logo_file}",
                    ContentFile(fh.read()),
                )
        Brand.objects.create(
            name=name,
            slug=slug,
            logo=logo_name,
            is_active=True,
            sort_order=sort_order,
        )


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0006_brand_sort_order"),
    ]

    operations = [
        migrations.RunPython(seed_featured_brands, migrations.RunPython.noop),
    ]
