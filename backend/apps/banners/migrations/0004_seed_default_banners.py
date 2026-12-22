from datetime import timedelta
from pathlib import Path

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import migrations
from django.utils import timezone


ASSETS_DIR = Path(__file__).resolve().parent.parent / "seed_assets"

DEFAULT_BANNERS = [
    {
        "title": "MOVE BEYOND LIMITS",
        "display_title": "MOVE BEYOND LIMITS",
        "description": "کالکشن کفش بسکتبال KATONI PURE؛ ساخته‌شده برای رقابت، جهش و عبور از مرزها. بازی رو متفاوت شروع کن.",
        "button_text": "کالکشن بسکتبال",
        "image": "hero-basketball.jpg",
        "link_url": "/shop?search=%D8%A8%D8%B3%DA%A9%D8%AA%D8%A8%D8%A7%D9%84",
        "placement": "HERO",
        "sort_order": 10,
    },
    {
        "title": "قدرت در هر قدم.",
        "display_title": "قدرت در هر قدم.",
        "description": "کفش‌های رانینگ و تمرینی با فناوری روز دنیا؛ سبک، سریع و بی‌محدودیت. انتخاب حرفه‌ای‌ها.",
        "button_text": "مشاهده کالکشن رانینگ",
        "image": "hero-running.jpg",
        "link_url": "/shop?search=%D8%B1%D8%A7%D9%86%DB%8C%D9%86%DA%AF",
        "placement": "HERO",
        "sort_order": 11,
    },
    {
        "title": "برای رقابت ساخته شدی.",
        "display_title": "برای رقابت ساخته شدی.",
        "description": "از زمین بسکتبال تا خیابان؛ جدیدترین کالکشن کفش‌های ورزشی KATONI PURE وارد شد.",
        "button_text": "ورود به فروشگاه",
        "image": "hero-beyond.jpg",
        "link_url": "/shop",
        "placement": "HERO",
        "sort_order": 12,
    },
    {
        "title": "کالکشن بسکتبال",
        "display_title": "برای رقابت ساخته شدی.",
        "description": "کفش‌های بسکتبال با پشتیبانی و واکنش سریع برای تسلط بر زمین.",
        "button_text": "ورود به کالکشن بسکتبال",
        "image": "basketball-collection.jpg",
        "link_url": "/shop?search=%D8%A8%D8%B3%DA%A9%D8%AA%D8%A8%D8%A7%D9%84",
        "placement": "PROMO_LEFT",
        "sort_order": 0,
    },
    {
        "title": "کالکشن رانینگ",
        "display_title": "قدرت در هر قدم.",
        "description": "سبک، سریع و آماده برای دویدن؛ کالکشن رانینگ و تمرین KATONI PURE.",
        "button_text": "مشاهده کالکشن رانینگ",
        "image": "running-collection.jpg",
        "link_url": "/shop?search=%D8%B1%D8%A7%D9%86%DB%8C%D9%86%DA%AF",
        "placement": "PROMO_RIGHT",
        "sort_order": 1,
    },
]


def seed_default_banners(apps, schema_editor):
    Banner = apps.get_model("banners", "Banner")
    # فقط روی دیتابیس‌های دارای داده اجرا می‌شود تا داده‌های فعلی حفظ شوند و
    # دیتابیس تست/خالی با رکوردهای پیش‌فرض آلوده نشود.
    if not Banner.objects.exists():
        return
    now = timezone.now()
    for item in DEFAULT_BANNERS:
        if Banner.objects.filter(title=item["title"]).exists():
            continue
        source = ASSETS_DIR / item["image"]
        if not source.exists():
            continue
        with source.open("rb") as fh:
            saved_name = default_storage.save(
                f"banners/{item['image']}",
                ContentFile(fh.read()),
            )
        Banner.objects.create(
            title=item["title"],
            display_title=item["display_title"],
            description=item["description"],
            button_text=item["button_text"],
            image_desktop=saved_name,
            image_mobile=saved_name,
            link_url=item["link_url"],
            placement=item["placement"],
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=3650),
            is_active=True,
            sort_order=item["sort_order"],
            slide_interval_ms=5000,
        )


class Migration(migrations.Migration):

    dependencies = [
        ("banners", "0003_banner_slide_interval_ms_alter_banner_sort_order"),
    ]

    operations = [
        migrations.RunPython(seed_default_banners, migrations.RunPython.noop),
    ]
