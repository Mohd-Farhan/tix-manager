import { Routes } from '@angular/router';
import { roleGuard, ticketRedirectGuard } from './guards/auth.guard';
import { UserRole } from './models/user.model';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/landing/landing.component').then((m) => m.LandingComponent),
  },
  {
    path: 'auth/login',
    loadComponent: () =>
      import('./pages/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'auth/register',
    redirectTo: 'auth/login',
    pathMatch: 'full',
  },
  {
    path: 'customer',
    canActivate: [roleGuard([UserRole.CUSTOMER])],
    loadComponent: () => import('./layouts/customer-layout/customer-layout.component').then((m) => m.CustomerLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./pages/customer/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'tickets', loadComponent: () => import('./pages/customer/ticket-list/ticket-list.component').then((m) => m.TicketListComponent) },
      { path: 'tickets/:id', loadComponent: () => import('./pages/customer/ticket-detail/ticket-detail.component').then((m) => m.TicketDetailComponent) },
    ]
  },
  {
    path: 'agent',
    canActivate: [roleGuard([UserRole.SUPPORT_AGENT])],
    loadComponent: () => import('./layouts/agent-layout/agent-layout.component').then((m) => m.AgentLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./pages/agent/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'tickets', loadComponent: () => import('./pages/agent/ticket-queue/ticket-queue.component').then((m) => m.TicketQueueComponent) },
      { path: 'tickets/:id', loadComponent: () => import('./pages/agent/ticket-detail/ticket-detail.component').then((m) => m.TicketDetailComponent) },
    ]
  },
  {
    path: 'admin',
    canActivate: [roleGuard([UserRole.ADMIN, UserRole.SYSTEM_ADMIN])],
    loadComponent: () => import('./layouts/admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./pages/admin/dashboard/dashboard.component').then((m) => m.AdminDashboardComponent) },
      { path: 'users', loadComponent: () => import('./pages/admin/user-management/user-management.component').then((m) => m.UserManagementComponent) },
      { path: 'bulk-upload-history', loadComponent: () => import('./pages/admin/bulk-upload-history/bulk-upload-history.component').then((m) => m.BulkUploadHistoryComponent) },
      { path: 'tickets', loadComponent: () => import('./pages/admin/ticket-oversight/ticket-oversight.component').then((m) => m.TicketOversightComponent) },
      { path: 'tickets/:id', loadComponent: () => import('./pages/agent/ticket-detail/ticket-detail.component').then((m) => m.TicketDetailComponent) },
      { path: 'settings', loadComponent: () => import('./pages/admin/system-settings/system-settings.component').then((m) => m.SystemSettingsComponent) },
    ]
  },
  {
    path: 'tickets/:id',
    canActivate: [ticketRedirectGuard],
    loadComponent: () =>
      import('./pages/landing/landing.component').then((m) => m.LandingComponent),
  },
  {
    path: '**',
    redirectTo: '',
  }
];

