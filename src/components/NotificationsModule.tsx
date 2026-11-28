import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, ExternalLink, RefreshCw } from 'lucide-react';
import {
  getNotificationText,
  getNotifications,
  isNotificationRead,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
} from '../api/notifications';
import type { Ticket } from '../types/tickets';

interface NotificationsModuleProps {
  tickets?: Ticket[];
  onOpenTicket?: (ticketId: number) => void;
  onSelectStatusFilter?: (status: string) => void;
}

const KEYWORD_STATUS_MAP: Record<string, string> = {
  registered: 'REGISTERED',
  assigned: 'ASSIGNED',
  in_progress: 'IN_PROGRESS',
  resolved: 'RESOLVED',
  closed: 'CLOSED',
  rejected: 'REJECTED',
  reopened: 'REOPENED',
  suspended: 'SUSPENDED',
};

const KEYWORD_REGEX =
  /(\bTCK-[A-Za-z0-9_-]+\b|#\d+\b|\b(?:registered|assigned|in_progress|resolved|closed|rejected|reopened|suspended|ticket|tickets|reopen|appeal|player)\b)/gi;

function formatNotificationDate(dateStr?: string): string {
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

export const NotificationsModule: React.FC<NotificationsModuleProps> = ({
  tickets = [],
  onOpenTicket,
  onSelectStatusFilter,
}) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await getNotifications(onlyUnread);
      setNotifications(Array.isArray(items) ? items : []);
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
  }, [onlyUnread]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !isNotificationRead(n)).length,
    [notifications]
  );

  const resolveTicketIdFromToken = useCallback(
    (token: string, item: NotificationItem): number | null => {
      if (item.ticket_id && Number.isInteger(Number(item.ticket_id))) {
        const clean = token.trim();
        if (clean.toUpperCase().startsWith('TCK-') || clean.startsWith('#')) {
          const codeMatch = tickets.find(
            (t) =>
              (t.code && t.code.toLowerCase() === clean.toLowerCase()) ||
              (t.ticket_code && t.ticket_code.toLowerCase() === clean.toLowerCase()) ||
              `#${t.id}` === clean
          );
          if (codeMatch) return codeMatch.id;
          if (clean.startsWith('#')) {
            const num = Number(clean.slice(1));
            if (Number.isInteger(num) && num > 0) return num;
          }
        }
        return Number(item.ticket_id);
      }

      const clean = token.trim();
      const matched = tickets.find(
        (t) =>
          (t.code && t.code.toLowerCase() === clean.toLowerCase()) ||
          (t.ticket_code && t.ticket_code.toLowerCase() === clean.toLowerCase()) ||
          `#${t.id}` === clean
      );
      if (matched) return matched.id;

      if (clean.startsWith('#')) {
        const num = Number(clean.slice(1));
        if (Number.isInteger(num) && num > 0) return num;
      }

      return null;
    },
    [tickets]
  );

  const handleMarkSingleRead = async (item: NotificationItem) => {
    if (isNotificationRead(item)) return;
    setMarkingId(item.id);
    try {
      await markNotificationAsRead(item.id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, is_read: true, read: true } : n
        )
      );
    } catch {
      // Actualización optimista local si el backend ya procesó el cambio
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, is_read: true, read: true } : n
        )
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
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, read: true }))
      );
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

  const handleKeywordClick = async (token: string, item: NotificationItem) => {
    if (!isNotificationRead(item)) {
      await handleMarkSingleRead(item);
    }

    const normalized = token.trim().toLowerCase();
    const mappedStatus = KEYWORD_STATUS_MAP[normalized];
    if (mappedStatus && onSelectStatusFilter) {
      onSelectStatusFilter(mappedStatus);
      return;
    }

    const ticketId = resolveTicketIdFromToken(token, item);
    if (ticketId && onOpenTicket) {
      onOpenTicket(ticketId);
      return;
    }

    if (item.ticket_id && onOpenTicket) {
      onOpenTicket(item.ticket_id);
    }
  };

  const renderRichText = (text: string, item: NotificationItem) => {
    if (!text) return 'Sin contenido de notificación.';
    const parts = text.split(KEYWORD_REGEX);

    return parts.map((part, idx) => {
      if (!part) return null;
      const isMatch = KEYWORD_REGEX.test(part);
      KEYWORD_REGEX.lastIndex = 0;

      if (!isMatch) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }

      const lower = part.toLowerCase();
      const isTicketRef =
        part.toUpperCase().startsWith('TCK-') ||
        part.startsWith('#') ||
        lower === 'ticket' ||
        lower === 'tickets' ||
        lower === 'reopen' ||
        lower === 'appeal';

      const targetTicketId = resolveTicketIdFromToken(part, item);
      const isStatusKeyword = Boolean(KEYWORD_STATUS_MAP[lower]);

      const canTrigger =
        (isTicketRef && Boolean(targetTicketId || item.ticket_id) && Boolean(onOpenTicket)) ||
        (isStatusKeyword && Boolean(onSelectStatusFilter));

      if (!canTrigger) {
        return (
          <span
            key={idx}
            style={{
              color: 'var(--accent-amber)',
              fontWeight: 700,
              fontFamily: part.toUpperCase().startsWith('TCK-') || part.startsWith('#')
                ? 'var(--font-mono)'
                : 'inherit',
            }}
          >
            {part}
          </span>
        );
      }

      return (
        <button
          key={idx}
          type="button"
          onClick={() => handleKeywordClick(part, item)}
          title={
            isStatusKeyword
              ? `Filtrar tickets en estado ${KEYWORD_STATUS_MAP[lower]}`
              : 'Abrir detalle del ticket'
          }
          style={{
            display: 'inline',
            padding: '0.05rem 0.32rem',
            margin: '0 0.06rem',
            borderRadius: '4px',
            border: '1px solid rgba(255, 90, 31, 0.45)',
            backgroundColor: 'rgba(255, 90, 31, 0.14)',
            color: 'var(--accent-orange)',
            fontFamily:
              part.toUpperCase().startsWith('TCK-') || part.startsWith('#')
                ? 'var(--font-mono)'
                : 'inherit',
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

  const visibleList = useMemo(
    () => (onlyUnread ? notifications.filter((n) => !isNotificationRead(n)) : notifications),
    [notifications, onlyUnread]
  );

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-obsidian)',
        border: '1px solid var(--border-dark)',
        borderRadius: 'var(--radius-md)',
        padding: '1.15rem 1.25rem',
        display: 'grid',
        gap: '0.9rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Bell size={18} color="var(--accent-orange)" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-white)' }}>
            Notificaciones
          </h3>
          <span
            style={{
              padding: '0.15rem 0.5rem',
              borderRadius: '999px',
              backgroundColor:
                unreadCount > 0 ? 'rgba(255, 90, 31, 0.18)' : 'var(--bg-steel)',
              color: unreadCount > 0 ? 'var(--accent-orange)' : 'var(--text-silver)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              fontWeight: 700,
            }}
          >
            {unreadCount} sin leer
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setOnlyUnread((prev) => !prev)}
            style={{
              padding: '0.38rem 0.7rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: onlyUnread ? 'var(--bg-steel)' : 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {onlyUnread ? 'Ver todas' : 'Solo sin leer'}
          </button>

          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markingAll || unreadCount === 0}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.38rem 0.7rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: unreadCount === 0 ? 'var(--text-dim)' : 'var(--text-silver)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: markingAll || unreadCount === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <CheckCheck size={14} />
            {markingAll ? 'Marcando...' : 'Marcar todas leídas'}
          </button>

          <button
            type="button"
            onClick={loadNotifications}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.38rem 0.7rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.78rem',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--accent-red-soft)',
            border: '1px solid var(--accent-red)',
            color: '#ffd2d6',
            fontSize: '0.82rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
          Cargando notificaciones...
        </div>
      ) : visibleList.length === 0 ? (
        <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
          {onlyUnread ? 'No tienes notificaciones sin leer.' : 'No hay notificaciones registradas.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.55rem', maxHeight: '320px', overflowY: 'auto' }}>
          {visibleList.map((item) => {
            const read = isNotificationRead(item);
            const text = getNotificationText(item);
            const dateLabel = formatNotificationDate(item.created_at);

            return (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '0.85rem',
                  padding: '0.75rem 0.9rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: read ? 'var(--bg-charcoal)' : 'rgba(255, 90, 31, 0.07)',
                  border: read
                    ? '1px solid var(--border-dark)'
                    : '1px solid rgba(255, 90, 31, 0.4)',
                }}
              >
                <div style={{ display: 'grid', gap: '0.25rem', flex: 1, minWidth: 0 }}>
                  {item.title && item.title.trim() !== text && (
                    <div
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        color: 'var(--text-white)',
                      }}
                    >
                      {renderRichText(item.title, item)}
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: '0.85rem',
                      lineHeight: 1.48,
                      color: read ? 'var(--text-silver)' : 'var(--text-white)',
                      wordBreak: 'break-word',
                    }}
                  >
                    {renderRichText(text, item)}
                  </div>
                  {dateLabel && (
                    <div
                      style={{
                        fontSize: '0.73rem',
                        color: 'var(--text-dim)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {dateLabel}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                  {item.ticket_id && onOpenTicket && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!read) handleMarkSingleRead(item);
                        onOpenTicket(item.ticket_id!);
                      }}
                      title="Abrir ticket relacionado"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.3rem 0.55rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-mid)',
                        backgroundColor: 'var(--bg-obsidian)',
                        color: 'var(--accent-amber)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <ExternalLink size={12} />
                      Ticket
                    </button>
                  )}

                  {!read && (
                    <button
                      type="button"
                      onClick={() => handleMarkSingleRead(item)}
                      disabled={markingId === item.id}
                      title="Marcar como leída"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.3rem 0.55rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-mid)',
                        backgroundColor: 'var(--bg-obsidian)',
                        color: 'var(--text-silver)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: markingId === item.id ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Check size={12} />
                      {markingId === item.id ? '...' : 'Leída'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};