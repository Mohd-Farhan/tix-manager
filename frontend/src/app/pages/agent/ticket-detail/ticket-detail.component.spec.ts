import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TicketDetailComponent } from './ticket-detail.component';
import { TicketService } from '../../../services/ticket.service';
import { AuthService } from '../../../services/auth.service';
import { AttachmentService } from '../../../services/attachment.service';
import { ToastService } from '../../../services/toast.service';
import { Ticket, TicketPriority, TicketStatus } from '../../../models/ticket.model';
import { UserRole } from '../../../models/user.model';

describe('TicketDetailComponent (Inline AI Reply & Undo)', () => {
  let component: TicketDetailComponent;
  let fixture: ComponentFixture<TicketDetailComponent>;
  let ticketServiceSpy: {
    getTicketById: ReturnType<typeof vi.fn>;
    getMessageThread: ReturnType<typeof vi.fn>;
    getTicketSummary: ReturnType<typeof vi.fn>;
    suggestTicketReply: ReturnType<typeof vi.fn>;
  };
  let toastServiceSpy: { show: ReturnType<typeof vi.fn> };

  const mockTicket: Ticket = {
    id: 42,
    title: 'Refund inquiry',
    description: 'Customer requested a refund',
    status: TicketStatus.OPEN,
    priority: TicketPriority.HIGH,
    customerId: 10,
    customerUsername: 'alex_c',
    assignedAgentId: 2,
    assignedAgentName: 'agent_priya',
    createdAt: '2026-12-01T10:00:00Z',
    deleted: false,
  };

  beforeEach(async () => {
    ticketServiceSpy = {
      getTicketById: vi.fn().mockReturnValue(of(mockTicket)),
      getMessageThread: vi.fn().mockReturnValue(of([])),
      getTicketSummary: vi.fn().mockReturnValue(of({ bulletPoints: [] })),
      suggestTicketReply: vi.fn(),
    };
    toastServiceSpy = { show: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [TicketDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '42' }) } },
        },
        { provide: TicketService, useValue: ticketServiceSpy },
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: () => ({ id: 2, username: 'agent_priya', email: 'a@tix.com', role: UserRole.SUPPORT_AGENT }),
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

  it('should render inline AI Reply button without old suggested-reply box', () => {
    expect(fixture.nativeElement.querySelector('app-ai-suggested-reply')).toBeNull();
    const aiBtn = fixture.nativeElement.querySelector('.btn-ai-reply') as HTMLButtonElement;
    expect(aiBtn).toBeTruthy();
    expect(aiBtn.textContent).toContain('AI Reply');
  });

  it('should switch to Enhance with AI when notes exist, fill reply, and support Undo', () => {
    component.newMessage = 'refund approved, 3-5 days';
    fixture.detectChanges();

    const aiBtn = fixture.nativeElement.querySelector('.btn-ai-reply') as HTMLButtonElement;
    expect(aiBtn.textContent).toContain('Enhance with AI');

    ticketServiceSpy.suggestTicketReply.mockReturnValue(
      of({ suggestedReply: 'Hi Alex, your refund is approved and will arrive in 3-5 business days.' })
    );

    aiBtn.click();
    fixture.detectChanges();

    expect(ticketServiceSpy.suggestTicketReply).toHaveBeenCalledWith(42, 'refund approved, 3-5 days');
    expect(component.newMessage).toBe('Hi Alex, your refund is approved and will arrive in 3-5 business days.');
    expect(component.previousDraft).toBe('refund approved, 3-5 days');

    const undoBtn = fixture.nativeElement.querySelector('.btn-undo-ai') as HTMLButtonElement;
    expect(undoBtn).toBeTruthy();
    undoBtn.click();
    fixture.detectChanges();

    expect(component.newMessage).toBe('refund approved, 3-5 days');
    expect(component.previousDraft).toBeNull();
  });

  it('should preserve typed notes and show error toast if suggestTicketReply fails', () => {
    component.newMessage = 'keep my rough notes';
    ticketServiceSpy.suggestTicketReply.mockReturnValue(
      throwError(() => ({ error: { message: 'AI reply suggestions are currently disabled.' } }))
    );

    component.generateAiReply();
    fixture.detectChanges();

    expect(component.isGeneratingReply).toBe(false);
    expect(component.newMessage).toBe('keep my rough notes');
    expect(toastServiceSpy.show).toHaveBeenCalledWith('AI reply suggestions are currently disabled.', 'error');
  });
});
