import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AiSummaryPanelComponent } from './ai-summary-panel.component';
import { TicketService } from '../../../services/ticket.service';
import { AiSummaryDto } from '../../../models/ai.model';

describe('AiSummaryPanelComponent', () => {
  let component: AiSummaryPanelComponent;
  let fixture: ComponentFixture<AiSummaryPanelComponent>;
  let summarySubject: Subject<AiSummaryDto>;
  let ticketServiceSpy: { getTicketSummary: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    summarySubject = new Subject<AiSummaryDto>();
    ticketServiceSpy = {
      getTicketSummary: vi.fn().mockReturnValue(summarySubject),
    };

    await TestBed.configureTestingModule({
      imports: [AiSummaryPanelComponent],
      providers: [{ provide: TicketService, useValue: ticketServiceSpy }],
    }).compileComponents();

    fixture = TestBed.createComponent(AiSummaryPanelComponent);
    component = fixture.componentInstance;
    component.ticketId = 42;
  });

  it('should show loading shimmer while fetching summary', () => {
    fixture.detectChanges();

    expect(component.isLoading).toBe(true);
    expect(fixture.nativeElement.querySelector('.summary-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.summary-bullets')).toBeNull();
  });

  it('should render 3 bullet points on success and reload on Regenerate', () => {
    fixture.detectChanges();
    summarySubject.next({
      bulletPoints: [
        'Customer cannot sign in after password reset.',
        'AI assistant suggested clearing browser cookies.',
        'Awaiting agent verification of user account lock state.',
      ],
    });
    fixture.detectChanges();

    const bullets = fixture.nativeElement.querySelectorAll('.summary-bullet-item');
    expect(component.isLoading).toBe(false);
    expect(bullets.length).toBe(3);
    expect(bullets[0].textContent).toContain('Customer cannot sign in');

    ticketServiceSpy.getTicketSummary.mockReturnValue(
      of({ bulletPoints: ['Updated bullet 1', 'Updated bullet 2', 'Updated bullet 3'] })
    );
    const regenBtn = fixture.nativeElement.querySelector('.btn-regenerate') as HTMLButtonElement;
    regenBtn.click();
    fixture.detectChanges();

    expect(ticketServiceSpy.getTicketSummary).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelectorAll('.summary-bullet-item')[0].textContent).toContain('Updated bullet 1');
  });

  it('should render error state when summary request fails', () => {
    ticketServiceSpy.getTicketSummary.mockReturnValue(throwError(() => new Error('500')));
    fixture.detectChanges();

    expect(component.isLoading).toBe(false);
    const errEl = fixture.nativeElement.querySelector('.summary-error');
    expect(errEl).toBeTruthy();
    expect(errEl.textContent).toContain('Unable to generate AI summary');
  });
});
