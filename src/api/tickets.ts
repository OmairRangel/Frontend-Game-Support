import { apiClient } from './client';
import type { Ticket, TicketStatus } from '../types/tickets';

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
  const params = statusFilter && statusFilter !== 'ALL' ? { current_status: statusFilter } : {};
  const { data } = await apiClient.get<unknown>('/tickets', { params });
  return extractTicketsArray(data);
}

export async function updateTicketStatus(ticketId: number, status: TicketStatus): Promise<Ticket> {
  const { data } = await apiClient.patch<Ticket>(`/tickets/${ticketId}/status`, {
    current_status: status,
  });
  return data;
}

export async function assignTicketHelper(ticketId: number, helperId: number): Promise<Ticket> {
  const { data } = await apiClient.patch<Ticket>(`/tickets/${ticketId}/assign`, {
    assigned_helper_id: helperId,
  });
  return data;
}