from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    verbose_name = "Core"

    def ready(self):
        # برندسازی پنل مدیریت KATONI PURE (بعد از لود شدن اپ‌ها)
        from farvin.admin_customization import apply_admin_customization

        apply_admin_customization()