import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models/user.model';

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    if (authService.mustChangePassword()) {
      router.navigate(['/auth/login'], { queryParams: { forcePasswordChange: 'true' } });
      return false;
    }
    return true;
  }

  router.navigate(['/auth/login']);
  return false;
};

export const ticketRedirectGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const ticketId = route.paramMap.get('id');

  if (!authService.isAuthenticated()) {
    router.navigate(['/auth/login']);
    return false;
  }

  if (authService.mustChangePassword()) {
    router.navigate(['/auth/login'], { queryParams: { forcePasswordChange: 'true' } });
    return false;
  }

  const role = authService.userRole();
  if (ticketId) {
    if (role === UserRole.ADMIN || role === UserRole.SYSTEM_ADMIN) {
      router.navigate(['/admin/tickets', ticketId]);
      return false;
    }
    if (role === UserRole.SUPPORT_AGENT) {
      router.navigate(['/agent/tickets', ticketId]);
      return false;
    }
    if (role === UserRole.CUSTOMER) {
      router.navigate(['/customer/tickets', ticketId]);
      return false;
    }
  }

  router.navigate(['/auth/login']);
  return false;
};

export const roleGuard = (allowedRoles: UserRole[]): CanActivateFn => {
  return (_route, state) => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.isAuthenticated()) {
      router.navigate(['/auth/login']);
      return false;
    }

    if (authService.mustChangePassword()) {
      router.navigate(['/auth/login'], { queryParams: { forcePasswordChange: 'true' } });
      return false;
    }

    const currentRole = authService.userRole();
    if (currentRole && allowedRoles.includes(currentRole)) {
      return true;
    }

    // Redirect to proper portal based on actual role (preserving ticket deep link if coming from /agent/tickets/:id)
    if (currentRole === UserRole.CUSTOMER) {
      router.navigate(['/customer/dashboard']);
    } else if (currentRole === UserRole.SUPPORT_AGENT) {
      router.navigate(['/agent/dashboard']);
    } else if (currentRole === UserRole.ADMIN || currentRole === UserRole.SYSTEM_ADMIN) {
      const agentTicketMatch = state?.url?.match(/^\/agent\/tickets\/(\d+)/);
      router.navigate(agentTicketMatch ? ['/admin/tickets', agentTicketMatch[1]] : ['/admin/dashboard']);
    } else {
      router.navigate(['/auth/login']);
    }

    return false;
  };
};
