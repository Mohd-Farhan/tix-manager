import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { TicketListComponent } from './ticket-list.component';
import { TicketService } from '../../../services/ticket.service';
import { AuthService } from '../../../services/auth.service';
import { Ticket, TicketPriority, TicketStatus } from '../../../models/ticket.model';
import { UserRole } from '../../../models/user.model';

describe('Customer TicketListComponent', () => {
  let component: TicketListComponent;
  let fixture: ComponentFixture<TicketListComponent>;

  const mockTickets: Ticket[] = [
    {
      id: 201,
      title: 'Urgent billing failure',
      description: 'Payment gateway 500 error',
      status: TicketStatus.OPEN,
      priority: TicketPriority.HIGH,
      customerId: 10,
      deleted: false,
      createdAt: '2026-12-07T09:00:00Z',
      updatedAt: '2026-12-07T09:00:00Z',
    },
    {
      id: 202,
      title: 'Minor tooltip typo',
      description: 'Fix typo on FAQ tooltip',
      status: TicketStatus.IN_PROGRESS,
      priority: TicketPriority.LOW,
      customerId: 10,
      deleted: false,
      createdAt: '2026-12-07T08:00:00Z',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TicketListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: TicketService,
          useValue: {
            getTicketsForUser: vi.fn().mockReturnValue(of(mockTickets)),
            ticketCreated$: new Subject<void>(),
            ticketUpdated$: new Subject<void>(),
            triggerCreateTicketModal: vi.fn(),
          },
        },
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: () => ({
              id: 10,
              username: 'farhan_customer',
              email: 'farhan@example.com',
              role: UserRole.CUSTOMER,
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TicketListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render priority filter select and filter tickets by priority', () => {
    const prioritySelect = fixture.nativeElement.querySelector('#ticket-list-priority-filter') as HTMLSelectElement;
    expect(prioritySelect).toBeTruthy();
    expect(Array.from(prioritySelect.options).map((o) => o.value)).toEqual(['ALL', 'HIGH', 'MEDIUM', 'LOW']);

    expect(component.filteredTickets.map((t) => t.id)).toEqual([201, 202]);

    component.setPriorityFilter(TicketPriority.HIGH);
    fixture.detectChanges();
    expect(component.filteredTickets.map((t) => t.id)).toEqual([201]);

    component.setPriorityFilter(TicketPriority.LOW);
    fixture.detectChanges();
    expect(component.filteredTickets.map((t) => t.id)).toEqual([202]);

    component.setPriorityFilter('ALL');
    fixture.detectChanges();
    expect(component.filteredTickets.map((t) => t.id)).toEqual([201, 202]);
  });
});
