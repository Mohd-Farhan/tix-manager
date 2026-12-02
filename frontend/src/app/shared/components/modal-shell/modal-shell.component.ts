import { Component, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal-shell',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (visible) {
    <div class="modal-overlay" (click)="onClose()"
         animate.enter="anim-overlay-in" animate.leave="anim-overlay-out">
      <div class="modal-window" [class]="sizeClass" (click)="$event.stopPropagation()"
           animate.enter="anim-scale-in" animate.leave="anim-scale-out">
        <div class="modal-header">
          <div class="modal-title-group">
            @if (icon) {
            <div class="modal-icon">
              @switch (icon) {
                @case ('user-plus') {
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                }
                @case ('upload') {
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                }
              }
            </div>
            }
            <span class="modal-title">{{ title }}</span>
          </div>
          <button class="modal-close-btn" (click)="onClose()" aria-label="Close">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body">
          <ng-content></ng-content>
        </div>
      </div>
    </div>
    }
  `,
  styles: [`
    .modal-overlay {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5); backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex; justify-content: center; align-items: flex-start;
      padding-top: 5vh; z-index: 1100;
      animation: overlayFadeIn 0.2s ease-out;
    }
    @keyframes overlayFadeIn { from { opacity: 0; } to { opacity: 1; } }
    .modal-window {
      background: color-mix(in srgb, var(--surface-container-low) 88%, transparent);
      backdrop-filter: blur(24px) saturate(190%);
      -webkit-backdrop-filter: blur(24px) saturate(190%);
      border: 1px solid color-mix(in srgb, var(--outline-variant) 75%, transparent);
      border-radius: var(--radius-xl, 16px); width: 92%;
      box-shadow: 0 32px 72px rgba(0,0,0,0.28); overflow: hidden;
      animation: modalSlideDown 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .modal-sm { max-width: 420px; }
    .modal-md { max-width: 520px; }
    .modal-lg { max-width: 720px; }
    .modal-xl { max-width: 900px; }
    @keyframes modalSlideDown {
      from { opacity: 0; transform: translateY(-16px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .modal-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--outline-variant);
      background: color-mix(in srgb, var(--surface-container) 75%, transparent);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
    }
    .modal-title-group { display: flex; align-items: center; gap: 0.75rem; }
    .modal-icon {
      width: 36px; height: 36px; border-radius: 10px;
      background: color-mix(in srgb, var(--blue-500) 12%, transparent); color: var(--blue-500);
      display: flex; align-items: center; justify-content: center;
    }
    .modal-title { font-size: 1.0625rem; font-weight: 700; color: var(--on-surface); }
    .modal-close-btn {
      width: 32px; height: 32px; border-radius: 8px; border: none;
      background: transparent; color: var(--on-surface-variant); cursor: pointer;
      display: flex; align-items: center; justify-content: center; transition: all 0.15s ease;
    }
    .modal-close-btn:hover { background: var(--surface-container-high); color: var(--on-surface); }
    .modal-body { padding: 1.5rem; }
  `],
})
export class ModalShellComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() icon = '';
  @Input() size: 'sm' | 'md' | 'lg' | 'xl' = 'md';
  @Output() closed = new EventEmitter<void>();

  get sizeClass(): string { return `modal-${this.size}`; }

  onClose(): void { this.closed.emit(); }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) this.onClose();
  }
}
