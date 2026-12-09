from django.db import migrations


def forwards(apps, schema_editor):
    # Ofis kartochkasi maydoni "har doim majburiy" bo'la olmaydi (operator uni ko'rmaydi).
    apps.get_model("configurator", "CustomField").objects.filter(section="office", is_required=True).update(
        is_required=False)


class Migration(migrations.Migration):
    dependencies = [("configurator", "0007_script")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
