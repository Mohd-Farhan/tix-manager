import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TicketOversightComponent } from './ticket-oversight.component';
import { TicketService } from '../../../services/ticket.service';
import { UserService } from '../../../services/user.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AuthService } from '../../../services/auth.service';
import { roleGuard } from '../../../guards/auth.guard';
import { Ticket, TicketPriority, TicketStatus } from '../../../models/ticket.model';
import { UserRole } from '../../../models/user.model';

@Component({ selector: 'app-test-detail-stub', standalone: true, template: '<p>Detail Stub</p>' })
class DummyDetailComponent {}

@Component({ selector: 'app-test-dashboard-stub', standalone: true, template: '<p>Dashboard Stub</p>' })
class DummyDashboardComponent {}

describe('TicketOversightComponent (Admin & SysAdmin ticket navigation)', () => {
  let fixture: ComponentFixture<TicketOversightComponent>;
  let router: Router;
  let location: Location;
  let currentRole: UserRole;

  const mockTickets: Ticket[] = [
    {
      id: 7,
      title: 'Cannot access SSO portal',
      description: 'Auth loop on login',
      status: TicketStatus.OPEN,
      priority: TicketPriority.HIGH,
      customerId: 5,
      customerUsername: 'farhan_dev',
      createdAt: '2026-12-06T10:00:00Z',
      deleted: false,
    },
  ];

  beforeEach(async () => {
    currentRole = UserRole.SYSTEM_ADMIN;

    await TestBed.configureTestingModule({
      imports: [TicketOversightComponent],
      providers: [
        provideRouter([
          { path: 'admin/dashboard', component: DummyDashboardComponent },
          {
            path: 'admin',
            canActivate: [roleGuard([UserRole.ADMIN, UserRole.SYSTEM_ADMIN])],
            children: [
              { path: 'tickets', component: TicketOversightComponent },
              { path: 'tickets/:id', component: DummyDetailComponent },
            ],
          },
        ]),
        {
          provide: TicketService,
          useValue: {
            getAllTickets: vi.fn().mockReturnValue(of(mockTickets)),
            ticketCreated$: of(),
            ticketUpdated$: of(),
          },
        },
        {
          provide: UserService,
          useValue: { getAgents: vi.fn().mockReturnValue(of([])) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            mustChangePassword: () => false,
            userRole: () => currentRole,
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    location = TestBed.inject(Location);
    fixture = TestBed.createComponent(TicketOversightComponent);
    await router.navigateByUrl('/admin/tickets');
    fixture.detectChanges();
  });

  it('should navigate to /admin/tickets/:id when SYSTEM_ADMIN clicks a ticket row', async () => {
    currentRole = UserRole.SYSTEM_ADMIN;
    const titleCell = fixture.nativeElement.querySelector('tr.ticket-row td.col-title') as HTMLElement;
    expect(titleCell).toBeTruthy();

    titleCell.click();
    await fixture.whenStable();

    expect(location.path()).toBe('/admin/tickets/7');
  });

  it('should navigate to /admin/tickets/:id when ADMIN clicks the view eye icon', async () => {
    currentRole = UserRole.ADMIN;
    const viewBtn = fixture.nativeElement.querySelector('a.view-btn') as HTMLAnchorElement;
    expect(viewBtn).toBeTruthy();

    viewBtn.click();
    await fixture.whenStable();

    expect(location.path()).toBe('/admin/tickets/7');
  });
});
