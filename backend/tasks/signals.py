from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver
from .models import Column


@receiver(post_save, sender=get_user_model())
def create_personal_board(sender, instance, created, **kwargs):
    if not created:
        return

    with transaction.atomic():
        if Column.objects.filter(owner=instance).exists():
            return

        legacy_columns = Column.objects.filter(owner__isnull=True)
        if legacy_columns.exists():
            legacy_columns.update(owner=instance)
            return

        for position, name in enumerate(["À faire", "En cours", "Terminé"]):
            Column.objects.create(
                owner=instance,
                name=name,
                position=position,
                is_done=position == 2,
            )
