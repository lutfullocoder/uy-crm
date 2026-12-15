"""Mahsulot katalogi olib tashlandi (B11): sotuvda "nima sotildi" matni. Mavjud mahsulot sotuvlari nomi ko'chiriladi."""
from django.db import migrations, models
from django.db.models import Q


def copy_product_names(apps, schema_editor):
    Sale = apps.get_model("realty", "Sale")
    for sale in Sale.objects.filter(product__isnull=False).select_related("product"):
        sale.title = sale.product.name
        sale.save(update_fields=["title"])


class Migration(migrations.Migration):
    dependencies = [
        ("configurator", "0011_company_realty_preset"),
        ("realty", "0002_sale_product_alter_sale_apartment_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="sale", name="title",
            field=models.CharField(blank=True, help_text="Kvartirasiz sotuvda: kurs, xizmat yoki tovar nomi",
                                   max_length=160, verbose_name="nima sotildi"),
        ),
        migrations.RunPython(copy_product_names, migrations.RunPython.noop),
        migrations.RemoveConstraint(model_name="sale", name="sale_has_subject"),
        migrations.RemoveField(model_name="sale", name="product"),
        migrations.AddConstraint(
            model_name="sale",
            constraint=models.CheckConstraint(condition=Q(apartment__isnull=False) | ~Q(title=""),
                                              name="sale_has_subject"),
        ),
    ]
