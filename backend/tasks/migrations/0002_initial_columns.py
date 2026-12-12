from django.db import migrations


def create_columns(apps, schema_editor):
    Column = apps.get_model("tasks", "Column")
    for position, name in enumerate(["À faire", "En cours", "Terminé"]):
        Column.objects.get_or_create(
            name=name,
            defaults={"position": position, "is_done": position == 2},
        )


class Migration(migrations.Migration):
    dependencies = [("tasks", "0001_initial")]
    operations = [migrations.RunPython(create_columns, migrations.RunPython.noop)]
