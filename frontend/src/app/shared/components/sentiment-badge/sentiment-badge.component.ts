import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-sentiment-badge',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (normalized) {
      <span class="sentiment-badge" [class.compact]="compact" [ngClass]="sentimentClass" [title]="'AI Sentiment: ' + label">
        <span class="sentiment-dot" [ngClass]="sentimentClass"></span>
        <span>{{ label }}</span>
      </span>
    }
  `,
  styles: [`
    .sentiment-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.2rem 0.55rem;
      border-radius: var(--radius-full, 9999px);
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      white-space: nowrap;
      line-height: 1.2;
    }

    .sentiment-badge.compact {
      padding: 0.125rem 0.45rem;
      font-size: 0.625rem;
    }

    .sentiment-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .sentiment-positive {
      background: color-mix(in srgb, var(--tertiary, #4b88d4) 14%, var(--surface-bright, #ffffff));
      color: var(--tertiary, #4b88d4);
      border: 1px solid color-mix(in srgb, var(--tertiary, #4b88d4) 35%, transparent);
    }
    .sentiment-dot.sentiment-positive {
      background: var(--tertiary, #4b88d4);
      border: none;
      padding: 0;
    }

    .sentiment-neutral {
      background: var(--surface-container-high, #e6e8ea);
      color: var(--on-surface-variant, #45464d);
      border: 1px solid var(--outline-variant, #c6c6cd);
    }
    .sentiment-dot.sentiment-neutral {
      background: var(--outline, #76777d);
      border: none;
      padding: 0;
    }

    .sentiment-negative {
      background: color-mix(in srgb, var(--secondary, #0058be) 14%, var(--surface-bright, #ffffff));
      color: var(--secondary, #0058be);
      border: 1px solid color-mix(in srgb, var(--secondary, #0058be) 35%, transparent);
    }
    .sentiment-dot.sentiment-negative {
      background: var(--secondary, #0058be);
      border: none;
      padding: 0;
    }

    .sentiment-frustrated {
      background: var(--error-container, #ffdad6);
      color: var(--on-error-container, #93000a);
      border: 1px solid color-mix(in srgb, var(--error, #ba1a1a) 45%, transparent);
    }
    .sentiment-dot.sentiment-frustrated {
      background: var(--error, #ba1a1a);
      border: none;
      padding: 0;
    }

    .sentiment-unknown {
      background: var(--surface-container, #eceef0);
      color: var(--on-surface-variant, #45464d);
      border: 1px solid var(--outline-variant, #c6c6cd);
    }
    .sentiment-dot.sentiment-unknown {
      background: var(--outline, #76777d);
      border: none;
      padding: 0;
    }
  `],
})
export class SentimentBadgeComponent {
  @Input() sentiment?: string | null;
  @Input() compact = false;

  get normalized(): string {
    return (this.sentiment ?? '').trim().toUpperCase();
  }

  get sentimentClass(): string {
    const classes: Record<string, string> = {
      POSITIVE: 'sentiment-positive',
      NEUTRAL: 'sentiment-neutral',
      NEGATIVE: 'sentiment-negative',
      FRUSTRATED: 'sentiment-frustrated',
    };
    return classes[this.normalized] ?? 'sentiment-unknown';
  }

  get label(): string {
    const labels: Record<string, string> = {
      POSITIVE: 'Positive',
      NEUTRAL: 'Neutral',
      NEGATIVE: 'Negative',
      FRUSTRATED: 'Frustrated',
    };
    if (!this.normalized) return '';
    return labels[this.normalized] ?? this.normalized.charAt(0) + this.normalized.slice(1).toLowerCase();
  }
}
