import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnChanges,
  SimpleChanges,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TicketService } from '../../../services/ticket.service';
import { AiSummaryDto } from '../../../models/ai.model';
import { SentimentBadgeComponent } from '../sentiment-badge/sentiment-badge.component';
import { AiCategoryTagComponent } from '../ai-category-tag/ai-category-tag.component';

@Component({
  selector: 'app-ai-summary-panel',
  standalone: true,
  imports: [CommonModule, SentimentBadgeComponent, AiCategoryTagComponent],
  template: `
    <div class="ai-summary-card">
      <div class="ai-panel-header">
        <div class="ai-title-wrap">
          <span class="ai-sparkle" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/>
            </svg>
          </span>
          <h3 class="control-box-title">AI Summary</h3>
        </div>
        <button
          type="button"
          class="btn-regenerate"
          (click)="loadSummary()"
          [disabled]="isLoading"
          title="Regenerate AI summary">
          <svg [class.spinning]="isLoading" xmlns="http://www.w3.org/2000/svg" width="13" height="13"
            viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
          </svg>
          <span>{{ isLoading ? 'Summarizing...' : 'Regenerate' }}</span>
        </button>
      </div>

      @if (aiCategory || aiSentiment || aiPrioritySuggestion) {
        <div class="triage-meta">
          <app-ai-category-tag [category]="aiCategory" [compact]="true" />
          <app-sentiment-badge [sentiment]="aiSentiment" [compact]="true" />
          @if (aiPrioritySuggestion) {
            <span class="priority-suggestion-chip" title="AI-suggested priority (advisory only)">
              AI Priority: {{ aiPrioritySuggestion }}
            </span>
          }
        </div>
      }

      @if (isLoading) {
        <div class="summary-skeleton" aria-busy="true" aria-label="Generating AI summary">
          <span class="skeleton-bar shimmer" style="width: 96%;"></span>
          <span class="skeleton-bar shimmer" style="width: 88%;"></span>
          <span class="skeleton-bar shimmer" style="width: 78%;"></span>
        </div>
      } @else if (errorMessage) {
        <div class="summary-error" role="alert">
          <p>{{ errorMessage }}</p>
          <button type="button" class="btn-retry" (click)="loadSummary()">Retry</button>
        </div>
      } @else if (summary && summary.bulletPoints.length > 0) {
        <ul class="summary-bullets">
          @for (bullet of summary.bulletPoints; track $index) {
            <li class="summary-bullet-item">
              <span class="bullet-marker" aria-hidden="true"></span>
              <span class="bullet-text">{{ bullet }}</span>
            </li>
          }
        </ul>
      } @else {
        <p class="summary-empty">No summary available yet.</p>
      }
    </div>
  `,
  styles: [`
    .ai-summary-card {
      background: color-mix(in srgb, var(--surface-container-low, #f2f4f6) 85%, transparent);
      backdrop-filter: blur(14px) saturate(160%);
      -webkit-backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid color-mix(in srgb, var(--tertiary, #4b88d4) 30%, var(--outline-variant, #c6c6cd));
      border-radius: var(--radius-xl, 24px);
      padding: 1.25rem;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.03);
    }

    .ai-panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.875rem;
    }

    .ai-title-wrap {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }

    .ai-sparkle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--secondary, #0058be);
    }

    .control-box-title {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--on-surface-variant, #45464d);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0;
    }

    .btn-regenerate {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.25rem 0.6rem;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--secondary, #0058be);
      background: var(--tertiary-container, #dce8f9);
      border: 1px solid color-mix(in srgb, var(--tertiary, #4b88d4) 30%, transparent);
      border-radius: var(--radius-md, 10px);
      cursor: pointer;
      transition: all var(--transition-fast, 150ms ease);
    }

    .btn-regenerate:hover:not(:disabled) {
      background: color-mix(in srgb, var(--tertiary, #4b88d4) 22%, var(--tertiary-container, #dce8f9));
    }

    .btn-regenerate:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .spinning {
      animation: spin 0.9s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .triage-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      margin-bottom: 0.875rem;
    }

    .priority-suggestion-chip {
      display: inline-flex;
      align-items: center;
      padding: 0.125rem 0.45rem;
      border-radius: var(--radius-full, 9999px);
      font-size: 0.625rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      background: var(--surface-container-high, #e6e8ea);
      color: var(--on-surface, #191c1e);
      border: 1px solid var(--outline-variant, #c6c6cd);
    }

    .summary-skeleton {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      padding: 0.25rem 0;
    }

    .summary-skeleton .skeleton-bar {
      height: 12px;
      border-radius: var(--radius-sm, 6px);
    }

    .summary-bullets {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      margin: 0;
      padding: 0;
    }

    .summary-bullet-item {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      font-size: 0.8125rem;
      line-height: 1.5;
      color: var(--on-surface, #191c1e);
    }

    .bullet-marker {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--secondary, #0058be);
      margin-top: 0.45rem;
      flex-shrink: 0;
    }

    .summary-error {
      padding: 0.75rem;
      border-radius: var(--radius-md, 10px);
      background: var(--error-container, #ffdad6);
      color: var(--on-error-container, #93000a);
      font-size: 0.8125rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .summary-error p {
      margin: 0;
    }

    .btn-retry {
      padding: 0.25rem 0.6rem;
      border-radius: var(--radius-sm, 6px);
      background: var(--error, #ba1a1a);
      color: var(--on-error, #ffffff);
      font-size: 0.75rem;
      font-weight: 600;
      flex-shrink: 0;
    }

    .summary-empty {
      font-size: 0.8125rem;
      color: var(--on-surface-variant, #45464d);
      margin: 0;
    }
  `],
})
export class AiSummaryPanelComponent implements OnInit, OnChanges {
  private ticketService = inject(TicketService);
  private cdr = inject(ChangeDetectorRef);

  @Input() ticketId!: number;
  @Input() aiCategory?: string | null;
  @Input() aiSentiment?: string | null;
  @Input() aiPrioritySuggestion?: string | null;
  @Output() summaryLoaded = new EventEmitter<AiSummaryDto>();

  summary: AiSummaryDto | null = null;
  isLoading = false;
  errorMessage = '';

  ngOnInit(): void {
    if (this.ticketId) {
      this.loadSummary();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['ticketId'] && !changes['ticketId'].firstChange && this.ticketId) {
      this.loadSummary();
    }
  }

  loadSummary(): void {
    if (!this.ticketId) return;
    this.isLoading = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    this.ticketService.getTicketSummary(this.ticketId).subscribe({
      next: (res) => {
        this.summary = res;
        this.isLoading = false;
        this.summaryLoaded.emit(res);
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.errorMessage = 'Unable to generate AI summary right now.';
        this.cdr.detectChanges();
      },
    });
  }
}
