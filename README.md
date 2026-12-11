# FlowBoard — MINIMAD (V0.1.0)

Gestionnaire de tâches Kanban. Version locale, code volontairement simple pour être lu, testé et modifié. Ce projet a été préparé avec assistance IA sur la base de l'autorisation signalée par le candidat ; vérifier avec le responsable les modalités de remise et comprendre chaque fichier avant de présenter le travail.

## 1. Installation (Windows / VS Code)

Prérequis : Python (3.12 ou plus récent), Node.js 24.19.0 ou compatible Angular 22, npm, Git. Le dépôt contient les sources, pas les dépendances ni une base de données personnelle.

1. Décompresser le ZIP dans un **nouveau dossier**.
2. Ouvrir ce dossier FlowBoard dans VS Code.
3. Fermer les anciens serveurs qui utilisent les ports 8000 et 4200.
4. Suivre les commandes PowerShell ci-dessous dans les deux terminaux de VS Code.
5. Ouvrir http://localhost:4200.

### Installation manuelle (deux terminaux PowerShell)

Depuis le dossier FlowBoard, premier terminal :

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_demo
.\.venv\Scripts\python.exe manage.py runserver
```

La commande `seed_demo` est **facultative** : elle ajoute des données fictives et ne supprime aucune tâche. Sans elle, le tableau démarre avec les trois colonnes et aucune carte.

FlowBoard demande une connexion. Depuis la page d’accueil, cliquer sur **Créer un compte**, saisir un nom d’utilisateur, un mot de passe d’au moins 8 caractères et sa confirmation. Le compte standard est créé dans la base SQLite et connecté immédiatement. Aucun compte administrateur n’est nécessaire pour utiliser le tableau. Les comptes existants continuent de fonctionner.

Chaque compte dispose de ses propres colonnes et tâches. Une inscription publique reçoit le rôle **Membre** et ne peut consulter que son tableau. Pour initialiser un administrateur, créer un compte avec `python manage.py createsuperuser` ; depuis l’application, les administrateurs peuvent ensuite créer des comptes et attribuer les rôles **Administrateur** ou **Membre**. Un administrateur conserve également son espace personnel. Les données du tableau global existant sont rattachées au compte utilisateur le plus ancien lors de la migration.

**Si l’inscription ne fonctionne pas :**
- Utiliser un nom d’utilisateur sans espace et non encore utilisé.
- Choisir un mot de passe d’au moins 8 caractères, différent du nom d’utilisateur, non courant et non composé uniquement de chiffres. Saisir exactement le même mot de passe dans la confirmation.
- Ouvrir http://localhost:4200 (pas le port 8000 pour l’interface). Vérifier que les deux serveurs de la même version tournent sur les ports 8000 et 4200.
- En cas d’erreur CSRF, actualiser la page et autoriser les cookies pour localhost. La protection CSRF reste active.
- Si un autre serveur occupait déjà un port, arrêter l’ancien terminal (Ctrl+C), puis démarrer les deux serveurs de cette version. Exécuter `manage.py migrate` avant de démarrer Django.


L'administration Django reste facultative. Pour créer un superutilisateur (administration uniquement), utiliser `python manage.py createsuperuser` dans l'environnement virtuel. Les comptes créés depuis la page d'inscription n'ont aucun droit d'administration.

Deuxième terminal, depuis FlowBoard :

```powershell
cd frontend
npm ci
npm start
```

- Interface : http://localhost:4200
- API : http://127.0.0.1:8000/api/

Laisse les deux terminaux ouverts. Pour les arrêter, utilise Ctrl+C dans chacun. Si les ports sont déjà utilisés, arrête l'ancien projet avant de relancer.

### Utiliser le projet Git déjà créé

L'archive est indépendante et ne contient ni historique Git fabriqué ni dossier .git. Si tu souhaites conserver ton dépôt existant, fais une sauvegarde avant toute fusion. Ne copie pas les fichiers aveuglément par-dessus ton travail. Compare les dossiers, garde ton propre dossier .git et tes commits, puis enregistre les changements que tu as réellement examinés et réalisés. Ne remplace pas une base SQLite contenant des données utiles.

## 2. Technologies

- Angular 22, TypeScript et CSS pour l'interface.
- Angular CDK Drag & Drop pour le déplacement des cartes avec souris et écran tactile.
- Python, Django 6.1.4 et Django REST Framework 3.18.3 pour l'API.
- SQLite pour conserver les données localement. Les migrations créent la structure de la base.
- Angular CLI : proxy /api vers le serveur Python, évitant une configuration CORS supplémentaire en développement.

Les dépendances sont listées dans `frontend/package.json` et `backend/requirements.txt`. La V0.1.0 reprend les trois couleurs demandées à partir de la charte fournie : terre cuite `#C35C38`, noir `#231F20`, blanc `#FFFFFF`. Les gris neutres et nuances de terre cuite servent à la lisibilité et aux badges. Le rouge #B42318 est réservé à la priorité haute dans les cartes et les statistiques. Tous les logos graphiques ont été retirés de l’interface : le nom FlowBoard est affiché en texte uniquement. Les textes placés directement sur les fonds terre cuite sont blancs dans les deux thèmes. L’en-tête du tableau ne comporte plus de ligne noire sous le bandeau. Les fonds sont gris clair (#F5F5F5) et gris très sombre (#1A1A1A), avec des blocs sans contour décoratif. Les polices Heading Now et TT Firs Neue sont utilisées si installées, sinon Arial ; aucun fichier de police propriétaire n'est fourni.

La création rapide de tâches est retirée des colonnes En cours et Terminé ; la création générale et le déplacement des cartes restent disponibles.

Le bouton **Mode sombre / Mode clair** est disponible à la connexion, à l’inscription et dans le tableau. Il change toutes les couleurs (cartes, formulaires, listes, fenêtres) et mémorise la préférence localement, même après rechargement et déconnexion. Les variables CSS centralisées dans `frontend/src/styles.css` définissent les deux thèmes.

### Justification des choix

- Angular : demandé par le brief, composants réutilisables et une interface réactive.
- Django REST Framework : demandé par le brief, validation des données, authentification et API REST.
- SQLite : une base locale simple à installer, sans serveur de base de données supplémentaire.
- Angular CDK : déplacement des cartes sans implémenter toute la gestion de la souris et du tactile.

### Difficultés rencontrées

- L'installation sur Windows nécessite de lancer les commandes dans les bons dossiers et avec l'interpréteur de l'environnement virtuel.
- Une nouvelle archive ne contient pas les comptes ni les tâches de la base précédente ; il faut conserver sa base SQLite personnelle.
- Le passage entre deux colonnes nécessite de mettre à jour la position des cartes côté serveur.
- Une session absente à l'ouverture est un état normal : l'API renvoie maintenant 200 sans utilisateur, sans erreur console.

## 3. Organisation des fichiers à comprendre

```text
FlowBoard/
  backend/
    config/
      settings.py       configuration Django et SQLite
      urls.py           routes de l'API
    tasks/
      models.py         Task et Column : tables de données
      serializers.py    validation, conversion JSON, inscription
      views.py          opérations CRUD et déplacement
      migrations/       évolution de la base de données
      tests.py          tests de l'API
    manage.py           commandes Django
    requirements.txt
  frontend/
    src/
      app/
        models.ts       types TypeScript
        api.service.ts  communication HTTP avec Django
        auth.service.ts session, inscription et connexion
        login/          page de connexion et création du compte
        app.ts          logique principale et état du tableau
        app.html        interface du tableau
        task-card.ts    composant carte
        task-form.ts    composant formulaire
      styles.css        mise en page, thèmes clair/sombre et responsive
      main.ts           démarrage Angular
    proxy.conf.json
    package.json
```

## 4. Fonctionnement

Une carte appartient à une colonne. Son champ `position` détermine sa place dans la colonne. Le formulaire Angular transmet les données à Django par requête HTTP. Le sérialiseur valide les champs. Django écrit dans SQLite. Angular recharge les données depuis l'API après chaque modification.

| Méthode | Route | Rôle |
|---|---|---|
| GET | /api/auth/csrf/ | Initialiser le cookie CSRF |
| POST | /api/auth/login/ | Ouvrir une session (`username`, `password`) |
| POST | /api/auth/register/ | Créer un compte standard (`username`, `password`, `password_confirmation`) et ouvrir une session |
| GET | /api/auth/me/ | Lire l’utilisateur connecté, ou aucun utilisateur si la session est absente |
| POST | /api/auth/presence/ | Actualiser le statut en ligne de la session connectée |
| POST | /api/auth/logout/ | Fermer la session |
| GET | /api/tasks/ | Lire les tâches (session requise) |
| POST | /api/tasks/ | Créer |
| PUT / PATCH | /api/tasks/{id}/ | Modifier |
| DELETE | /api/tasks/{id}/ | Supprimer |
| POST | /api/tasks/{id}/move/ | Déplacer vers une colonne et un index |
| GET / POST | /api/columns/ | Lire / créer les colonnes |
| PATCH / DELETE | /api/columns/{id}/ | Renommer / supprimer une colonne |

Le déplacement reçoit deux valeurs : l'identifiant de la colonne de destination et l'index de la carte. Le back-end recalcule l'ordre dans les colonnes concernées au sein d'une transaction.

Le stockage local du navigateur n'est utilisé que pour le choix du thème, jamais pour les tâches.

## 5. Fonctionnalités

### Obligatoires

- Trois colonnes initiales : À faire, En cours, Terminé, avec compteurs.
- Création, modification et suppression avec confirmation.
- Titre obligatoire, description facultative, priorité haute rouge, priorité moyenne terre cuite, priorité basse neutre, date et étiquettes.
- Glisser-déposer entre colonnes et réordonnancement dans une colonne.
- Recherche sur le titre et la description, filtres priorité et étiquette combinables.
- Indication des tâches en retard (sauf celles terminées).
- Persistance de toutes les tâches et de leur ordre dans SQLite.
- Responsive : colonnes en défilement horizontal sur petit écran.
- Modale avec validation, gestion des états vides et messages d'erreur.

### Bonus inclus

- Inscription avec validation du mot de passe et prévention des doublons ; connexion et déconnexion par session Django.
- Thème sombre/clair mémorisé sur toutes les pages, y compris la connexion et l’inscription.
- Transitions, retours visuels, animations CDK et animation légère de la modale.
- Statistiques : total, terminées, retards, compteurs par statut et priorité.
- Création et renommage de colonnes, suppression de colonnes vides en gardant au moins trois colonnes et une colonne terminée.
- Les administrateurs voient le statut En ligne / Hors ligne dans la fenêtre Comptes utilisateurs ; il est actualisé toutes les 30 secondes et devient Hors ligne après deux minutes sans signal.
- Tests automatisés du back-end.
- Accessibilité de base : labels, focus visible, formulaire natif, boutons de réordonnancement clavier ; changement de statut accessible depuis le formulaire.

### Limites et améliorations

- Le tableau reste collaboratif et partagé entre les comptes connectés (pas de tableaux privés). L’inscription est libre dans cette version locale ; avant une ouverture à une vraie équipe, décider des règles d’invitation, de modération et des permissions.
- Configuration prévue pour le développement local : avant toute mise en ligne, configurer les hôtes et origines CSRF autorisés, HTTPS, cookies sécurisés, secrets, permissions métier, sauvegardes et hébergement.
- Pour éviter toute ambiguïté d'index lors d'un déplacement, le glisser-déposer et les flèches de réordonnancement sont désactivés quand un filtre est actif. On peut néanmoins modifier le statut via le formulaire.
- Les étiquettes sont des textes séparés par des virgules ; leur nuance est déterminée de façon stable à partir du texte. Les statuts et priorités restent identifiables par leurs libellés ; le rouge signale la priorité haute.
- La colonne terminée ne peut pas être supprimée, et les colonnes contenant des tâches doivent être vidées avant suppression.
- Les outils d'accessibilité de base ne constituent pas un audit WCAG. Le contraste des petits textes blancs sur fond terre cuite de la charte reste à vérifier.
- Pas de déploiement public ni de vidéo de démonstration fournis ; prépare la démonstration et le README final à partir de tes propres essais.

## 6. Tests

Back-end (depuis backend, sous Windows) :

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test
```

Les tests couvrent les colonnes initiales, les opérations de gestion des tâches, les déplacements, la validation, les sessions, la protection CSRF et l’inscription (compte standard, doublon, confirmation et robustesse du mot de passe).

Front-end (depuis frontend) :

```powershell
npm run build
```

Vérifications de cette version : 19 tests Django réussis, compilation Angular réussie. Parcours Chromium : inscription, contrôle de la confirmation et des doublons, connexion automatique, session persistante, création d’une tâche, déconnexion, reconnexion, thèmes sur les pages de connexion et d’inscription ainsi que sur le tableau, le formulaire, persistance du thème, et affichage mobile. Les textes sur fond terre cuite sont blancs et aucun logo graphique n’est affiché. Le parcours normal du tableau (création, rechargement, recherche, filtres combinés, glisser-déposer entre colonnes et dans une colonne, modification, suppression, gestion des colonnes, thème et affichage tablette/mobile) est également validé dans Chromium. La priorité haute est rouge dans les cartes et les statistiques, les boutons d’ajout des deux colonnes concernées sont absents. Aucune erreur dans la console pendant le parcours normal testé. Les refus HTTP lors d’une saisie réellement invalide ou d’un accès protégé sont attendus. La vérification de session à l’ouverture ne renvoie plus de 403. Les commandes d’installation PowerShell restent à exécuter sur ton poste.

Vérifications manuelles à répéter sur ton poste : créer une tâche, actualiser, modifier puis déplacer, filtrer, supprimer et faire un essai sur un écran mobile. Tester les cas invalides et ouvrir la console navigateur. Ne considérer comme validé que ce que tu as réellement vérifié.

## 7. GitHub et remise du projet

Le dépôt Git est obligatoire. Cette version est un import organisé du code v0.1.0 déjà publié dans [Flowboard_minimad](https://github.com/rojocrys-dev/Flowboard_minimad). Le nouveau dépôt public est [Flowboard](https://github.com/rojocrys-dev/Flowboard). Les commits d'import sont séparés par thèmes ; ils ne constituent pas un historique du développement initial au fil des jours. Conserver l'historique existant s'il y en a un et vérifier `git status` et `git log --oneline` dans le dossier du projet. Si aucun dépôt n'existe, utiliser `git init`. Ne pas inventer d'anciens commits ; documenter les changements réellement réalisés.

Le fichier `.gitignore` exclut les dépendances et la base SQLite. Avant d'envoyer le code, vérifier les fichiers indexés pour ne pas publier de base, de secrets, de mots de passe ou d'environnement virtuel. Cloner le dépôt pour récupérer le projet et poursuivre le développement avec les véritables commits. Le dépôt étant public, le responsable IT peut consulter et cloner le code sans invitation.

Le brief demande les liens du dépôt et d'une démo en ligne ou, à défaut, d'une vidéo de 2 à 3 minutes. La mise en ligne et la vidéo ne sont pas incluses dans le code source. La démonstration doit être faite avec des données fictives, en présentant la création, le déplacement, les filtres, la persistance et les thèmes. La date limite indiquée dans le brief est le 12 décembre 2026 à 12 h.

## 8. Documentation officielle

- Angular : https://angular.dev
- Angular CDK : https://angular.dev/guide/drag-drop
- Django : https://docs.djangoproject.com/en/6.1/
- Django REST Framework : https://www.django-rest-framework.org/tutorial/quickstart/
- Git : https://git-scm.com/book/fr
- GitHub : https://docs.github.com/fr/repositories
