import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TicketStatus } from '../../../models/ticket.model';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [CommonModule],
  template: `<span class="status-badge" [ngClass]="statusClass">{{ label }}</span>`,
  styles: [`
    .status-badge {
      font-size: 0.6875rem; font-weight: 700; padding: 0.25rem 0.625rem;
      border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em;
      display: inline-flex; align-items: center; gap: 0.5rem; white-space: nowrap; line-height: 1.2;
    }
    .status-open { background: color-mix(in srgb, var(--secondary) 12%, transparent); color: var(--secondary); }
    .status-progress { background: color-mix(in srgb, var(--tertiary) 18%, transparent); color: var(--on-tertiary-container); }
    .status-resolved { background: color-mix(in srgb, #16a34a 14%, transparent); color: #166534; }
    :host-context([data-theme="dark"]) .status-resolved { color: #4ade80; }
  `],
})
export class StatusBadgeComponent {
  @Input() status!: TicketStatus;

  get statusClass(): string {
    return { OPEN: 'status-open', IN_PROGRESS: 'status-progress', RESOLVED: 'status-resolved' }[this.status] ?? '';
  }

  get label(): string {
    return { OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved' }[this.status] ?? this.status;
  }
}
