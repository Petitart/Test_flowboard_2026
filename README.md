# FlowBoard — MINIMAD

FlowBoard est une application de gestion de tâches de type Kanban. Elle permet d'organiser le travail dans des colonnes, de suivre les priorités et les échéances, et de gérer les comptes utilisateurs.

Version : 0.1.0 — documentation mise à jour le 12 décembre 2026.

Ce projet a été réalisé à partir de recherches, de codes sources disponibles sur les forums, de projets gratuits accessibles sur GitHub et de ressources dont je disposais déjà.

## Derniers correctifs

- Enregistrement de l'ordre des colonnes dans la base SQLite, avec contrôle des droits et validation de la position.
- Séparation du déplacement des colonnes et de celui des cartes pour éviter les conflits de glisser-déposer.
- Actualisation du statut en ligne toutes les 30 secondes ; un utilisateur sans signal depuis deux minutes est considéré hors ligne.
- Ajout de tests Django pour la réorganisation des colonnes, les positions invalides et les accès aux colonnes d'un autre utilisateur.
- Rétablissement de la configuration Django pour Coolify, avec conservation du volume de données.

Ces correctifs sont disponibles dans le [commit 76cd833](https://github.com/Petitart/Flowboard_min_2026/commit/76cd833dee95a87595e500802331822effd49c13). Leur validation en exécution reste à effectuer.

## 1. Installation et lancement en local

### Prérequis

- Python 3.14 (version utilisée par le Dockerfile).
- Node.js 24 et npm.
- Git et Visual Studio Code.

Cloner le dépôt puis ouvrir le dossier :

```powershell
git clone -b deploy-coolify https://github.com/Petitart/Flowboard_min_2026.git
cd Flowboard_min_2026
```

Si le projet est déjà présent sur l'ordinateur, ouvrir directement son dossier dans VS Code.

### Backend Django

Dans le premier terminal PowerShell, depuis la racine du projet :

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

Pour créer un administrateur, exécuter dans le dossier backend :

```powershell
.\.venv\Scripts\python.exe manage.py createsuperuser
```

La commande `manage.py seed_demo` est facultative et sert à générer des données de démonstration. Ne pas remplacer une base SQLite existante contenant des données utiles.

### Frontend Angular

Dans un deuxième terminal, depuis la racine du projet :

```powershell
cd frontend
npm ci
npm start
```

- Interface : http://localhost:4200
- API Django : http://127.0.0.1:8000/api/

Garder les deux terminaux ouverts. Pour arrêter les serveurs, utiliser Ctrl+C.

Lors de la première utilisation, il est possible de créer un compte depuis l'écran d'inscription. Chaque utilisateur possède son propre tableau. Les administrateurs peuvent créer des comptes et modifier les rôles depuis « Mon compte ».

## 2. Technologies utilisées et justification

| Technologie | Utilisation et raison du choix |
| --- | --- |
| Angular 22.2, TypeScript et CSS | Interface structurée en composants, réactive et adaptable aux écrans. |
| Angular CDK | Gestion du glisser-déposer des tâches. |
| Python et Django 6.1.4 | Gestion des données, des comptes, de l'authentification et des migrations. |
| Django REST Framework 3.18.3 | Création d'une API REST pour relier le frontend et le backend. |
| SQLite | Base légère, simple à installer et adaptée à cette première version. |
| Docker Compose | Exécution du frontend et du backend dans des conteneurs séparés. |
| Nginx et Gunicorn | Service de l'interface Angular et de l'application Django en production. |
| Git, GitHub et Coolify | Suivi des modifications, publication du code et déploiement. |

Les dépendances sont définies dans `backend/requirements.txt` et `frontend/package.json`. Le design reprend les couleurs de la charte MINIMAD : terre cuite, noir et blanc.

## 3. Fonctionnalités réalisées

### Fonctionnalités obligatoires

- Tableau Kanban avec les colonnes initiales À faire, En cours et Terminé.
- Création, modification et suppression des tâches.
- Titre, description, priorité, date d'échéance et étiquettes.
- Déplacement et réorganisation des cartes dans les colonnes.
- Recherche par titre ou description, filtres par priorité et étiquette.
- Identification des tâches en retard et compteurs par colonne.
- Enregistrement des tâches et de leur ordre dans SQLite.
- Interface responsive, formulaires avec validation et messages d'erreur.

### Fonctionnalités supplémentaires

- Inscription, connexion et déconnexion avec les sessions Django.
- Tableau personnel pour chaque utilisateur.
- Gestion des comptes et des rôles Administrateur / Membre.
- Menu Mon compte avec les informations du profil et la gestion des utilisateurs pour les administrateurs.
- Création, renommage et suppression des colonnes vides, sous réserve des règles du tableau.
- Statistiques des tâches et des priorités.
- Mode clair et mode sombre, préférence mémorisée dans le navigateur.
- Confirmation avant suppression et contrôles d'accessibilité de base.
- Déplacement horizontal des colonnes : route API de réorganisation et enregistrement de l'ordre ajoutés ; essais à confirmer.
- Affichage du statut en ligne/hors ligne : signal de présence toutes les 30 secondes et actualisation du statut dans le menu Mon compte ; essais à confirmer.

## 4. Organisation du projet

```text
FlowBoard/
  backend/
    config/              Configuration Django et routes API
    tasks/
      models.py          Modèles de données
      serializers.py     Validation et conversion des données
      views.py           Gestion des requêtes API
      migrations/        Évolution de la base de données
      tests.py           Tests Django
    manage.py
    requirements.txt
    Dockerfile
  frontend/
    src/app/             Composants et services Angular
    src/styles.css       Styles et thèmes
    package.json
    nginx.conf
    Dockerfile
  docker-compose.yml
  README.md
```

Angular communique avec Django via des requêtes HTTP. Django contrôle les droits d'accès, valide les informations et enregistre les données dans SQLite.

| Méthode | Route | Fonction |
| --- | --- | --- |
| POST | /api/auth/login/ | Connexion |
| POST | /api/auth/register/ | Inscription |
| GET | /api/auth/me/ | Utilisateur connecté ou session absente |
| POST | /api/auth/logout/ | Déconnexion |
| GET / POST | /api/tasks/ | Liste et création des tâches |
| PATCH / DELETE | /api/tasks/{id}/ | Modification et suppression |
| POST | /api/tasks/{id}/move/ | Déplacement d'une tâche |
| GET / POST | /api/columns/ | Liste et création des colonnes |
| PATCH / DELETE | /api/columns/{id}/ | Modification et suppression |
| POST | /api/columns/{id}/move/ | Réorganisation d'une colonne |
| POST | /api/auth/presence/ | Signal de présence |
| GET / POST | /api/users/ | Gestion des comptes par un administrateur |
| PATCH | /api/users/{id}/ | Modification du rôle |

## 5. Déploiement sur Coolify

La branche utilisée pour le déploiement est `deploy-coolify`.

Dépôt : https://github.com/Petitart/Flowboard_min_2026/tree/deploy-coolify

Le fichier `docker-compose.yml` contient deux services : frontend (port interne 80) et backend (port interne 8000). Le frontend attend que le backend soit opérationnel avant de démarrer.

Dans Coolify :

1. Sélectionner le dépôt GitHub et la branche `deploy-coolify`.
2. Utiliser Docker Compose avec le fichier `docker-compose.yml` à la racine.
3. Configurer les variables d'environnement suivantes avec les valeurs réelles du serveur :

| Variable | Valeur attendue |
| --- | --- |
| DJANGO_SECRET_KEY | Clé secrète unique et privée |
| DJANGO_ALLOWED_HOSTS | Nom de domaine public, sans https:// |
| DJANGO_CSRF_TRUSTED_ORIGINS | Origine complète, par exemple https://flowboard.example.com |

4. Associer le domaine HTTPS au service frontend, port 80.
5. Lancer le déploiement et consulter les logs des deux services.

Le mode production est activé par `FLOWBOARD_PRODUCTION=1` dans Docker Compose. Django utilise le fichier `/data/db.sqlite3`, stocké dans le volume persistant `flowboard_data`. Les migrations et la collecte des fichiers statiques sont exécutées au démarrage du backend.

Ne jamais supprimer ce volume pour effectuer une simple mise à jour. Sauvegarder régulièrement la base et conserver les secrets uniquement dans les variables d'environnement.

### Récupérer une mise à jour sur son ordinateur

Depuis la racine du projet, vérifier que la branche active est `deploy-coolify` et que le dossier de travail est propre :

```powershell
git branch --show-current
git status
git pull --ff-only origin deploy-coolify
git log -1 --oneline
```

En cas de modifications locales, les conserver dans un commit avant de synchroniser les branches. Aucun effacement de la base de données locale n'est nécessaire.

### Envoyer une mise à jour

Depuis la racine du projet, sur la branche `deploy-coolify` :

```powershell
git branch --show-current
git status
git add -A
git diff --cached --stat
git commit -m "Mise à jour de FlowBoard"
git pull --rebase origin deploy-coolify
git push origin deploy-coolify
```

Avant de valider le commit, vérifier que les fichiers indexés ne contiennent ni secrets ni base de données personnelle. En cas de conflit Git, le résoudre avant le push. Dans Coolify, cliquer sur Redeploy si le déploiement automatique n'est pas activé.

### État du déploiement

Un échec du contrôle de santé du backend a été constaté le 11 décembre 2026. La configuration de production Django a été rétablie (fichiers statiques, domaines autorisés, cookies sécurisés et base persistante). Le résultat du nouveau déploiement reste à vérifier dans Coolify.

## 6. Difficultés rencontrées

- La mise en place du survol et du glisser-déposer a été un peu difficile, car c’était la première fois que je réalisais ce type de fonctionnalité.
- Installation et lancement des deux serveurs dans les bons dossiers sous Windows.
- Synchronisation entre Angular et Django, notamment pour l'ordre des tâches.
- Gestion des sessions, des droits utilisateurs et de la protection CSRF.
- Synchronisation des branches Git et résolution des problèmes lors des mises à jour.
- Passage du développement local à Docker et Coolify, notamment le contrôle de santé et la configuration de production.

## 7. Améliorations envisagées

La priorité est de terminer les vérifications de déploiement et de réorganisation, puis de faire évoluer l'application selon les besoins des utilisateurs.

- Gestion de plusieurs tableaux et partage des tâches entre les membres.
- Attribution des tâches, commentaires et pièces jointes.
- Notifications et rappels des échéances.
- Historique des modifications et suivi des activités.
- Amélioration des icônes, boutons, contrastes et de l'expérience mobile.
- Sauvegardes automatiques et migration éventuelle vers PostgreSQL si les besoins augmentent.

## 8. Tests et vérifications

Backend, depuis le dossier backend :

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test
```

Frontend, depuis le dossier frontend :

```powershell
npm run build
```

Vérifications à effectuer avant la livraison : inscription, connexion, droits des comptes, création et modification des tâches, déplacement, recherche, filtres, persistance après actualisation, thème et affichage mobile. Tester également la conservation des données après redéploiement.

Pour vérifier les derniers correctifs, déplacer une colonne puis actualiser la page : son nouvel emplacement doit être conservé. Vérifier ensuite le déplacement des cartes entre colonnes. Ouvrir deux sessions dans des navigateurs distincts et contrôler le statut en ligne/hors ligne depuis un compte administrateur. Vérifier enfin qu'un membre ne peut pas accéder au tableau d'un autre utilisateur.

Les résultats des tests doivent être confirmés sur la dernière version ; les résultats obtenus sur les versions antérieures ne suffisent pas à valider les nouvelles modifications.

## 9. Remise du projet

Le code est disponible dans le dépôt GitHub indiqué ci-dessus. L'adresse de démonstration ou la vidéo de présentation doit être communiquée après vérification du fonctionnement.

Merci pour le temps consacré à l'évaluation de ce projet et pour l'opportunité de présenter FlowBoard. Cette première version pourra évoluer progressivement selon les retours et les besoins des utilisateurs.
