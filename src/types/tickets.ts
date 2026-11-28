export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Ticket {
  id: number;
  ticket_code: string;
  title: string;
  description: string;
  current_status: TicketStatus;
  priority: TicketPriority;
  category_id?: number;
  category_name?: string;
  player_id?: number;
  player_code?: string;
  assigned_helper_id?: number | null;
  assigned_helper_name?: string | null;
  created_by_user_id: number;
  created_at: string;
  updated_at?: string;
}

export interface SystemRule {
  title: string;
  description: string;
}

export const ROLE_RULES: Record<string, SystemRule[]> = {
  OWNER: [
    { title: 'Supervisión Global', description: 'Posees la máxima autoridad para la gestión de usuarios, roles y configuración del sistema.' },
    { title: 'Auditoría de Moderación', description: 'Todas las acciones de suspensión y reactivación quedan registradas formalmente.' },
  ],
  ADMIN: [
    { title: 'Límite Jerárquico', description: 'Solo puedes suspender o moderar usuarios de rango inferior (HELPER y CUSTOMER).' },
    { title: 'Asignación de Tickets', description: 'Los helpers no pueden auto-asignarse tickets; la asignación es manual por Admin o por Round-Robin.' },
  ],
  HELPER: [
    { title: 'Capacidad Máxima', description: 'No puedes tener más de 3 tickets activos simultáneamente.' },
    { title: 'Prohibición de Auto-asignación', description: 'No puedes auto-asignarte tickets directamente; deben ser asignados por el sistema o un Admin.' },
  ],
  CUSTOMER: [
    { title: 'Código de Jugador Requerido', description: 'Todo ticket creado debe estar vinculado a un player_code válido.' },
    { title: 'Respeta el Canal de Soporte', description: 'No compartas información personal o sensible en los tickets públicos.' },
  ],
};