from django.core.management.base import BaseCommand

from apps.orders.services import expire_stale_orders


class Command(BaseCommand):
    help = "لغو سفارش‌های پرداخت‌نشده منقضی‌شده و آزادسازی رزرو موجودی"

    def handle(self, *args, **options):
        count = expire_stale_orders()
        self.stdout.write(self.style.SUCCESS(f"Expired orders released: {count}"))
