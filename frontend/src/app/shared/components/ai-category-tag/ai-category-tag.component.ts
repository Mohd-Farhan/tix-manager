import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-ai-category-tag',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (normalized) {
      <span class="ai-category-tag" [class.compact]="compact" [title]="'AI Category: ' + label">
        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/>
        </svg>
        <span>{{ label }}</span>
      </span>
    }
  `,
  styles: [`
    .ai-category-tag {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.2rem 0.55rem;
      border-radius: var(--radius-md, 10px);
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      white-space: nowrap;
      line-height: 1.2;
      background: var(--tertiary-container, #dce8f9);
      color: var(--on-tertiary-container, #0c2e59);
      border: 1px solid color-mix(in srgb, var(--tertiary, #4b88d4) 30%, transparent);
    }

    .ai-category-tag.compact {
      padding: 0.125rem 0.45rem;
      font-size: 0.625rem;
    }
  `],
})
export class AiCategoryTagComponent {
  @Input() category?: string | null;
  @Input() compact = false;

  get normalized(): string {
    return (this.category ?? '').trim().toUpperCase();
  }

  get label(): string {
    if (!this.normalized) return '';
    return this.normalized
      .split(/[_\s]+/)
      .map(part => part.charAt(0) + part.slice(1).toLowerCase())
      .join(' ');
  }
}
