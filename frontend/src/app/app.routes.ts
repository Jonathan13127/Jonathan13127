import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    title: 'Enquêtes — Résolvez des affaires criminelles',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'connexion',
    title: 'Connexion — Enquêtes',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'inscription',
    title: 'Inscription — Enquêtes',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'enquetes',
    title: 'Enquêtes disponibles',
    canActivate: [authGuard],
    loadComponent: () => import('./features/cases/case-list/case-list').then((m) => m.CaseList),
  },
  {
    path: 'enquetes/:id',
    title: 'Dossier — Enquêtes',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/cases/case-detail/case-detail').then((m) => m.CaseDetail),
  },
  {
    path: 'parties',
    title: 'Mes parties — Enquêtes',
    canActivate: [authGuard],
    loadComponent: () => import('./features/games/game-list/game-list').then((m) => m.GameList),
  },
  {
    path: 'parties/:id',
    title: 'Partie — Enquêtes',
    canActivate: [authGuard],
    loadComponent: () => import('./features/games/game-room/game-room').then((m) => m.GameRoom),
  },
  { path: '**', redirectTo: '' },
];
