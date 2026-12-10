from django.db import models


def is_done_column_name(name):
    return name.strip().casefold() == "terminé"


class Column(models.Model):
    name = models.CharField(max_length=60, unique=True)
    position = models.PositiveIntegerField(default=0)
    is_done = models.BooleanField(default=False)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return self.name


class Task(models.Model):
    PRIORITIES = [
        ("basse", "Basse"),
        ("moyenne", "Moyenne"),
        ("haute", "Haute"),
    ]

    title = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    priority = models.CharField(max_length=10, choices=PRIORITIES, default="moyenne")
    due_date = models.DateField()
    labels = models.JSONField(default=list)
    column = models.ForeignKey(Column, on_delete=models.PROTECT, related_name="tasks")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["column_id", "position", "id"]

    def __str__(self):
        return self.title
