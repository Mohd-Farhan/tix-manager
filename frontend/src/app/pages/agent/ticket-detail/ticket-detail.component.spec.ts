import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, provideRouter, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { TicketDetailComponent } from './ticket-detail.component';
import { TicketService } from '../../../services/ticket.service';
import { AuthService } from '../../../services/auth.service';
import { AttachmentService } from '../../../services/attachment.service';
import { ToastService } from '../../../services/toast.service';
import { Ticket, TicketPriority, TicketStatus } from '../../../models/ticket.model';
import { UserRole } from '../../../models/user.model';

describe('Agent TicketDetailComponent', () => {
  let component: TicketDetailComponent;
  let fixture: ComponentFixture<TicketDetailComponent>;
  let ticketServiceSpy: {
    getTicketById: ReturnType<typeof vi.fn>;
    getMessageThread: ReturnType<typeof vi.fn>;
    getTicketSummary: ReturnType<typeof vi.fn>;
    updateTicketStatus: ReturnType<typeof vi.fn>;
    addMessage: ReturnType<typeof vi.fn>;
    assignTicket: ReturnType<typeof vi.fn>;
  };
  let toastServiceSpy: { show: ReturnType<typeof vi.fn> };

  const baseTicket: Ticket = {
    id: 5,
    title: 'Status rollback check',
    description: 'Ensure dropdown reverts if update fails',
    status: TicketStatus.OPEN,
    priority: TicketPriority.MEDIUM,
    customerId: 10,
    customerUsername: 'farhan_dev',
    deleted: false,
    createdAt: '2026-12-07T10:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
  };

  beforeEach(async () => {
    ticketServiceSpy = {
      getTicketById: vi.fn().mockReturnValue(of({ ...baseTicket })),
      getMessageThread: vi.fn().mockReturnValue(of([])),
      getTicketSummary: vi.fn().mockReturnValue(of({ bulletPoints: [] })),
      updateTicketStatus: vi.fn(),
      addMessage: vi.fn(),
      assignTicket: vi.fn(),
    };
    toastServiceSpy = { show: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [TicketDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } },
        },
        { provide: TicketService, useValue: ticketServiceSpy },
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: () => ({
              id: 4,
              username: 'rahul_agent',
              email: 'rahul@tixmanager.com',
              role: UserRole.SUPPORT_AGENT,
            }),
          },
        },
        {
          provide: AttachmentService,
          useValue: { getTicketAttachments: vi.fn().mockReturnValue(of([])) },
        },
        { provide: ToastService, useValue: toastServiceSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TicketDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should revert currentStatus and select DOM value when updateTicketStatus fails', () => {
    ticketServiceSpy.updateTicketStatus.mockReturnValue(
      throwError(() => ({ error: { message: 'Status update failed' } }))
    );

    const selectEl = fixture.nativeElement.querySelector('select.status-select') as HTMLSelectElement;
    expect(selectEl.value).toBe(TicketStatus.OPEN);

    component.currentStatus = TicketStatus.IN_PROGRESS;
    component.updateStatus(TicketStatus.IN_PROGRESS);

    expect(component.currentStatus).toBe(TicketStatus.OPEN);
    expect(selectEl.value).toBe(TicketStatus.OPEN);
    expect(toastServiceSpy.show).toHaveBeenCalledWith('Status update failed', 'error');
  });

  it('should render Status History timeline when ticket.history is populated', () => {
    ticketServiceSpy.getTicketById.mockReturnValue(
      of({
        ...baseTicket,
        status: TicketStatus.IN_PROGRESS,
        history: [
          {
            id: 1,
            ticketId: 5,
            previousStatus: TicketStatus.OPEN,
            newStatus: TicketStatus.IN_PROGRESS,
            changedById: 4,
            changedByUsername: 'rahul_agent',
            changedAt: '2026-12-07T11:00:00Z',
          },
        ],
      })
    );

    component.ngOnInit();
    fixture.detectChanges();

    const timelineItems = fixture.nativeElement.querySelectorAll('.timeline-item');
    expect(timelineItems.length).toBe(1);
    expect(timelineItems[0].textContent).toContain('Open');
    expect(timelineItems[0].textContent).toContain('In Progress');
    expect(timelineItems[0].textContent).toContain('rahul_agent');
  });

  it('should send internal note when toggled without auto-assigning unassigned ticket', () => {
    ticketServiceSpy.addMessage.mockReturnValue(
      of({
        id: 77,
        ticketId: 5,
        senderId: 4,
        senderUsername: 'rahul_agent',
        content: 'Private agent triage note',
        createdAt: '2026-12-07T12:00:00Z',
        internalNote: true,
      })
    );

    const toggleBtn = fixture.nativeElement.querySelector('#agent-internal-note-toggle') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();
    expect(component.isInternalNote).toBe(true);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');

    component.newMessage = 'Private agent triage note';
    component.sendMessage();
    fixture.detectChanges();

    expect(ticketServiceSpy.assignTicket).not.toHaveBeenCalled();
    expect(ticketServiceSpy.addMessage).toHaveBeenCalledWith(5, 'Private agent triage note', true);
    expect(component.isInternalNote).toBe(false);

    const internalBadge = fixture.nativeElement.querySelector('.message-internal .internal-note-badge');
    expect(internalBadge?.textContent?.trim()).toBe('Internal Note');
  });
});
