import { apiClient } from './client';
import type { Ticket, TicketPriority, TicketStatus } from '../types/tickets';

export interface CreateTicketPayload {
  title: string;
  description: string;
  category_id: number;
  player_code: string;
  priority: TicketPriority;
}

export interface AutoAssignResult {
  assigned_count: number;
  pending_unassigned: number;
  assigned?: Array<{
    ticket_id: number;
    code?: string;
    assignee_id: number;
    assignee_name: string;
  }>;
}

export interface TicketHistoryItem {
  id: number;
  actor_id: number;
  actor_name: string;
  actor_role: string;
  event_type: string;
  previous_status: string | null;
  new_status: string;
  reason_or_note: string;
  changed_at: string;
}

export interface TicketDetailResponse {
  ticket: Ticket & {
    description?: string;
    final_resolution?: string | null;
    requester_id?: number;
    requester_name?: string;
    reopen_count?: number;
    suspended_appeal_attempts?: number;
    category_is_appeal?: boolean;
    category_is_activation?: boolean;
  };
  history: TicketHistoryItem[];
}

export interface UpdateTicketStatusPayload {
  new_status: 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED' | 'CLOSED';
  reason_or_note: string;
  final_resolution?: string;
}

function extractTicketsArray(payload: unknown): Ticket[] {
  if (Array.isArray(payload)) return payload as Ticket[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.tickets)) return obj.tickets as Ticket[];
    if (Array.isArray(obj.items)) return obj.items as Ticket[];
    if (Array.isArray(obj.data)) return obj.data as Ticket[];
  }
  return [];
}

export async function getTickets(statusFilter?: string): Promise<Ticket[]> {
  const params = statusFilter && statusFilter !== 'ALL' ? { status: statusFilter } : {};
  const { data } = await apiClient.get<unknown>('/tickets', { params });
  return extractTicketsArray(data);
}

export async function getTicketDetail(ticketId: number): Promise<TicketDetailResponse> {
  const { data } = await apiClient.get<TicketDetailResponse>(`/tickets/${ticketId}`);
  return data;
}

export async function createTicket(payload: CreateTicketPayload): Promise<Ticket> {
  const { data } = await apiClient.post<Ticket>('/tickets', {
    title: payload.title.trim(),
    description: payload.description.trim(),
    category_id: Number(payload.category_id),
    player_code: payload.player_code.trim(),
    priority: payload.priority,
  });
  return data;
}

export async function updateTicketStatus(
  ticketId: number,
  payload: UpdateTicketStatusPayload | TicketStatus
): Promise<Ticket> {
  const body: UpdateTicketStatusPayload =
    typeof payload === 'string'
      ? {
          new_status:
            payload === 'IN_PROGRESS' ||
            payload === 'RESOLVED' ||
            payload === 'REJECTED' ||
            payload === 'CLOSED'
              ? payload
              : 'IN_PROGRESS',
          reason_or_note: `Status updated to ${payload}`,
          ...(payload === 'RESOLVED' ? { final_resolution: 'Resolved by support' } : {}),
        }
      : {
          new_status: payload.new_status,
          reason_or_note: payload.reason_or_note.trim(),
          ...(payload.final_resolution?.trim()
            ? { final_resolution: payload.final_resolution.trim() }
            : {}),
        };

  const { data } = await apiClient.patch<Ticket>(`/tickets/${ticketId}/status`, body);
  return data;
}

export async function reopenTicket(ticketId: number, reason: string): Promise<Ticket> {
  const { data } = await apiClient.post<Ticket>(`/tickets/${ticketId}/reopen`, {
    reason: reason.trim(),
  });
  return data;
}

export async function assignTicketHelper(
  ticketId: number,
  assigneeId: number,
  note = 'Assigned manually by ADMIN'
): Promise<Ticket> {
  const { data } = await apiClient.post<Ticket>(`/tickets/${ticketId}/assign`, {
    assignee_id: assigneeId,
    note,
  });
  return data;
}

export async function autoAssignTickets(): Promise<AutoAssignResult> {
  const { data } = await apiClient.post<AutoAssignResult>('/tickets/auto-assign');
  return data;
}