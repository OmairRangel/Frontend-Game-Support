import React, { useCallback, useEffect, useState } from 'react';
import { Filter, LifeBuoy, RefreshCw, UserCheck, ShieldAlert } from 'lucide-react';
import { assignTicketHelper, getTickets, updateTicketStatus } from '../api/tickets';
import { useAuth } from '../auth/AuthContext';
import type { Ticket, TicketStatus } from '../types/tickets';

export const TicketManagementModule: React.FC = () => {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getTickets(statusFilter);
      setTickets(data);
    } catch (err) {
      console.error('Error cargando tickets:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleStatusChange = async (ticketId: number, newStatus: TicketStatus) => {
    setActionLoadingId(ticketId);
    try {
      const updated = await updateTicketStatus(ticketId, newStatus);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, ...updated } : t)));
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'No se pudo actualizar el estado del ticket.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAssignToMe = async (ticketId: number) => {
    if (!user) return;
    setActionLoadingId(ticketId);
    try {
      const updated = await assignTicketHelper(ticketId, user.id);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, ...updated } : t)));
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'No se pudo asignar el ticket.');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Encabezado y Filtros */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          backgroundColor: 'var(--bg-obsidian)',
          padding: '1rem 1.25rem',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-dark)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <LifeBuoy size={20} color="var(--accent-orange)" />
          <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-white)' }}>
            Centro de Soporte // Tickets Activos ({tickets.length})
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Filter size={15} color="var(--text-silver)" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                padding: '0.45rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-mid)',
                backgroundColor: 'var(--bg-charcoal)',
                color: 'var(--text-white)',
                fontSize: '0.85rem',
              }}
            >
              <option value="ALL">Todos los estados</option>
              <option value="OPEN">ABIERTOS (OPEN)</option>
              <option value="IN_PROGRESS">EN PROGRESO (IN_PROGRESS)</option>
              <option value="RESOLVED">RESUELTOS (RESOLVED)</option>
              <option value="CLOSED">CERRADOS (CLOSED)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={loadTickets}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Tabla de Tickets */}
      <div
        style={{
          backgroundColor: 'var(--bg-obsidian)',
          border: '1px solid var(--border-mid)',
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: 'var(--bg-steel)',
                  borderBottom: '1px solid var(--border-dark)',
                  color: 'var(--text-silver)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                }}
              >
                <th style={{ padding: '0.85rem 1rem' }}>Código</th>
                <th style={{ padding: '0.85rem 1rem' }}>Título / Descripción</th>
                <th style={{ padding: '0.85rem 1rem' }}>Jugador</th>
                <th style={{ padding: '0.85rem 1rem' }}>Asignado A</th>
                <th style={{ padding: '0.85rem 1rem' }}>Estado</th>
                <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
                    Cargando tickets de soporte...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
                    No hay tickets registrados en esta categoría.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const isBusy = actionLoadingId === t.id;
                  const canAssign = (user?.role === 'ADMIN' || user?.role === 'OWNER') && !t.assigned_helper_id;

                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border-dark)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-orange)' }}>
                        {t.ticket_code || `TCK-${t.id}`}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-white)' }}>{t.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>{t.description}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--font-mono)', color: 'var(--accent-amber)' }}>
                        {t.player_code || 'N/A'}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-silver)' }}>
                        {t.assigned_helper_name || (t.assigned_helper_id ? `Helper #${t.assigned_helper_id}` : 'Sin asignar')}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <select
                          value={t.current_status}
                          disabled={isBusy}
                          onChange={(e) => handleStatusChange(t.id, e.target.value as TicketStatus)}
                          style={{
                            padding: '0.3rem 0.55rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-charcoal)',
                            color: 'var(--text-white)',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                          }}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        {canAssign && (
                          <button
                            type="button"
                            onClick={() => handleAssignToMe(t.id)}
                            disabled={isBusy}
                            style={{
                              padding: '0.35rem 0.65rem',
                              borderRadius: 'var(--radius-sm)',
                              border: '1px solid var(--accent-orange)',
                              backgroundColor: 'rgba(255, 90, 31, 0.12)',
                              color: 'var(--accent-orange)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Asignar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};