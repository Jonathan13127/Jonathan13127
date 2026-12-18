# Waypoint Maps (PoC)

Carte web type « Google Maps » qui reprend la direction artistique de la carte de jour de GTA VI :
palette pastel (vert sauge, bleu-teal, lavande), relief ombré, routes blanches, labels en majuscules
contour sombre. Waypoint et itinéraire en rose.

> Projet de démonstration, sans lien avec Rockstar Games. Aucun asset du jeu n'est utilisé :
> seules les couleurs ont été relevées au pixel sur une capture de la carte (voir
> `apps/web/src/app/map/map-palette.ts`).

## Fonctionnalités

- Carte plein écran MapLibre avec un style 100 % custom (`apps/web/src/app/map/map-style.ts`).
- Recherche d'adresse avec autocomplétion (clavier : flèches, Entrée, Échap).
- **Clic** : pose le waypoint. **Clic droit** : définit le départ (sinon la géolocalisation du navigateur).
- Itinéraire en voiture tracé en rose, avec distance et durée.
- Favoris enregistrés côté API (SQLite) et affichés en « blips » sur la carte.

## Stack

| Partie | Techno |
| --- | --- |
| `apps/web` | Angular 22 (zoneless, signals, `httpResource`), Tailwind CSS 4, MapLibre GL 6 |
| `apps/api` | NestJS 12, validation Zod, SQLite via `node:sqlite` |
| Données | Tuiles vectorielles [OpenFreeMap](https://openfreemap.org) (OpenMapTiles), relief [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), recherche [Photon](https://photon.komoot.io), itinéraire [OSRM](https://project-osrm.org) |

Aucun de ces services ne demande de clé d'API. Photon et le serveur OSRM de démo sont publics et
limités en débit : pour plus qu'un PoC, il faut les auto-héberger (`PHOTON_URL`, `OSRM_URL`).

## Lancer en local

Prérequis : Node.js 22.13 ou plus (pour `node:sqlite`).

```bash
npm install          # installe concurrently
npm run install:all  # installe apps/api et apps/web
npm run dev          # API sur :3000, front sur http://localhost:4200
```

Le serveur de dev Angular redirige `/api` vers l'API (`apps/web/proxy.conf.json`).

## API

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/api/search?q=…&lat=…&lon=…` | Recherche d'adresse (Photon) |
| GET | `/api/route?from=lon,lat&to=lon,lat` | Itinéraire voiture (OSRM) |
| GET | `/api/favorites` | Liste des favoris |
| POST | `/api/favorites` | `{ name, label?, lon, lat }` |
| DELETE | `/api/favorites/:id` | Supprime un favori |

Variables d'environnement de l'API : `PORT` (3000), `DB_PATH` (`data/waypoint.db`),
`PHOTON_URL`, `OSRM_URL`, `WEB_ORIGIN` (CORS, `http://localhost:4200`).

## Tests

```bash
npm test   # tests unitaires + e2e de l'API (fournisseurs externes mockés)
```
