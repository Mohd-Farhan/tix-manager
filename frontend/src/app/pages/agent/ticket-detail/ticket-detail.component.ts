import { Component, OnInit, OnDestroy, inject, ViewChild, ElementRef, AfterViewChecked, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { TicketService } from '../../../services/ticket.service';
import { AuthService } from '../../../services/auth.service';
import { AttachmentService } from '../../../services/attachment.service';
import { ToastService } from '../../../services/toast.service';
import { Ticket, TicketStatus, TicketPriority } from '../../../models/ticket.model';
import { Message } from '../../../models/message.model';
import { AttachmentResponse } from '../../../models/attachment.model';

import {
  SlaBadgeComponent,
  ConfirmDialogComponent,
  SentimentBadgeComponent,
  AiCategoryTagComponent,
  AiSummaryPanelComponent,
} from '../../../shared';

@Component({
  selector: 'app-agent-ticket-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    SlaBadgeComponent,
    ConfirmDialogComponent,
    SentimentBadgeComponent,
    AiCategoryTagComponent,
    AiSummaryPanelComponent,
  ],
  templateUrl: './ticket-detail.component.html',
  styleUrl: './ticket-detail.component.css',
})
export class TicketDetailComponent implements OnInit, OnDestroy, AfterViewChecked {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ticketService = inject(TicketService);
  private authService = inject(AuthService);
  private attachmentService = inject(AttachmentService);
  private toastService = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('chatContainer') chatContainer!: ElementRef;
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;
  @ViewChild('directFileInput') directFileInput!: ElementRef<HTMLInputElement>;
  @ViewChild('replyTextarea') replyTextarea?: ElementRef<HTMLTextAreaElement>;

  ticket: Ticket | undefined;
  messages: Message[] = [];
  attachments: AttachmentResponse[] = [];
  newMessage = '';
  previousDraft: string | null = null;
  isInternalNote = false;
  currentUserId = 0;
  currentUserRole: string | null = null;
  notFound = false;
  isLoading = true;
  isSending = false;
  isGeneratingReply = false;
  isUploadingDirect = false;

  selectedFile: File | null = null;
  selectedPreviewAttachment: AttachmentResponse | null = null;

  // Confirm delete attachment dialog
  deleteConfirm = {
    visible: false,
    attachment: null as AttachmentResponse | null,
  };
  
  // Status & Priority controls
  ticketStatuses = Object.values(TicketStatus);
  ticketPriorities = Object.values(TicketPriority);
  currentStatus: TicketStatus = TicketStatus.OPEN;
  
  private shouldScroll = false;
  private routeSub?: Subscription;
  private readonly MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
  private readonly ALLOWED_EXTENSIONS = [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'log', 'csv', 'json', 'xml', 'zip'
  ];

  @HostListener('window:keydown.escape')
  onEscapePress(): void {
    if (this.selectedPreviewAttachment) {
      this.closePreview();
    }
  }

  get isAdminPortal(): boolean {
    return this.currentUserRole === 'ADMIN' || this.currentUserRole === 'SYSTEM_ADMIN';
  }

  get backLink(): string {
    return this.isAdminPortal ? '/admin/tickets' : '/agent/tickets';
  }

  get backLabel(): string {
    return this.isAdminPortal ? 'Back to Oversight' : 'Back to Queue';
  }

  ngOnInit(): void {
    const user = this.authService.getCurrentUser();
    this.currentUserId = user?.id || 0;
    this.currentUserRole = user?.role || null;

    if (this.route.paramMap) {
      this.routeSub?.unsubscribe();
      this.routeSub = this.route.paramMap.subscribe((params) => {
        const id = Number(params.get('id'));
        if (id) this.loadTicket(id);
      });
    } else {
      const id = Number(this.route.snapshot.paramMap.get('id'));
      if (id) this.loadTicket(id);
    }
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
  }

  private loadTicket(id: number): void {
    this.ticket = undefined;
    this.messages = [];
    this.attachments = [];
    this.previousDraft = null;
    this.notFound = false;
    this.isLoading = true;

    this.ticketService.getTicketById(id).subscribe({
      next: (ticket) => {
        this.ticket = ticket;
        this.currentStatus = ticket.status;
        this.isLoading = false;
        this.loadMessages(id);
        this.loadAttachments(id);
        this.cdr.detectChanges();
      },
      error: () => {
        this.notFound = true;
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadMessages(ticketId: number): void {
    this.ticketService.getMessageThread(ticketId).subscribe({
      next: (messages) => {
        this.messages = messages;
        this.shouldScroll = true;
        this.cdr.detectChanges();
        this.scheduleScrollToBottom();
      }
    });
  }

  loadAttachments(ticketId: number): void {
    this.attachmentService.getTicketAttachments(ticketId).subscribe({
      next: (atts) => {
        this.attachments = atts;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load attachments', err);
      }
    });
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.shouldScroll = false;
      this.scheduleScrollToBottom();
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (!this.validateFile(file)) {
      input.value = '';
      return;
    }

    this.selectedFile = file;
    this.cdr.detectChanges();
  }

  removeSelectedFile(): void {
    this.selectedFile = null;
    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = '';
    }
    this.cdr.detectChanges();
  }

  onDirectFileUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0 || !this.ticket) return;

    const file = input.files[0];
    if (!this.validateFile(file)) {
      input.value = '';
      return;
    }

    this.isUploadingDirect = true;
    this.attachmentService.uploadAttachment(this.ticket.id, file).subscribe({
      next: (att) => {
        this.attachments.unshift(att);
        this.isUploadingDirect = false;
        input.value = '';
        this.toastService.show(`Attachment '${file.name}' uploaded successfully.`, 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isUploadingDirect = false;
        input.value = '';
        const msg = err?.error?.message || 'Failed to upload attachment.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  private validateFile(file: File): boolean {
    if (file.size > this.MAX_FILE_SIZE) {
      this.toastService.show('File size exceeds maximum allowed limit of 10MB.', 'error');
      return false;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!this.ALLOWED_EXTENSIONS.includes(ext)) {
      this.toastService.show(`Unsupported file type (.${ext}). Allowed: images, PDF, logs, CSV, JSON, XML, ZIP.`, 'error');
      return false;
    }

    return true;
  }

  sendMessage(): void {
    if ((!this.newMessage.trim() && !this.selectedFile) || !this.ticket || this.isSending) return;

    const content = this.newMessage.trim() || (this.selectedFile ? `Attached: ${this.selectedFile.name}` : '');
    const fileToUpload = this.selectedFile;
    this.isSending = true;

    // Auto-assign to me only when sending a public agent reply to an unassigned ticket
    if (!this.isInternalNote && !this.ticket.assignedAgentId && !this.isAdminPortal) {
      this.ticketService.assignTicket(this.ticket.id, this.currentUserId).subscribe({
        next: (updatedTicket) => {
          this.ticket = updatedTicket;
          this.postMessage(content, fileToUpload, this.isInternalNote);
        },
        error: () => {
          this.postMessage(content, fileToUpload, this.isInternalNote);
        }
      });
    } else {
      this.postMessage(content, fileToUpload, this.isInternalNote);
    }
  }

  private postMessage(content: string, fileToUpload: File | null, isInternal: boolean): void {
    if (!this.ticket) return;

    this.ticketService.addMessage(this.ticket.id, content, isInternal).subscribe({
      next: (msg) => {
        this.messages.push(msg);
        this.newMessage = '';
        this.previousDraft = null;
        this.isInternalNote = false;
        this.removeSelectedFile();
        this.shouldScroll = true;

        if (fileToUpload) {
          this.attachmentService.uploadAttachment(this.ticket!.id, fileToUpload, msg.id).subscribe({
            next: (att) => {
              this.attachments.push(att);
              this.isSending = false;
              this.cdr.detectChanges();
            },
            error: (err) => {
              this.isSending = false;
              const errorMsg = err?.error?.message || 'Message sent, but attachment upload failed.';
              this.toastService.show(errorMsg, 'error');
              this.cdr.detectChanges();
            }
          });
        } else {
          this.isSending = false;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        this.isSending = false;
        const msg = err?.error?.message || 'Failed to send message.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  deleteAttachment(attachment: AttachmentResponse): void {
    if (!this.ticket) return;
    this.deleteConfirm = {
      visible: true,
      attachment,
    };
  }

  onConfirmDeleteAttachment(): void {
    const attachment = this.deleteConfirm.attachment;
    if (!this.ticket || !attachment) return;
    this.deleteConfirm.visible = false;
    this.deleteConfirm.attachment = null;

    this.attachmentService.deleteAttachment(this.ticket.id, attachment.id).subscribe({
      next: () => {
        this.attachments = this.attachments.filter(a => a.id !== attachment.id);
        if (this.selectedPreviewAttachment?.id === attachment.id) {
          this.closePreview();
        }
        this.toastService.show(`Deleted '${attachment.fileName}'.`, 'info');
        this.cdr.detectChanges();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Could not delete attachment.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  onCancelDeleteAttachment(): void {
    this.deleteConfirm.visible = false;
    this.deleteConfirm.attachment = null;
  }

  canDelete(attachment: AttachmentResponse): boolean {
    return true; // Agents and Admins have full moderation deletion rights
  }

  getAttachmentsForMessage(messageId: number): AttachmentResponse[] {
    return this.attachments.filter(a => a.messageId === messageId);
  }

  getTicketLevelAttachments(): AttachmentResponse[] {
    return this.attachments.filter(a => !a.messageId);
  }

  openPreview(attachment: AttachmentResponse): void {
    this.selectedPreviewAttachment = attachment;
  }

  closePreview(): void {
    this.selectedPreviewAttachment = null;
  }

  isImage(attachment: AttachmentResponse): boolean {
    return this.attachmentService.isImage(attachment);
  }

  isPdf(attachment: AttachmentResponse): boolean {
    return this.attachmentService.isPdf(attachment);
  }

  getPreviewUrl(attachment: AttachmentResponse): string {
    return this.attachmentService.getPreviewUrl(this.ticket?.id || attachment.ticketId, attachment.id);
  }

  getDownloadUrl(attachment: AttachmentResponse): string {
    return this.attachmentService.getDownloadUrl(this.ticket?.id || attachment.ticketId, attachment.id);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  generateAiReply(): void {
    if (!this.ticket || this.isGeneratingReply || this.isSending) return;

    const currentText = this.newMessage;
    const trimmedNotes = currentText.trim();
    if (trimmedNotes.length > 2000) {
      this.toastService.show('Notes must not exceed 2000 characters for AI generation.', 'error');
      return;
    }

    this.isGeneratingReply = true;
    this.cdr.detectChanges();

    this.ticketService.suggestTicketReply(this.ticket.id, trimmedNotes || undefined).subscribe({
      next: (res) => {
        this.previousDraft = currentText;
        this.newMessage = res.suggestedReply;
        this.isInternalNote = false;
        this.isGeneratingReply = false;
        this.cdr.detectChanges();
        this.replyTextarea?.nativeElement?.focus();
      },
      error: (err) => {
        this.isGeneratingReply = false;
        const msg = err?.error?.message || 'Unable to generate AI reply right now.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      },
    });
  }

  undoAiReply(): void {
    if (this.previousDraft === null) return;
    this.newMessage = this.previousDraft;
    this.previousDraft = null;
    this.cdr.detectChanges();
    this.replyTextarea?.nativeElement?.focus();
  }

  updateStatus(newStatus: TicketStatus): void {
    if (!this.ticket || this.ticket.status === newStatus) return;
    
    this.ticketService.updateTicketStatus(this.ticket.id, newStatus).subscribe({
      next: (updated) => {
        this.ticket = updated;
        this.currentStatus = updated.status;
        this.toastService.show(`Ticket status updated to ${newStatus}.`, 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.currentStatus = this.ticket!.status;
        const msg = err?.error?.message || 'Failed to update ticket status.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  updatePriority(newPriority: TicketPriority): void {
    if (!this.ticket || this.ticket.priority === newPriority) return;

    this.ticketService.updatePriority(this.ticket.id, newPriority).subscribe({
      next: (updated) => {
        this.ticket = updated;
        this.toastService.show(`Ticket priority updated to ${newPriority}. SLA deadline updated.`, 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Failed to update ticket priority.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  assignToMe(): void {
    if (!this.ticket) return;
    this.ticketService.assignTicket(this.ticket.id, this.currentUserId).subscribe({
      next: (updated) => {
        this.ticket = updated;
        this.toastService.show('Ticket assigned to you.', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Failed to assign ticket.';
        this.toastService.show(msg, 'error');
        this.cdr.detectChanges();
      }
    });
  }

  private scheduleScrollToBottom(): void {
    this.scrollToBottom();
    requestAnimationFrame(() => {
      this.scrollToBottom();
      setTimeout(() => this.scrollToBottom(), 50);
    });
  }

  private scrollToBottom(): void {
    try {
      const el = this.chatContainer?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    } catch (_) {}
  }

  getCustomerName(customerId: number | undefined): string {
    if (this.ticket?.customerUsername) {
      return this.ticket.customerUsername;
    }
    if (!customerId) return 'Unknown';
    return `Customer #${customerId}`;
  }

  getStatusClass(status: TicketStatus): string {
    return { OPEN: 'status-open', IN_PROGRESS: 'status-progress', RESOLVED: 'status-resolved' }[status] ?? '';
  }

  getStatusLabel(status: TicketStatus): string {
    return { OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved' }[status] ?? status;
  }

  getPriorityClass(priority: TicketPriority): string {
    return { LOW: 'priority-low', MEDIUM: 'priority-medium', HIGH: 'priority-high' }[priority] ?? '';
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  formatTime(dateStr: string): string {
    return new Date(dateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  formatDateTime(dateStr: string): string {
    return this.formatDate(dateStr) + ' at ' + this.formatTime(dateStr);
  }
}
