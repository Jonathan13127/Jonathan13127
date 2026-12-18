# Enquêtes — jeu d'enquêtes criminelles

Jeu web où l'on résout des enquêtes criminelles de difficulté variable (facile → expert),
en solo ou en coopération.

## Structure

```
backend/   API NestJS (TypeORM + SQLite, authentification JWT)
frontend/  Application Angular (composants standalone, signaux)
```

### Backend (`backend/src`)

| Module   | Rôle |
|----------|------|
| `auth`   | Inscription / connexion par e-mail + mot de passe (hash scrypt), JWT, garde globale |
| `users`  | Entité et accès aux utilisateurs |
| `cases`  | Enquêtes (scénarios) et leur difficulté ; jeu de démonstration inséré au démarrage |
| `games`  | Parties solo / coop, code d'invitation à 6 caractères |

Routes (préfixe `/api`) — toutes protégées par JWT sauf `register` et `login` :

- `POST /auth/register` · `POST /auth/login` · `GET /auth/me`
- `GET /cases?difficulty=` · `GET /cases/:id`
- `POST /games` · `GET /games` · `GET /games/:id` · `POST /games/join`

### Frontend (`frontend/src/app`)

- `core/` : services API, modèles, `AuthService`, intercepteur JWT, gardes de routes
- `layout/` : en-tête / navigation
- `features/` : pages accueil, connexion, inscription, enquêtes, parties

## Démarrer en local

Prérequis : Node.js 22+.

```bash
# API (http://localhost:3000)
cd backend
cp .env.example .env   # puis renseigner JWT_SECRET
npm install
npm run start:dev

# Front (http://localhost:4200, /api est relayé vers le backend)
cd frontend
npm install
npm start
```

## Tests

```bash
cd backend && npm test && npm run test:e2e
cd frontend && npm test -- --watch=false
```
