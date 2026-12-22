from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0005_productvariant_color_hex"),
    ]

    operations = [
        migrations.AddField(
            model_name="brand",
            name="sort_order",
            field=models.PositiveIntegerField(default=0, verbose_name="ترتیب نمایش"),
        ),
        migrations.AlterModelOptions(
            name="brand",
            options={
                "ordering": ["sort_order", "name"],
                "verbose_name": "برند",
                "verbose_name_plural": "برندها",
            },
        ),
    ]
