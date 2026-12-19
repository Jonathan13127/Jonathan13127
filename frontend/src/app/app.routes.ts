import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    title: 'RedThread — Résolvez des affaires criminelles',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'connexion',
    title: 'Connexion — RedThread',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'inscription',
    title: 'Inscription — RedThread',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      {
        path: 'tableau-de-bord',
        title: 'Tableau de bord — RedThread',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'enquetes',
        title: 'Enquêtes disponibles — RedThread',
        loadComponent: () => import('./features/cases/case-list/case-list').then((m) => m.CaseList),
      },
      {
        path: 'enquetes/:id',
        title: 'Dossier — RedThread',
        loadComponent: () =>
          import('./features/cases/case-detail/case-detail').then((m) => m.CaseDetail),
      },
      { path: 'parties', redirectTo: 'tableau-de-bord' },
      {
        path: 'parties/:id',
        title: 'Partie — RedThread',
        loadComponent: () => import('./features/games/game-room/game-room').then((m) => m.GameRoom),
      },
      {
        path: 'rejoindre/:code',
        title: 'Rejoindre une partie — RedThread',
        loadComponent: () => import('./features/games/join/join').then((m) => m.Join),
      },
      {
        path: 'studio',
        title: 'Studio — RedThread',
        canActivate: [roleGuard('scenariste', 'editeur', 'admin')],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./features/studio/studio-list/studio-list').then((m) => m.StudioList),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./features/studio/case-editor/case-editor').then((m) => m.CaseEditor),
          },
        ],
      },
      {
        path: 'admin',
        title: 'Administration — RedThread',
        canActivate: [roleGuard('admin')],
        loadComponent: () => import('./features/admin/admin').then((m) => m.Admin),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
