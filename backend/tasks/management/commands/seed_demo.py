from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from tasks.models import Column, Task
from tasks.views import next_position


class Command(BaseCommand):
    help = "Ajoute quelques tâches fictives sans effacer les tâches existantes."

    def handle(self, *args, **options):
        rows = [
            ("À faire", "Maquetter la page d’accueil", "Proposer deux variantes de mise en page.", "haute", 4, ["Design", "Frontend"]),
            ("À faire", "Préparer le guide utilisateur", "Documenter les étapes de démarrage.", "basse", 8, ["Documentation"]),
            ("En cours", "Configurer l’API REST", "Vérifier les opérations de gestion.", "moyenne", 2, ["Backend"]),
            ("En cours", "Corriger les états vides", "", "haute", -1, ["Frontend", "Urgent"]),
            ("Terminé", "Initialiser le dépôt Git", "Créer la structure du projet.", "basse", -2, ["Organisation"]),
        ]
        for column_name, title, description, priority, days, labels in rows:
            column = Column.objects.filter(name=column_name).first()
            if column and not Task.objects.filter(title=title).exists():
                Task.objects.create(
                    column=column, title=title, description=description,
                    priority=priority, due_date=timezone.localdate() + timedelta(days=days),
                    labels=labels, position=next_position(column.tasks.all()),
                )
        self.stdout.write(self.style.SUCCESS("Exemples ajoutés."))
