import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Ticket, TicketPriority, TicketStatus, TicketStatusHistory, RoutingStrategyType } from '../models/ticket.model';
import { Message } from '../models/message.model';
import { PageResponse } from '../models/page.model';
import { AiSummaryDto, SuggestedReplyDto } from '../models/ai.model';

@Injectable({
  providedIn: 'root',
})
export class TicketService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/api/tickets`;
  private aiApiUrl = `${environment.apiUrl}/api/ai`;

  // ── Reactive State (Signal-based) ──────────────────────────────
  // Cached ticket list that components can read without re-fetching.
  // Mutations (create, update, assign, delete) automatically update the cache.
  private readonly ticketsSignal = signal<Ticket[]>([]);
  readonly tickets = this.ticketsSignal.asReadonly();
  readonly ticketCount = computed(() => this.ticketsSignal().length);

  // ── Event Streams (Subject-based) ─────────────────────────────
  // One-shot notifications for components that need to react to specific events.
  private ticketCreatedSubject = new Subject<Ticket>();
  ticketCreated$ = this.ticketCreatedSubject.asObservable();

  private ticketUpdatedSubject = new Subject<Ticket>();
  ticketUpdated$ = this.ticketUpdatedSubject.asObservable();

  private openCreateTicketSubject = new Subject<void>();
  openCreateTicket$ = this.openCreateTicketSubject.asObservable();

  triggerCreateTicketModal(): void {
    this.openCreateTicketSubject.next();
  }

  notifyTicketCreated(ticket: Ticket): void {
    this.ticketsSignal.update(list => [ticket, ...list]);
    this.ticketCreatedSubject.next(ticket);
  }

  notifyTicketUpdated(ticket: Ticket): void {
    this.ticketsSignal.update(list =>
      list.map(t => t.id === ticket.id ? ticket : t)
    );
    this.ticketUpdatedSubject.next(ticket);
  }

  // ── API Methods (with cache sync) ─────────────────────────────

  createTicket(data: { title: string; description: string; priority: TicketPriority; customerId?: number }): Observable<Ticket> {
    return this.http.post<Ticket>(this.apiUrl, data).pipe(
      tap((ticket) => this.notifyTicketCreated(ticket))
    );
  }

  getTicketsForUser(userId: number): Observable<Ticket[]> {
    return this.http.get<Ticket[]>(`${this.apiUrl}/user/${userId}`).pipe(
      tap(tickets => this.ticketsSignal.set(tickets))
    );
  }

  getTicketsForUserPaged(userId: number, page: number = 0, size: number = 20, sort: string = 'createdAt,desc'): Observable<PageResponse<Ticket>> {
    return this.http.get<PageResponse<Ticket>>(`${this.apiUrl}/user/${userId}/paged?page=${page}&size=${size}&sort=${sort}`);
  }

  getAllTickets(): Observable<Ticket[]> {
    return this.http.get<Ticket[]>(this.apiUrl).pipe(
      tap(tickets => this.ticketsSignal.set(tickets))
    );
  }

  getAllTicketsPaged(page: number = 0, size: number = 20, sort: string = 'createdAt,desc', slaStatus?: string): Observable<PageResponse<Ticket>> {
    let url = `${this.apiUrl}/paged?page=${page}&size=${size}&sort=${sort}`;
    if (slaStatus && slaStatus !== 'ALL') {
      url += `&slaStatus=${encodeURIComponent(slaStatus)}`;
    }
    return this.http.get<PageResponse<Ticket>>(url);
  }

  getSlaMetrics(): Observable<import('../models/ticket.model').SlaMetrics> {
    return this.http.get<import('../models/ticket.model').SlaMetrics>(`${this.apiUrl}/sla-metrics`);
  }

  updatePriority(ticketId: number, priority: TicketPriority): Observable<Ticket> {
    return this.http.patch<Ticket>(`${this.apiUrl}/${ticketId}/priority`, { priority }).pipe(
      tap((ticket) => this.notifyTicketUpdated(ticket))
    );
  }

  getTicketById(id: number): Observable<Ticket> {
    return this.http.get<Ticket>(`${this.apiUrl}/${id}`);
  }

  assignTicket(ticketId: number, agentId: number): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.apiUrl}/${ticketId}/assign?agentId=${agentId}`, {}).pipe(
      tap((ticket) => this.notifyTicketUpdated(ticket))
    );
  }

  unassignTicket(ticketId: number): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.apiUrl}/${ticketId}/unassign`, {}).pipe(
      tap((ticket) => this.notifyTicketUpdated(ticket))
    );
  }

  autoAssignTicket(ticketId: number, strategy: RoutingStrategyType | string = RoutingStrategyType.WORKLOAD_BALANCED): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.apiUrl}/${ticketId}/auto-assign?strategy=${strategy}`, {}).pipe(
      tap((ticket) => this.notifyTicketUpdated(ticket))
    );
  }

  autoAssignAll(strategy: RoutingStrategyType | string = RoutingStrategyType.WORKLOAD_BALANCED): Observable<Ticket[]> {
    return this.http.post<Ticket[]>(`${this.apiUrl}/auto-assign-all?strategy=${strategy}`, {}).pipe(
      tap((tickets) => this.applyBatchUpdate(tickets))
    );
  }

  autoAssignAllUnassigned(strategy: RoutingStrategyType | string = RoutingStrategyType.WORKLOAD_BALANCED): Observable<Ticket[]> {
    return this.http.post<Ticket[]>(`${this.apiUrl}/auto-assign-unassigned?strategy=${strategy}`, {}).pipe(
      tap((tickets) => this.applyBatchUpdate(tickets))
    );
  }

  batchAutoAssign(ticketIds: number[], strategy: RoutingStrategyType | string = RoutingStrategyType.WORKLOAD_BALANCED): Observable<Ticket[]> {
    return this.http.post<Ticket[]>(`${this.apiUrl}/batch-auto-assign?strategy=${strategy}`, ticketIds).pipe(
      tap((tickets) => this.applyBatchUpdate(tickets))
    );
  }

  batchUnassign(ticketIds: number[]): Observable<Ticket[]> {
    return this.http.post<Ticket[]>(`${this.apiUrl}/batch-unassign`, ticketIds).pipe(
      tap((tickets) => this.applyBatchUpdate(tickets))
    );
  }

  batchAssign(ticketIds: number[], agentId: number): Observable<Ticket[]> {
    return this.http.post<Ticket[]>(`${this.apiUrl}/batch-assign?agentId=${agentId}`, ticketIds).pipe(
      tap((tickets) => this.applyBatchUpdate(tickets))
    );
  }

  updateTicketStatus(ticketId: number, status: TicketStatus): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.apiUrl}/${ticketId}/status?status=${status}`, {}).pipe(
      tap((ticket) => this.notifyTicketUpdated(ticket))
    );
  }

  addMessage(ticketId: number, content: string, internalNote: boolean = false): Observable<Message> {
    return this.http.post<Message>(`${this.apiUrl}/${ticketId}/messages`, { content, internalNote });
  }

  getMessageThread(ticketId: number): Observable<Message[]> {
    return this.http.get<Message[]>(`${this.apiUrl}/${ticketId}/messages`);
  }

  getTicketStatusHistory(ticketId: number): Observable<TicketStatusHistory[]> {
    return this.http.get<TicketStatusHistory[]>(`${this.apiUrl}/${ticketId}/history`);
  }

  softDeleteTicket(ticketId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${ticketId}`).pipe(
      tap(() => {
        this.ticketsSignal.update(list => list.filter(t => t.id !== ticketId));
        this.ticketUpdatedSubject.next({ id: ticketId } as Ticket);
      })
    );
  }

  getAllTicketsAdmin(): Observable<Ticket[]> {
    return this.http.get<Ticket[]>(`${this.apiUrl}/admin/all`).pipe(
      tap(tickets => this.ticketsSignal.set(tickets))
    );
  }

  getTicketSummary(ticketId: number): Observable<AiSummaryDto> {
    return this.http.get<AiSummaryDto>(`${this.aiApiUrl}/tickets/${ticketId}/summary`);
  }

  suggestTicketReply(ticketId: number, agentInput?: string): Observable<SuggestedReplyDto> {
    const trimmed = agentInput?.trim();
    const body = trimmed ? { agentInput: trimmed } : {};
    return this.http.post<SuggestedReplyDto>(`${this.aiApiUrl}/tickets/${ticketId}/suggest-reply`, body);
  }

  // ── Private Helpers ───────────────────────────────────────────

  /** Merges batch mutation results into the cached ticket list. */
  private applyBatchUpdate(updatedTickets: Ticket[]): void {
    if (!updatedTickets?.length) return;
    const updatedMap = new Map(updatedTickets.map(t => [t.id, t]));
    this.ticketsSignal.update(list =>
      list.map(t => updatedMap.get(t.id) ?? t)
    );
    this.ticketUpdatedSubject.next({} as Ticket);
  }
}
