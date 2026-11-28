import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink, RefreshCw, X } from 'lucide-react';
import { getMaintenanceStatus, updateMaintenanceStatus } from '../api/maintenance';
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
} from '../api/notifications';
import { useAuth } from '../auth/AuthContext';

export const NOTIFICATIONS_REFRESH_EVENT = 'notifications:refresh';
export const OPEN_TICKET_FROM_NOTIFICATION_EVENT = 'notifications:open-ticket';

export interface OpenTicketEventDetail {
  ticketId: number;
}

export function emitNotificationsRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
  }
}

export function emitOpenTicketFromNotification(ticketId: number): void {
  if (typeof window !== 'undefined' && Number.isInteger(ticketId) && ticketId > 0) {
    window.dispatchEvent(
      new CustomEvent<OpenTicketEventDetail>(OPEN_TICKET_FROM_NOTIFICATION_EVENT, {
        detail: { ticketId },
      })
    );
  }
}

const NOTIFICATION_TOKEN_REGEX =
  /(\bTCK-[A-Za-z0-9_-]+\b|#\d+\b|\b(?:ticket|tickets|reopen|reopened|appeal|appealed|player)\b)/gi;

function formatNotificationTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface GlobalNotificationBellProps {
  onOpenTicket?: (ticketId: number) => void;
}

export const GlobalNotificationBell: React.FC<GlobalNotificationBellProps> = ({
  onOpenTicket,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [inMaintenance, setInMaintenance] = useState(false);
  const [togglingMaintenance, setTogglingMaintenance] = useState(false);

  const roleUpper = String(user?.role ?? '').toUpperCase();
  const canUseNotifications = Boolean(
    user &&
      (roleUpper === 'CUSTOMER' ||
        roleUpper === 'HELPER' ||
        roleUpper === 'ADMIN' ||
        roleUpper === 'OWNER')
  );
  const canToggleMaintenance = Boolean(
    user && (roleUpper === 'OWNER' || roleUpper === 'ADMIN')
  );

  const loadMaintenance = useCallback(async () => {
    if (!canToggleMaintenance) {
      setInMaintenance(false);
      return;
    }
    try {
      const status = await getMaintenanceStatus();
      setInMaintenance(status.in_maintenance);
    } catch {
      // Mantiene el último estado conocido si falla la consulta
    }
  }, [canToggleMaintenance]);

  const loadNotifications = useCallback(async () => {
    if (!canUseNotifications || !user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getNotifications(onlyUnread, 200);
      setNotifications(res.notifications);
      setUnreadCount(res.unread_count);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setErrorMsg(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudieron cargar las notificaciones.'
      );
    } finally {
      setLoading(false);
    }
  }, [canUseNotifications, onlyUnread, user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    void loadMaintenance();
  }, [loadMaintenance]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadNotifications();
      void loadMaintenance();
    };
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, handleRefresh);
    return () => {
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, handleRefresh);
    };
  }, [loadNotifications, loadMaintenance]);

  if (!canUseNotifications) {
    return null;
  }

  const handleToggleMaintenanceSwitch = async () => {
    if (!canToggleMaintenance || togglingMaintenance) return;
    const nextValue = !inMaintenance;
    setTogglingMaintenance(true);
    setErrorMsg(null);
    try {
      const updated = await updateMaintenanceStatus(nextValue);
      setInMaintenance(updated.in_maintenance);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setErrorMsg(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudo cambiar el estado de mantenimiento.'
      );
    } finally {
      setTogglingMaintenance(false);
    }
  };

  const handleTogglePanel = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void loadNotifications();
      }
      return next;
    });
  };

  const handleMarkSingleRead = async (item: NotificationItem) => {
    if (item.is_read) return;
    setMarkingId(item.id);
    setErrorMsg(null);
    try {
      await markNotificationAsRead(item.id);
      setNotifications((prev) =>
        onlyUnread
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setErrorMsg(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudo marcar como leída.'
      );
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    setErrorMsg(null);
    try {
      await markAllNotificationsAsRead();
      if (onlyUnread) {
        setNotifications([]);
      } else {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      }
      setUnreadCount(0);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setErrorMsg(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudieron marcar todas como leídas.'
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const resolveTicketIdFromToken = (token: string, item: NotificationItem): number | null => {
    const clean = token.trim();
    if (clean.startsWith('#')) {
      const numeric = Number(clean.slice(1));
      if (Number.isInteger(numeric) && numeric > 0) return numeric;
    }
    if (item.ticket_id && Number.isInteger(Number(item.ticket_id)) && Number(item.ticket_id) > 0) {
      return Number(item.ticket_id);
    }
    return null;
  };

  const triggerOpenTicket = async (ticketId: number, item: NotificationItem) => {
    if (!item.is_read) {
      await handleMarkSingleRead(item);
    }
    setOpen(false);

    if (onOpenTicket) {
      onOpenTicket(ticketId);
    }

    if (location.pathname !== '/dashboard') {
      navigate('/dashboard');
      window.setTimeout(() => {
        emitOpenTicketFromNotification(ticketId);
      }, 150);
    } else {
      emitOpenTicketFromNotification(ticketId);
    }
  };

  const renderMessageWithLinks = (message: string, item: NotificationItem) => {
    if (!message) return 'Notificación sin mensaje.';
    const parts = message.split(NOTIFICATION_TOKEN_REGEX);

    return parts.map((part, idx) => {
      if (!part) return null;
      const isMatch = NOTIFICATION_TOKEN_REGEX.test(part);
      NOTIFICATION_TOKEN_REGEX.lastIndex = 0;

      if (!isMatch) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }

      const targetTicketId = resolveTicketIdFromToken(part, item);
      if (!targetTicketId) {
        return (
          <span
            key={idx}
            style={{
              color: 'var(--accent-amber)',
              fontWeight: 700,
            }}
          >
            {part}
          </span>
        );
      }

      const isCodeOrHash = part.toUpperCase().startsWith('TCK-') || part.startsWith('#');

      return (
        <button
          key={idx}
          type="button"
          onClick={() => {
            void triggerOpenTicket(targetTicketId, item);
          }}
          title={`Abrir ticket #${targetTicketId}`}
          style={{
            display: 'inline',
            padding: '0.04rem 0.34rem',
            margin: '0 0.05rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid rgba(255, 90, 31, 0.45)',
            backgroundColor: 'rgba(255, 90, 31, 0.14)',
            color: 'var(--accent-orange)',
            fontFamily: isCodeOrHash ? 'var(--font-mono)' : 'inherit',
            fontSize: 'inherit',
            fontWeight: 700,
            textDecoration: 'underline',
            textUnderlineOffset: '2px',
            cursor: 'pointer',
          }}
        >
          {part}
        </button>
      );
    });
  };

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        width: '100%',
        backgroundColor: 'var(--bg-obsidian)',
        borderBottom: '1px solid var(--border-mid)',
      }}
    >
      <div
        style={{
          maxWidth: '1280px',
          margin: '0 auto',
          padding: '0.6rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.78rem',
            color: 'var(--text-dim)',
          }}
        >
          {user?.full_name} · <span style={{ color: 'var(--accent-amber)' }}>{user?.role}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {canToggleMaintenance && (
            <button
              type="button"
              role="switch"
              aria-checked={inMaintenance}
              onClick={() => {
                void handleToggleMaintenanceSwitch();
              }}
              disabled={togglingMaintenance}
              title={
                inMaintenance
                  ? 'Mantenimiento encendido: clic para apagar'
                  : 'Mantenimiento apagado: clic para encender'
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.35rem 0.7rem',
                borderRadius: '999px',
                border: inMaintenance
                  ? '1px solid var(--accent-amber)'
                  : '1px solid var(--border-mid)',
                backgroundColor: inMaintenance
                  ? 'rgba(255, 184, 0, 0.14)'
                  : 'var(--bg-charcoal)',
                color: inMaintenance ? 'var(--accent-amber)' : 'var(--text-silver)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: togglingMaintenance ? 'not-allowed' : 'pointer',
                opacity: togglingMaintenance ? 0.7 : 1,
              }}
            >
              <span>Mantenimiento</span>
              <span
                aria-hidden="true"
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  width: '34px',
                  height: '18px',
                  borderRadius: '999px',
                  padding: '2px',
                  backgroundColor: inMaintenance ? 'var(--accent-amber)' : 'var(--bg-steel)',
                  transition: 'background-color 0.2s ease',
                }}
              >
                <span
                  style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    backgroundColor: inMaintenance ? '#09090b' : 'var(--text-white)',
                    transform: inMaintenance ? 'translateX(16px)' : 'translateX(0px)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleTogglePanel}
            aria-expanded={open}
            title="Notificaciones"
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.42rem 0.85rem',
              borderRadius: '999px',
              border: open
                ? '1px solid var(--accent-orange)'
                : '1px solid var(--border-mid)',
              backgroundColor: open
                ? 'rgba(255, 90, 31, 0.16)'
                : 'var(--bg-charcoal)',
              color: unreadCount > 0 ? 'var(--accent-orange)' : 'var(--text-white)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Bell size={16} />
            <span>{unreadCount}</span>
          </button>
        </div>
      </div>

      {open && (
        <div
          style={{
            maxWidth: '640px',
            margin: '0 1.25rem 0.85rem auto',
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--accent-orange)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
            display: 'grid',
            gap: '0.75rem',
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.5)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Bell size={16} color="var(--accent-orange)" />
              <strong style={{ fontSize: '0.95rem', color: 'var(--text-white)' }}>
                Notificaciones ({unreadCount} sin leer)
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setOnlyUnread((prev) => !prev)}
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: onlyUnread ? 'var(--bg-steel)' : 'var(--bg-charcoal)',
                  color: 'var(--text-white)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {onlyUnread ? 'Ver todas' : 'Solo sin leer'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleMarkAllRead();
                }}
                disabled={markingAll || unreadCount === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.3rem 0.65rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: 'var(--bg-charcoal)',
                  color: unreadCount === 0 ? 'var(--text-dim)' : 'var(--text-silver)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: markingAll || unreadCount === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <CheckCheck size={13} />
                {markingAll ? 'Marcando...' : 'Marcar todas leídas'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void loadNotifications();
                }}
                disabled={loading}
                aria-label="Refrescar notificaciones"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.3rem 0.5rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: 'var(--bg-charcoal)',
                  color: 'var(--text-white)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                <RefreshCw size={13} className={loading ? 'spin' : ''} />
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar panel"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-silver)',
                  cursor: 'pointer',
                  padding: '0.2rem',
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '0.6rem 0.8rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--accent-red-soft)',
                border: '1px solid var(--accent-red)',
                color: '#ffd2d6',
                fontSize: '0.8rem',
              }}
            >
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div style={{ padding: '0.8rem', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
              Cargando notificaciones...
            </div>
          ) : notifications.length === 0 ? (
            <div style={{ padding: '0.8rem', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
              {onlyUnread ? 'No tienes notificaciones sin leer.' : 'No tienes notificaciones.'}
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gap: '0.45rem',
                maxHeight: '280px',
                overflowY: 'auto',
              }}
            >
              {notifications.map((item) => {
                const formatted = formatNotificationTime(item.created_at);
                const isMarking = markingId === item.id;

                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '0.65rem',
                      padding: '0.65rem 0.8rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: item.is_read
                        ? 'var(--bg-charcoal)'
                        : 'rgba(255, 90, 31, 0.08)',
                      border: item.is_read
                        ? '1px solid var(--border-dark)'
                        : '1px solid rgba(255, 90, 31, 0.45)',
                    }}
                  >
                    <div style={{ display: 'grid', gap: '0.2rem', flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.83rem',
                          lineHeight: 1.5,
                          color: item.is_read ? 'var(--text-silver)' : 'var(--text-white)',
                          fontWeight: item.is_read ? 400 : 500,
                          wordBreak: 'break-word',
                        }}
                      >
                        {renderMessageWithLinks(item.message, item)}
                      </div>
                      {formatted && (
                        <div
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-dim)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {formatted}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      {item.ticket_id && (
                        <button
                          type="button"
                          onClick={() => {
                            void triggerOpenTicket(item.ticket_id!, item);
                          }}
                          title="Abrir ticket"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.28rem 0.52rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-obsidian)',
                            color: 'var(--accent-amber)',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <ExternalLink size={11} />
                          Ticket
                        </button>
                      )}

                      {!item.is_read && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleMarkSingleRead(item);
                          }}
                          disabled={isMarking}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.28rem 0.55rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-obsidian)',
                            color: 'var(--text-silver)',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: isMarking ? 'not-allowed' : 'pointer',
                          }}
                        >
                          <Check size={12} />
                          {isMarking ? '...' : 'Leída'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </header>
  );
};