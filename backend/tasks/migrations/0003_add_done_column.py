from django.db import migrations
from django.db.models import Max


def ensure_done_column(apps, schema_editor):
    Column = apps.get_model("tasks", "Column")
    done_column = Column.objects.filter(name="Terminé").first()
    if done_column is None:
        maximum = Column.objects.aggregate(maximum=Max("position"))["maximum"]
        done_column = Column.objects.create(
            name="Terminé",
            position=0 if maximum is None else maximum + 1,
        )
    else:
        maximum = Column.objects.aggregate(maximum=Max("position"))["maximum"]
        if Column.objects.count() >= 4:
            done_column.position = maximum + 1
            done_column.save(update_fields=["position"])

    Column.objects.exclude(pk=done_column.pk).update(is_done=False)
    Column.objects.filter(pk=done_column.pk).update(is_done=True)


class Migration(migrations.Migration):
    dependencies = [("tasks", "0002_initial_columns")]

    operations = [migrations.RunPython(ensure_done_column, migrations.RunPython.noop)]
