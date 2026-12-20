from django.db import migrations, models
import django.db.models.deletion
import django.utils.text


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Category",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=100, verbose_name="نام دسته‌بندی")),
                ("slug", models.SlugField(max_length=120, unique=True, verbose_name="شناسه URLs")),
                ("description", models.TextField(blank=True, verbose_name="توضیحات")),
                ("image", models.ImageField(blank=True, null=True, upload_to="categories/", verbose_name="تصویر دسته‌بندی")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("sort_order", models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "parent",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="children",
                        to="catalog.category",
                        verbose_name="دسته‌بندی والد",
                    ),
                ),
            ],
            options={
                "verbose_name": "دسته‌بندی",
                "verbose_name_plural": "دسته‌بندی‌ها",
                "ordering": ["sort_order", "name"],
            },
        ),
        migrations.CreateModel(
            name="Brand",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=100, verbose_name="نام برند")),
                ("slug", models.SlugField(max_length=120, unique=True, verbose_name="شناسه URLs")),
                ("logo", models.ImageField(blank=True, null=True, upload_to="brands/", verbose_name="لوگو برند")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "verbose_name": "برند",
                "verbose_name_plural": "برندها",
                "ordering": ["name"],
            },
        ),
        migrations.CreateModel(
            name="ProductAttribute",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=100, verbose_name="نام ویژگی")),
                ("code", models.SlugField(max_length=100, unique=True, verbose_name="کد ویژگی")),
                ("data_type", models.CharField(choices=[("text", "متن"), ("number", "عدد"), ("select", "انتخاب یک گزینه"), ("multiselect", "انتخاب چند گزینه"), ("boolean", "بله/خیر")], default="text", max_length=20, verbose_name="نوع داده")),
                ("is_filterable", models.BooleanField(default=True, verbose_name="قابل فیلتر در فروشگاه")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "verbose_name": "ویژگی پویا",
                "verbose_name_plural": "ویژگی‌های پویا",
                "ordering": ["name"],
            },
        ),
        migrations.CreateModel(
            name="Product",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=200, verbose_name="نام محصول")),
                ("slug", models.SlugField(max_length=220, unique=True, verbose_name="شناسه URLs")),
                ("description", models.TextField(verbose_name="توضیحات کامل")),
                ("short_description", models.TextField(blank=True, verbose_name="توضیحات کوتاه")),
                ("gender", models.CharField(choices=[("male", "مردانه"), ("female", "زنانه"), ("unisex", "یونیسکس")], default="unisex", max_length=20, verbose_name="جنسیت")),
                ("base_price", models.PositiveBigIntegerField(verbose_name="قیمت پایه (تومان)")),
                ("status", models.CharField(choices=[("draft", "پیش‌نویس"), ("published", "منتشر شده"), ("inactive", "غیرفعال")], default="draft", max_length=20, verbose_name="وضعیت")),
                ("is_featured", models.BooleanField(default=False, verbose_name="منتخب مدیر")),
                ("is_bestseller", models.BooleanField(default=False, verbose_name="پرفروش")),
                ("is_new", models.BooleanField(default=False, verbose_name="جدید")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("brand", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="products", to="catalog.brand", verbose_name="برند")),
                ("category", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="products", to="catalog.category", verbose_name="دسته‌بندی")),
            ],
            options={
                "verbose_name": "محصول",
                "verbose_name_plural": "محصولات",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="ProductAttributeValue",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("value", models.CharField(max_length=255, verbose_name="مقدار")),
                ("attribute", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to="catalog.productattribute", verbose_name="ویژگی")),
                ("product", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="attribute_values", to="catalog.product", verbose_name="محصول")),
            ],
            options={
                "verbose_name": "مقدار ویژگی محصول",
                "verbose_name_plural": "مقادیر ویژگی‌های محصول",
                "unique_together": {("product", "attribute")},
            },
        ),
        migrations.CreateModel(
            name="ProductVariant",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("color", models.CharField(max_length=60, verbose_name="رنگ")),
                ("size", models.CharField(max_length=20, verbose_name="سایز")),
                ("sku", models.CharField(max_length=60, unique=True, verbose_name="شناسه کالا (SKU)")),
                ("stock", models.PositiveIntegerField(default=0, verbose_name="موجودی")),
                ("reserved_stock", models.PositiveIntegerField(default=0, verbose_name="رزرو شده")),
                ("price_modifier", models.BigIntegerField(default=0, verbose_name="تغییر قیمت (تومان)")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("product", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="variants", to="catalog.product", verbose_name="محصول")),
            ],
            options={
                "verbose_name": "تنوع محصول (ورientasnt)",
                "verbose_name_plural": "تنوع‌های محصول",
                "unique_together": {("product", "color", "size")},
            },
        ),
        migrations.CreateModel(
            name="ProductImage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("image", models.ImageField(upload_to="products/", verbose_name="تصویر")),
                ("alt_text", models.CharField(blank=True, max_length=200, verbose_name="متن جایگزین (Alt)")),
                ("is_primary", models.BooleanField(default=False, verbose_name="تصویر اصلی")),
                ("sort_order", models.PositiveIntegerField(default=0, verbose_name="ترتیب")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("variant", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="images", to="catalog.productvariant", verbose_name="تنوع محصول")),
            ],
            options={
                "verbose_name": "تصویر محصول",
                "verbose_name_plural": "تصاویر محصول",
                "ordering": ["sort_order", "-created_at"],
            },
        ),
    ]