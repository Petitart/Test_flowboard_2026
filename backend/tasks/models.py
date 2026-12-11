from django.conf import settings
from django.db import models


def is_done_column_name(name):
    return name.strip().casefold() == "terminé"


class Column(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="kanban_columns",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=60)
    position = models.PositiveIntegerField(default=0)
    is_done = models.BooleanField(default=False)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(fields=["owner", "name"], name="unique_column_name_per_owner"),
        ]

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


class UserPresence(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="presence",
    )
    is_online = models.BooleanField(default=False)
    last_seen = models.DateTimeField()
