export type TicketStatus =
  | 'REGISTERED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED'
  | 'REOPENED'
  | 'SUSPENDED';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Ticket {
  id: number;
  code?: string;
  ticket_code?: string;
  title: string;
  description?: string;
  current_status: TicketStatus;
  priority: TicketPriority;
  category_id?: number;
  category_name?: string;
  player_id?: number | null;
  player_code?: string | null;
  nickname?: string | null;
  player_status?: string | null;
  requester_id?: number;
  assignee_id?: number | null;
  assignee_name?: string | null;
  reopen_count?: number;
  suspended_appeal_attempts?: number;
  created_at: string;
  updated_at?: string;
}

export interface SystemRule {
  title: string;
  description: string;
}

export const ROLE_RULES: Record<string, SystemRule[]> = {
  OWNER: [
    {
      title: 'Alcance de Tickets',
      description: 'El rol OWNER no gestiona ni interactúa directamente con tickets en el sistema.',
    },
    {
      title: 'Supervisión y Cuentas',
      description: 'Gestiona roles, suspensión de cuentas y supervisión general del sistema.',
    },
  ],
  ADMIN: [
    {
      title: 'Límite Jerárquico',
      description: 'Solo puedes suspender o moderar cuentas de rango inferior (HELPER y CUSTOMER).',
    },
    {
      title: 'Asignación de Tickets',
      description: 'Los helpers no pueden auto-asignarse tickets; la asignación corresponde a ADMIN o auto-asignación.',
    },
  ],
  HELPER: [
    {
      title: 'Capacidad Máxima',
      description: 'No puedes tener más de 3 tickets activos (no cerrados) simultáneamente.',
    },
    {
      title: 'Sin Auto-asignación y Tickets Asignados',
      description: 'No puedes auto-asignarte tickets y solo puedes cambiar el estado de tickets asignados a ti.',
    },
  ],
  CUSTOMER: [
    {
      title: 'Código de Jugador Requerido',
      description: 'Todo ticket creado debe estar vinculado a un player_code válido.',
    },
    {
      title: 'Límites de Reapertura y Apelaciones',
      description: 'Los tickets cerrados (CLOSED) son definitivos y las apelaciones tienen límites estrictos.',
    },
  ],
};