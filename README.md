# RedThread — jeu d'enquêtes criminelles

Jeu web où l'on résout des enquêtes criminelles de difficulté variable (facile → expert),
en solo ou en coopération (4 joueurs maximum). Au lancement de la partie, les joueurs
reçoivent tout le dossier (texte, images, vidéos, documents) et répondent à **une seule
question** posée par le scénariste.

## Déroulement d'une partie

- Le dossier complet est visible dès le départ : texte de présentation et toutes les pièces.
- Une seule question. Une réponse est acceptée si elle correspond à l'une des réponses
  saisies par le scénariste, sans tenir compte de la casse, des accents, de la ponctuation
  ni des espaces.
- En coop, n'importe quel joueur peut répondre. La première bonne réponse résout l'enquête
  pour toute l'équipe ; une réponse arrivée trop tard reçoit `409`.
- La partie compte les mauvaises réponses (`wrongAttempts`). L'indice optionnel est compté
  une seule fois (`hintUsed`) et partagé avec toute l'équipe.
- Une fois l'affaire résolue, la partie indique qui l'a résolue (`solvedBy`) et montre la
  réponse de référence (la première réponse acceptée).

## Points

Chaque joueur a un score **solo** et un score **coop**, crédités quand une enquête est
résolue (rien en cas d'abandon). Barème dans `shared/src/scoring.ts` (`computeScore`) :

1. **Base selon la difficulté** : facile 100, moyen 200, difficile 300, expert 400.
2. **Facteur temps** selon le ratio temps passé / durée estimée de l'enquête :
   100 % jusqu'au tiers de la durée estimée, puis linéaire jusqu'à 50 % à la durée
   estimée, puis jusqu'à 10 % à trois fois la durée estimée ; jamais moins de 10 %.
3. **Coop** : chaque joueur reçoit 50 % des points solo ; celui qui envoie la bonne
   réponse gagne 50 % de plus.

| Exemple | Solo | Coop (coéquipier) | Coop (auteur de la réponse) |
| --- | --- | --- | --- |
| Facile, 30 min estimées, résolue en 10 min | 100 | 50 | 75 |
| Facile, 30 min estimées, résolue en 30 min | 50 | 25 | 38 |
| Difficile, 4 h estimées, résolue en 1 h | 300 | 150 | 225 |

Le temps court du lancement de la partie à la bonne réponse. Les points sont calculés
dans la même transaction que la résolution : figés sur la partie (`game_sessions.points`)
et tracés dans l'audit, une entrée `compte.points` par joueur, avec le détail du calcul.
Les scores et l'historique solo/coop du joueur sont recalculés depuis ce journal
(`GET /me/scores`, et `scores` dans `GET /me/dashboard`).

## Structure

```
shared/           Paquet @enquetes/shared : énumérations, règles et interfaces de l'API
backend/          API NestJS (TypeORM + SQLite, JWT, stockage objet S3)
frontend/         Application Angular (composants standalone, signaux)
docker-compose.yml  Stockage S3 local (SeaweedFS)
infra/            Configuration du stockage local
```

## Code partagé (`shared/`)

Le paquet `@enquetes/shared` est la seule source des types communs au backend et au
frontend ; les deux l'importent (`import { CaseStatus } from '@enquetes/shared'`) :

| Fichier | Contenu |
|---------|---------|
| `roles.ts` | `Role`, `ROLE_LABELS`, `canAccessPremium`, `canEditContent`, `isStaff` |
| `cases.ts` | `Difficulty`, `CaseStatus`, `CASE_STATUS_LABELS`, `CASE_TRANSITIONS`, `allowedTransitions`, `MAX_PLAYERS` |
| `games.ts` | `GameMode`, `GameStatus`, `GAME_STATUS_LABELS` |
| `assets.ts` | `AssetKind`, `AssetStatus`, `ALLOWED_MIME_TYPES` (formats et tailles max) |
| `audit.ts` | `AuditEvent`, `AuditTargetType`, `AUDIT_EVENT_LABELS`, `CaseChange` |
| `api.ts` | Corps des requêtes (`…Input`) et des réponses (`GameView`, `StudioCaseDetail`, `Page<AuditEntryView>`…) |

- Les énumérations sont des objets `as const` doublés d'un type union : `CaseStatus.Active`
  côté code, et la chaîne `'Active'` reste acceptée (gabarits Angular, JSON).
- Le backend s'y tient : ses DTO `implements` les `…Input`, ses réponses sont typées avec
  les interfaces de `api.ts`. Les dates circulent en chaînes ISO 8601.
- Le paquet est compilé (`shared/dist`) et lié par `"@enquetes/shared": "file:../shared"`.
  Après une modification : `npm run build` dans `shared/` (ou `npm run watch`), puis
  relancer `ng serve`, qui met le paquet en cache.

## Rôles

| Rôle | Droits |
|------|--------|
| `user` | Lance des parties (solo ou coop) et invite par code ou lien |
| `premium` | Comme `user`, plus les enquêtes premium |
| `scenariste` | Crée des enquêtes ; modifie leur contenu et les soumet à relecture, **uniquement pour les dossiers dont il est auteur** |
| `relecteur` | Lit les dossiers soumis, les approuve (ils passent inactifs) ou les renvoie en écriture avec un motif |
| `editeur` | Droits du scénariste (sur ses dossiers) et du relecteur (sur tous) réunis ; relit aussi ses propres dossiers ; ne publie pas |
| `admin` | Attribue les rôles, supprime des comptes, active ou désactive les enquêtes ; tous les droits du back-office |

### Admin par défaut

Au premier démarrage (installation locale ou premier déploiement), tant qu'aucun admin
n'existe, l'API crée un compte admin :

| Variable | Défaut | Rôle |
|----------|--------|------|
| `DEFAULT_ADMIN_EMAIL` | `admin@enquetes.local` | E-mail du compte ; vide pour désactiver |
| `DEFAULT_ADMIN_PASSWORD` | généré | 12 caractères minimum ; absent, un mot de passe aléatoire est affiché **une seule fois** dans les logs |
| `DEFAULT_ADMIN_NAME` | `Administrateur` | Pseudo |

Si l'e-mail correspond à un compte existant, ce compte est promu admin et garde son mot
de passe. Une fois un admin présent, plus rien n'est créé. La création est journalisée
(`compte.creation`, auteur « Système »).

`ADMIN_EMAILS` promeut aussi des comptes admin, à l'inscription ou au démarrage ; s'il
fournit un admin, le compte par défaut n'est pas créé.

En coop, seul l'hôte doit avoir accès à une enquête premium ; ses invités la jouent avec lui.

## Paramètres (global puis par enquête)

Un admin règle l'application à deux échelles :

- **Global** (`app_settings`, `GET /settings`, `PATCH /admin/settings`) : `coopEnabled`,
  interrupteur général du mode coop.
- **Par enquête** (`PATCH /admin/cases/:id/settings`) : `coopEnabled` de l'enquête,
  modifiable quel que soit son statut.

La coop d'une enquête est proposée si **coop globale** et **coop de l'enquête** sont
activées (et qu'elle se joue à 2 ou plus) : `isCoopAvailable()` dans
`shared/src/settings.ts`. Coop globale éteinte : aucune enquête n'est jouable en coop,
quel que soit son réglage. Sinon, création, arrivée d'un joueur et lancement d'une partie
coop sont refusés (403) ; les parties déjà lancées continuent. Le catalogue expose
`coopEnabled` (réglage de l'enquête) et `coopAvailable` (résultat). Chaque changement est
journalisé. Nouveau paramètre global : l'ajouter à `AppSettings` et `DEFAULT_SETTINGS`.

## Temps réel (coop)

Socket.IO, namespace `/games` (`backend/src/games/games.gateway.ts`) :

1. Connexion avec le JWT : `io('/games', { auth: { token } })` ; sans jeton valide, la
   connexion est refusée (`connect_error`).
2. `game:subscribe` `{ gameId }` : accepté seulement pour un joueur de la partie.
3. Le serveur envoie `game:update` à chaque action d'un joueur (`PlayerJoined`, `Started`,
   `WrongAnswer` avec la réponse proposée, `HintUsed` avec l'indice, `Solved` avec la bonne réponse,
   `Abandoned`, `Closed` quand le back-office ferme la partie) et `game:presence` (joueurs
   connectés).

Les actions passent toujours par l'API HTTP ; le socket prévient. Les services publient
sur `GameEventsBus` sans connaître Socket.IO. Une seule instance d'API : à plusieurs,
ajouter l'adaptateur Redis de Socket.IO.

## Cycle de vie d'un dossier

Statuts : `EnEcriture` → `EnRelecture` → `Inactive` ⇄ `Active`. Les transitions et les
rôles autorisés sont dans `shared/src/cases.ts` (`CASE_TRANSITIONS`) :

| De | Vers | Qui |
|----|------|-----|
| En cours d'écriture | En attente de relecture | scénariste, éditeur, admin |
| En attente de relecture | En cours d'écriture (retrait ou refus) | scénariste, relecteur, éditeur, admin |
| En attente de relecture | Inactive (approbation) | relecteur, éditeur, admin |
| Inactive | Active (publication) | admin |
| Active | Inactive (retrait du catalogue) | admin |
| Inactive | En cours d'écriture | scénariste, éditeur, admin |

- Le contenu (infos, question, médias) n'est modifiable qu'**en cours d'écriture**, et seulement
  par les **auteurs** du dossier (et les admins).
- **Auteurs** : un dossier en a un ou plusieurs (table `case_authors`). Le créateur l'est
  d'office ; un auteur ajoute un co-auteur par l'e-mail de son compte (scénariste, éditeur ou
  admin) ou en retire un, le dernier restant. Chaque ajout ou retrait est journalisé
  (`dossier.mise_a_jour`, action `auteurs`).
- Hors de ses dossiers, un scénariste ne voit rien (ni le dossier, ni son historique) ; un
  éditeur n'y agit qu'en relecteur. Un dossier sans auteur (ex. enquêtes de démonstration)
  n'est modifiable que par un admin, qui peut lui en ajouter.
- Un dossier approuvé n'est pas publié : il passe **inactif**, et seul l'admin le met en
  ligne. Aucun chemin ne mène à « Active » sans relecture.
- Soumettre ou publier exige une question, au moins une réponse acceptée et aucun média en
  cours d'envoi.
- Les joueurs ne voient que les dossiers actifs. Un dossier inactif garde ses parties en
  cours ; le rouvrir en écriture les clôt (abandonnées).
- Suppression possible seulement en écriture ou inactif.

## Historique (audit)

Le module `audit` (`backend/src/audit`) tient un journal **en ajout seul** (table
`audit_log`) :

| Événement | Valeur |
|-----------|--------|
| Création de dossier | `dossier.creation` |
| Mise à jour de dossier (infos et question, média ; détail dans `details.action`) | `dossier.mise_a_jour` |
| Changement de statut (`from`, `to`, `comment`) | `dossier.changement_statut` |
| Suppression de dossier | `dossier.suppression` |
| Création de compte | `compte.creation` |
| Changement de rôle (`from`, `to`) | `compte.changement_role` |
| Points gagnés (cible : le joueur ; détail du calcul) | `compte.points` |
| Suppression de compte | `compte.suppression` |
| Changement de paramètre global (`from`, `to` ; `targetId` = clé) | `parametre.modification` |

Chaque ligne porte la date et l'heure, l'événement, l'UUID du dossier (ou du compte),
l'auteur (id, nom, e-mail, rôle, copiés au moment T) et le détail des changements
(ancienne et nouvelle valeur). Pas de clé étrangère : l'historique survit aux
suppressions. En SQLite, des triggers refusent toute modification ou suppression.

Brancher l'audit sur un service : le module est global, il suffit d'injecter
`AuditService` et d'appeler `record()` dans la transaction de la modification.
Si le journal échoue, la modification est annulée.

```ts
await this.dataSource.transaction(async (em) => {
  await em.save(caseFile);
  await this.audit.record(
    { event: AuditEvent.CaseUpdated, targetId: caseFile.id, details: { … } },
    em,
  );
});
```

L'auteur est l'utilisateur de la requête en cours (posé par `AuditContextInterceptor`).
Hors requête HTTP (tâche de démarrage, script), passer `actor` ou utiliser `runAs()` ;
sans auteur, `record()` refuse d'écrire.

## Stockage des médias (PNG, MP4, texte)

Les fichiers sont dans un **stockage objet compatible S3** ; la base ne garde que leurs
métadonnées. Une enquête = un « dossier » : préfixe `cases/<id-enquête>/` dans le bucket.

- **Envoi** : l'API signe une URL `PUT` à durée limitée, le navigateur envoie directement au
  stockage, puis l'API vérifie le fichier (type, taille) avant de le rendre disponible.
- **Lecture** : URL `GET` signées (1 h), délivrées aux joueurs d'une partie lancée.
  Le bucket reste privé.
- **Formats** : PNG/JPEG/WebP (20 Mo), MP4/WebM (1 Go), TXT/Markdown (2 Mo).

Le code ne dépend que de l'API S3 (`@aws-sdk/client-s3`) : on change de fournisseur par
la configuration. En local : SeaweedFS via `docker compose`. En production : un service
managé, par exemple Cloudflare R2 (pas de frais de sortie, intéressant pour la vidéo),
Scaleway ou OVH (hébergement en France), ou AWS S3.
MinIO n'est plus recommandé : le projet communautaire est archivé depuis février 2026 et
ne publie plus d'images.

## Backend (`backend/src`)

| Module | Rôle |
|--------|------|
| `auth` | Inscription / connexion e-mail + mot de passe (scrypt), JWT, garde globale + `@Roles()` |
| `users` | Utilisateurs et rôles |
| `storage` | Client S3 : URL présignées, création du bucket et de sa règle CORS |
| `cases` | Catalogue des enquêtes, question, médias ; enquêtes de démonstration |
| `games` | Parties solo/coop, réponse à la question, indice, tableau de bord, temps réel |
| `studio` | Back-office des dossiers : édition, cycle de statut |
| `audit` | Journal des actions sur les dossiers, les comptes et les paramètres |
| `settings` | Paramètres globaux de l'application (ex. coop) |
| `admin` | Rôles, suppression des comptes, réglages des enquêtes |

Routes (préfixe `/api`, JWT requis sauf inscription et connexion) :

- **Auth** : `POST /auth/register` · `POST /auth/login` · `GET /auth/me`
- **Catalogue** : `GET /cases?difficulty=` · `GET /cases/:id`
- **Parties** : `POST /games` · `GET /games` · `GET /games/:id` · `POST /games/join` ·
  `POST /games/:id/start` · `POST /games/:id/abandon` · `GET /games/:id/dossier` ·
  `GET /games/:id/hint` · `POST /games/:id/answer` (`{ answer }`) · `GET /me/dashboard` ·
  `GET /me/scores`
- **Studio** : `GET|POST /studio/cases` · `GET|PATCH|DELETE /studio/cases/:id`
  (infos, `briefing`, `question`, `acceptedAnswers`, `hint`) ·
  `POST /studio/cases/:id/status` (`{ status, comment? }`) ·
  `POST /studio/cases/:id/authors` (`{ email }`) · `DELETE /studio/cases/:id/authors/:userId` ·
  `POST /studio/cases/:id/assets` ·
  `POST /studio/assets/:id/confirm` · `PATCH|DELETE /studio/assets/:id`
- **Admin** : `GET /admin/users?search=` · `PATCH /admin/users/:id/role` · `DELETE /admin/users/:id` ·
  `PATCH /admin/cases/:id/settings` (`{ coopEnabled }`) · `PATCH /admin/settings` (`{ coopEnabled }`)
- **Paramètres** : `GET /settings` (tout utilisateur connecté)
- **Historique** : `GET /audit?targetId=&targetType=&event=&actorId=&from=&to=&limit=&offset=`
  (admin, scénariste, relecteur, éditeur ; événements de compte et de paramètre réservés aux admins ;
  un scénariste ne voit que ses dossiers)
- **Temps réel** : Socket.IO `/games` (voir plus haut)

## Frontend (`frontend/src/app`)

- `core/` : services API, `AuthService`, intercepteur JWT, gardes (connexion, rôles),
  `GameSocketService` (temps réel)
- `shared/` : visionneuse de médias (image, vidéo, texte)
- `features/` : accueil, connexion, inscription, tableau de bord, enquêtes, salle de partie,
  invitation (`/rejoindre/:code`), studio, administration

En coop, la salle de partie suit la partie en direct : joueurs connectés, fil d'activité
de l'équipe, indices partagés. En développement, `proxy.conf.json` relaie `/api` et
`/socket.io` (WebSocket) vers le backend.

## Démarrer en local

Prérequis : Node.js 22+, Docker.

```bash
# Stockage S3 (http://localhost:8333)
docker compose up -d

# Code partagé : à installer en premier (compile shared/dist)
cd shared
npm install

# API (http://localhost:3000)
cd ../backend
cp .env.example .env   # renseigner JWT_SECRET ; l'admin par défaut s'affiche dans les logs au 1er démarrage
npm install
npm run start:dev

# Front (http://localhost:4200, /api est relayé vers le backend)
cd ../frontend
npm install
npm start
```

Base de données existante d'une version précédente : supprimer `backend/data/` pour repartir
d'un schéma propre.

## Tests

```bash
cd backend && npm test && npm run test:e2e
cd frontend && npm test -- --watch=false
```
