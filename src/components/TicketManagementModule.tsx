import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  Filter,
  LifeBuoy,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import {
  assignTicketHelper,
  autoAssignTickets,
  createTicket,
  getTicketDetail,
  getTickets,
  reopenTicket,
  updateTicketStatus,
  type TicketDetailResponse,
} from '../api/tickets';
import { useAuth } from '../auth/AuthContext';
import type { Ticket, TicketPriority, TicketStatus } from '../types/tickets';
import {
  emitNotificationsRefresh,
  OPEN_TICKET_FROM_NOTIFICATION_EVENT,
  type OpenTicketEventDetail,
} from './GlobalNotificationBell';

interface TicketCategory {
  id: number;
  name: string;
  description?: string | null;
  is_active?: boolean;
  is_appeal?: boolean;
  is_activation?: boolean;
}

interface HelperOption {
  id: number;
  full_name: string;
  email?: string;
}

type StaffEditableStatus = 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED' | 'CLOSED';

const MAX_ACTIVE_TICKETS_PER_HELPER = 3;

const TICKET_STATUSES: TicketStatus[] = [
  'REGISTERED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'REOPENED',
  'SUSPENDED',
];

const STAFF_TARGET_STATUSES: StaffEditableStatus[] = [
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
  'CLOSED',
];

const TICKET_PRIORITIES: TicketPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const REOPENABLE_STATUSES: TicketStatus[] = ['RESOLVED', 'REJECTED'];
const FINISHED_STATUSES: TicketStatus[] = ['CLOSED', 'SUSPENDED'];

function extractCategoriesArray(payload: unknown): TicketCategory[] {
  let rawList: unknown[] = [];
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.categories)) rawList = obj.categories;
    else if (Array.isArray(obj.items)) rawList = obj.items;
    else if (Array.isArray(obj.data)) rawList = obj.data;
  }

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: Number(item.id),
      name: String(item.name ?? `Categoría #${String(item.id)}`),
      description: typeof item.description === 'string' ? item.description : null,
      is_active: typeof item.is_active === 'boolean' ? item.is_active : true,
      is_appeal: Boolean(item.is_appeal),
      is_activation: Boolean(item.is_activation),
    }))
    .filter((cat) => Number.isInteger(cat.id) && cat.id > 0 && cat.is_active !== false);
}

function extractHelpersArray(payload: unknown): HelperOption[] {
  let rawList: unknown[] = [];
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.helpers)) rawList = obj.helpers;
    else if (Array.isArray(obj.users)) rawList = obj.users;
    else if (Array.isArray(obj.items)) rawList = obj.items;
    else if (Array.isArray(obj.data)) rawList = obj.data;
  }

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter((item) => {
      const roleVal = String(item.role ?? item.role_name ?? item.account_role ?? '').toUpperCase();
      const statusVal = String(item.account_status ?? item.status ?? 'ACTIVE').toUpperCase();
      const isHelper = !roleVal || roleVal === 'HELPER';
      const isActive = !statusVal || statusVal === 'ACTIVE';
      return isHelper && isActive;
    })
    .map((item) => ({
      id: Number(item.id),
      full_name: String(item.full_name ?? item.name ?? item.email ?? `Helper #${String(item.id)}`),
      email: typeof item.email === 'string' ? item.email : undefined,
    }))
    .filter((h) => Number.isInteger(h.id) && h.id > 0);
}

async function fetchCategoriesFromBackend(): Promise<TicketCategory[]> {
  const candidatePaths = ['/categories', '/tickets/categories'];
  let lastError: unknown = null;

  for (const path of candidatePaths) {
    try {
      const { data } = await apiClient.get<unknown>(path);
      return extractCategoriesArray(data);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('No se pudieron cargar las categorías.');
}

async function fetchHelpersFromBackend(): Promise<HelperOption[]> {
  const attempts: Array<{ url: string; params?: Record<string, unknown> }> = [
    { url: '/users', params: { role: 'HELPER', limit: 200 } },
    { url: '/users', params: { limit: 200 } },
    { url: '/helpers' },
  ];

  for (const attempt of attempts) {
    try {
      const { data } = await apiClient.get<unknown>(attempt.url, { params: attempt.params });
      const parsed = extractHelpersArray(data);
      if (parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Intenta la siguiente ruta disponible
    }
  }

  return [];
}

interface TicketManagementModuleProps {
  defaultPlayerCode?: string;
}

export const TicketManagementModule: React.FC<TicketManagementModuleProps> = ({
  defaultPlayerCode = '',
}) => {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [autoAssigning, setAutoAssigning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [helpers, setHelpers] = useState<HelperOption[]>([]);
  const [loadingHelpers, setLoadingHelpers] = useState(false);
  const [assigningTicketId, setAssigningTicketId] = useState<number | null>(null);
  const [selectedHelperByTicket, setSelectedHelperByTicket] = useState<Record<number, string>>({});

  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [playerCode, setPlayerCode] = useState(defaultPlayerCode);
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [ticketDetail, setTicketDetail] = useState<TicketDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [targetStaffStatus, setTargetStaffStatus] = useState<StaffEditableStatus>('IN_PROGRESS');
  const [statusNote, setStatusNote] = useState('');
  const [finalResolution, setFinalResolution] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);

  useEffect(() => {
    if (defaultPlayerCode) {
      setPlayerCode(defaultPlayerCode);
    }
  }, [defaultPlayerCode]);

  const canInteractWithTickets = Boolean(
    user && (user.role === 'CUSTOMER' || user.role === 'HELPER' || user.role === 'ADMIN')
  );
  const canCreateTicket = user?.role === 'CUSTOMER';
  const isAdmin = user?.role === 'ADMIN';
  const isHelper = user?.role === 'HELPER';
  const isCustomer = user?.role === 'CUSTOMER';
  const canUpdateStatusInDetail = isHelper || isAdmin;

  const helperNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const h of helpers) {
      map.set(h.id, h.full_name);
    }
    return map;
  }, [helpers]);

  const getAssigneeLabel = useCallback(
    (assigneeId?: number | null, assigneeName?: string | null): string => {
      if (!assigneeId) return 'Sin asignar';
      if (assigneeName && assigneeName.trim().length > 0) return assigneeName.trim();
      const mapped = helperNameById.get(assigneeId);
      if (mapped) return mapped;
      if (user && user.id === assigneeId && user.full_name) return user.full_name;
      return `Helper #${assigneeId}`;
    },
    [helperNameById, user]
  );

  const countActiveTicketsForHelper = useCallback(
    (helperId: number, excludeTicketId?: number): number => {
      return tickets.filter(
        (t) =>
          t.assignee_id === helperId &&
          t.id !== excludeTicketId &&
          t.current_status !== 'CLOSED'
      ).length;
    },
    [tickets]
  );

  const loadHelpers = useCallback(async () => {
    setLoadingHelpers(true);
    try {
      const list = await fetchHelpersFromBackend();
      setHelpers(list);
      if (list.length > 0) {
        setSelectedHelperByTicket((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(next)) {
            if (!next[Number(key)]) {
              next[Number(key)] = String(list[0].id);
            }
          }
          return next;
        });
      }
    } finally {
      setLoadingHelpers(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const list = await fetchCategoriesFromBackend();
      setCategories(list);
      if (list.length > 0) {
        setCategoryId((prev) => {
          const exists = list.some((c) => String(c.id) === prev);
          return exists ? prev : String(list[0].id);
        });
      } else {
        setCategoryId('');
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setCategoriesError(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudieron cargar las categorías desde la base de datos.'
      );
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    if (!canInteractWithTickets || !user) {
      setTickets([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await getTickets(statusFilter);
      const rawTickets = Array.isArray(data) ? data : [];
      const visibleTickets =
        user.role === 'HELPER'
          ? rawTickets.filter((t) => t.assignee_id === user.id)
          : rawTickets;
      setTickets(visibleTickets);
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { detail?: string } };
        message?: string;
      };
      setErrorMsg(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudieron cargar los tickets desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [canInteractWithTickets, statusFilter, user]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (canCreateTicket) {
      loadCategories();
    }
  }, [canCreateTicket, loadCategories]);

  useEffect(() => {
    if (canInteractWithTickets) {
      loadHelpers();
    }
  }, [canInteractWithTickets, loadHelpers]);

  const openTickets = useMemo(
    () => tickets.filter((t) => !FINISHED_STATUSES.includes(t.current_status)),
    [tickets]
  );

  const finishedTickets = useMemo(
    () => tickets.filter((t) => FINISHED_STATUSES.includes(t.current_status)),
    [tickets]
  );

  const openTicketDetail = useCallback(async (ticketId: number) => {
    setSelectedTicketId(ticketId);
    setTicketDetail(null);
    setDetailError(null);
    setStatusNote('');
    setFinalResolution('');
    setReopenReason('');
    setLoadingDetail(true);

    try {
      const detail = await getTicketDetail(ticketId);
      setTicketDetail(detail);
      const currentSt = detail.ticket.current_status;
      if (currentSt === 'ASSIGNED' || currentSt === 'REOPENED') {
        setTargetStaffStatus('IN_PROGRESS');
      } else if (currentSt === 'IN_PROGRESS') {
        setTargetStaffStatus('RESOLVED');
      } else if (currentSt === 'RESOLVED' || currentSt === 'REJECTED') {
        setTargetStaffStatus('CLOSED');
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      setDetailError(
        axiosErr?.response?.data?.detail ||
          axiosErr?.message ||
          'No se pudo cargar el detalle del ticket.'
      );
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const closeTicketDetail = () => {
    setSelectedTicketId(null);
    setTicketDetail(null);
    setDetailError(null);
  };

  useEffect(() => {
    const handleOpenTicketEvent = (event: Event) => {
      const customEvent = event as CustomEvent<OpenTicketEventDetail>;
      const ticketId = customEvent.detail?.ticketId;
      if (typeof ticketId === 'number' && Number.isInteger(ticketId) && ticketId > 0) {
        void openTicketDetail(ticketId);
      }
    };

    window.addEventListener(OPEN_TICKET_FROM_NOTIFICATION_EVENT, handleOpenTicketEvent);
    return () => {
      window.removeEventListener(OPEN_TICKET_FROM_NOTIFICATION_EVENT, handleOpenTicketEvent);
    };
  }, [openTicketDetail]);

  if (!canInteractWithTickets) {
    return null;
  }

  const handleOpenCreateForm = () => {
    setCreateError(null);
    setShowCreateForm((prev) => {
      const next = !prev;
      if (next && categories.length === 0 && !loadingCategories) {
        loadCategories();
      }
      return next;
    });
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setInfoMsg(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const parsedCat = Number(categoryId);
    const trimmedCode = playerCode.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 150) {
      setCreateError('El título debe tener entre 3 y 150 caracteres.');
      return;
    }
    if (trimmedDesc.length < 5 || trimmedDesc.length > 4000) {
      setCreateError('La descripción debe tener entre 5 y 4000 caracteres.');
      return;
    }
    if (!Number.isInteger(parsedCat) || parsedCat <= 0) {
      setCreateError('Selecciona una categoría válida de la lista.');
      return;
    }
    if (trimmedCode.length !== 10) {
      setCreateError('El player_code debe tener exactamente 10 caracteres.');
      return;
    }

    setCreating(true);
    try {
      await createTicket({
        title: trimmedTitle,
        description: trimmedDesc,
        category_id: parsedCat,
        player_code: trimmedCode,
        priority,
      });

      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setShowCreateForm(false);
      setInfoMsg('Ticket creado correctamente.');
      await loadTickets();
      emitNotificationsRefresh();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: unknown } } };
      const detail = axiosErr?.response?.data?.detail;
      if (typeof detail === 'string') {
        setCreateError(detail);
      } else if (Array.isArray(detail)) {
        setCreateError(
          detail
            .map((item) =>
              typeof item === 'object' && item !== null && 'msg' in item
                ? String((item as { msg?: unknown }).msg)
                : String(item)
            )
            .join(' · ')
        );
      } else {
        setCreateError('No se pudo crear el ticket. Verifica los datos ingresados.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDetailStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketDetail || !canUpdateStatusInDetail) return;

    const trimmedNote = statusNote.trim();
    const trimmedResolution = finalResolution.trim();

    if (trimmedNote.length < 3) {
      setDetailError('La nota o motivo debe tener al menos 3 caracteres.');
      return;
    }
    if (targetStaffStatus === 'RESOLVED' && trimmedResolution.length < 3) {
      setDetailError('La resolución final es obligatoria (mínimo 3 caracteres) para RESOLVED.');
      return;
    }

    setUpdatingStatus(true);
    setDetailError(null);
    setInfoMsg(null);
    try {
      const updated = await updateTicketStatus(ticketDetail.ticket.id, {
        new_status: targetStaffStatus,
        reason_or_note: trimmedNote,
        ...(targetStaffStatus === 'RESOLVED' || trimmedResolution
          ? { final_resolution: trimmedResolution || trimmedNote }
          : {}),
      });

      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t))
      );
      setStatusNote('');
      setFinalResolution('');
      setInfoMsg(`Estado del ticket actualizado a ${updated.current_status}.`);
      const refreshed = await getTicketDetail(updated.id);
      setTicketDetail(refreshed);
      emitNotificationsRefresh();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: unknown } } };
      const detail = axiosErr?.response?.data?.detail;
      setDetailError(
        typeof detail === 'string' ? detail : 'No se pudo actualizar el estado del ticket.'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketDetail || !isCustomer) return;

    const trimmedReason = reopenReason.trim();
    if (trimmedReason.length < 3) {
      setDetailError('El motivo para reabrir el ticket debe tener al menos 3 caracteres.');
      return;
    }

    setReopening(true);
    setDetailError(null);
    setInfoMsg(null);
    try {
      const updated = await reopenTicket(ticketDetail.ticket.id, trimmedReason);
      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t))
      );
      setReopenReason('');
      setInfoMsg(`Ticket ${updated.code || `#${updated.id}`} reabierto (${updated.current_status}).`);
      const refreshed = await getTicketDetail(updated.id);
      setTicketDetail(refreshed);
      emitNotificationsRefresh();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: unknown } } };
      const detail = axiosErr?.response?.data?.detail;
      setDetailError(
        typeof detail === 'string' ? detail : 'No se pudo reabrir el ticket.'
      );
    } finally {
      setReopening(false);
    }
  };

  const handleToggleHelperPicker = async (ticketId: number) => {
    if (assigningTicketId === ticketId) {
      setAssigningTicketId(null);
      return;
    }

    if (helpers.length === 0 && !loadingHelpers) {
      await loadHelpers();
    }

    setSelectedHelperByTicket((prev) => ({
      ...prev,
      [ticketId]: prev[ticketId] || (helpers[0] ? String(helpers[0].id) : ''),
    }));
    setAssigningTicketId(ticketId);
  };

  const handleConfirmAssignHelper = async (ticket: Ticket) => {
    const chosenIdStr =
      selectedHelperByTicket[ticket.id] || (helpers[0] ? String(helpers[0].id) : '');
    const helperId = Number(chosenIdStr);
    if (!Number.isInteger(helperId) || helperId <= 0) {
      alert('Selecciona un helper válido de la lista.');
      return;
    }

    const activeLoad = countActiveTicketsForHelper(helperId, ticket.id);
    if (activeLoad >= MAX_ACTIVE_TICKETS_PER_HELPER) {
      alert(
        `Este helper ya tiene el máximo de ${MAX_ACTIVE_TICKETS_PER_HELPER} tickets activos (${activeLoad}/${MAX_ACTIVE_TICKETS_PER_HELPER}).`
      );
      return;
    }

    setActionLoadingId(ticket.id);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const updated = await assignTicketHelper(ticket.id, helperId);
      const chosenHelper = helpers.find((h) => h.id === helperId);
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                ...updated,
                assignee_id: updated.assignee_id ?? helperId,
                assignee_name: updated.assignee_name ?? chosenHelper?.full_name ?? t.assignee_name,
                current_status: updated.current_status ?? 'ASSIGNED',
              }
            : t
        )
      );
      setAssigningTicketId(null);
      setInfoMsg(
        `Ticket ${ticket.code || `#${ticket.id}`} asignado a ${
          chosenHelper?.full_name || `Helper #${helperId}`
        }.`
      );
      emitNotificationsRefresh();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      alert(axiosErr?.response?.data?.detail || 'No se pudo asignar el ticket al helper.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAutoAssign = async () => {
    if (!isAdmin) return;
    setAutoAssigning(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const result = await autoAssignTickets();
      setInfoMsg(
        `Auto-asignación completada: ${result.assigned_count} ticket(s) asignado(s), ${result.pending_unassigned} pendiente(s).`
      );
      await loadTickets();
      emitNotificationsRefresh();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      setErrorMsg(
        axiosErr?.response?.data?.detail || 'No se pudo ejecutar la asignación automática.'
      );
    } finally {
      setAutoAssigning(false);
    }
  };

  const detailStatus = ticketDetail?.ticket.current_status;
  const detailPlayerStatus = ticketDetail?.ticket.player_status;
  const canShowReopenButton = Boolean(
    isCustomer &&
      ticketDetail &&
      detailStatus &&
      REOPENABLE_STATUSES.includes(detailStatus) &&
      detailStatus !== 'SUSPENDED' &&
      detailStatus !== 'CLOSED' &&
      detailPlayerStatus !== 'SUSPENDED' &&
      (ticketDetail.ticket.reopen_count ?? 0) < 3
  );

  const renderTicketRows = (rows: Ticket[], emptyText: string) => {
    if (loading) {
      return (
        <tr>
          <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
            Cargando tickets de soporte...
          </td>
        </tr>
      );
    }

    if (rows.length === 0) {
      return (
        <tr>
          <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
            {emptyText}
          </td>
        </tr>
      );
    }

    return rows.map((t) => {
      const isBusy = actionLoadingId === t.id;
      const isUnassigned = !t.assignee_id;
      const isPickingHelper = assigningTicketId === t.id;
      const isFinished = FINISHED_STATUSES.includes(t.current_status);

      return (
        <tr key={t.id} style={{ borderBottom: '1px solid var(--border-dark)' }}>
          <td
            style={{
              padding: '0.85rem 1rem',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              color: 'var(--accent-orange)',
            }}
          >
            {t.code || t.ticket_code || `TCK-${t.id}`}
          </td>
          <td style={{ padding: '0.85rem 1rem' }}>
            <div style={{ fontWeight: 600, color: 'var(--text-white)' }}>{t.title}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
              {t.category_name || `Categoría #${t.category_id ?? ''}`} · {t.priority}
            </div>
          </td>
          <td
            style={{
              padding: '0.85rem 1rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--accent-amber)',
            }}
          >
            {t.player_code ? `${t.player_code} (${t.nickname || ''})` : 'N/A'}
          </td>
          <td style={{ padding: '0.85rem 1rem', color: 'var(--text-silver)' }}>
            {getAssigneeLabel(t.assignee_id, t.assignee_name)}
            {isUnassigned && isAdmin && !isFinished && (
              <div style={{ marginTop: '0.45rem', display: 'grid', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => handleToggleHelperPicker(t.id)}
                  disabled={isBusy || loadingHelpers}
                  style={{
                    padding: '0.3rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--accent-orange)',
                    backgroundColor: 'rgba(255, 90, 31, 0.12)',
                    color: 'var(--accent-orange)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    width: 'fit-content',
                  }}
                >
                  {loadingHelpers
                    ? 'Cargando helpers...'
                    : isPickingHelper
                    ? 'Ocultar helpers'
                    : 'Asignar helper'}
                </button>

                {isPickingHelper && (
                  <div
                    style={{
                      display: 'flex',
                      gap: '0.35rem',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                    }}
                  >
                    <select
                      value={
                        selectedHelperByTicket[t.id] ||
                        (helpers[0] ? String(helpers[0].id) : '')
                      }
                      onChange={(e) =>
                        setSelectedHelperByTicket((prev) => ({
                          ...prev,
                          [t.id]: e.target.value,
                        }))
                      }
                      disabled={isBusy || helpers.length === 0}
                      style={{
                        padding: '0.3rem 0.5rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-mid)',
                        backgroundColor: 'var(--bg-charcoal)',
                        color: 'var(--text-white)',
                        fontSize: '0.78rem',
                      }}
                    >
                      {helpers.length === 0 ? (
                        <option value="">No hay helpers disponibles</option>
                      ) : (
                        helpers.map((h) => {
                          const load = countActiveTicketsForHelper(h.id, t.id);
                          const isFull = load >= MAX_ACTIVE_TICKETS_PER_HELPER;
                          return (
                            <option key={h.id} value={String(h.id)} disabled={isFull}>
                              {h.full_name} ({load}/{MAX_ACTIVE_TICKETS_PER_HELPER})
                              {isFull ? ' — Lleno' : ''}
                            </option>
                          );
                        })
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleConfirmAssignHelper(t)}
                      disabled={isBusy || helpers.length === 0}
                      style={{
                        padding: '0.3rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        border: 'none',
                        backgroundColor: 'var(--accent-orange)',
                        color: 'var(--text-white)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Confirmar
                    </button>
                  </div>
                )}
              </div>
            )}
          </td>
          <td style={{ padding: '0.85rem 1rem' }}>
            <span
              style={{
                padding: '0.2rem 0.55rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-steel)',
                color: 'var(--text-white)',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              {t.current_status}
            </span>
          </td>
          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
            <button
              type="button"
              onClick={() => openTicketDetail(t.id)}
              disabled={isBusy}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.7rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-mid)',
                backgroundColor: 'var(--bg-charcoal)',
                color: 'var(--text-white)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Eye size={14} />
              Ver
            </button>
          </td>
        </tr>
      );
    });
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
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
            Centro de Soporte // Tickets ({tickets.length})
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {canCreateTicket && (
            <button
              type="button"
              onClick={handleOpenCreateForm}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                backgroundColor: 'var(--accent-orange)',
                color: 'var(--text-white)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={15} />
              Crear ticket
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleAutoAssign}
              disabled={autoAssigning || loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--accent-amber)',
                backgroundColor: 'var(--accent-amber-soft)',
                color: 'var(--accent-amber)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: autoAssigning || loading ? 'not-allowed' : 'pointer',
              }}
            >
              <Shuffle size={14} />
              {autoAssigning ? 'Asignando...' : 'Auto-asignar'}
            </button>
          )}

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
              {TICKET_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadTickets();
              emitNotificationsRefresh();
            }}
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
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {canCreateTicket && showCreateForm && (
        <div
          style={{
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--accent-orange)',
            borderRadius: 'var(--radius-md)',
            padding: '1.5rem',
            display: 'grid',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-white)' }}>
              Nuevo Ticket de Soporte
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-silver)',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleCreateTicket} style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <label
                htmlFor="ticket_title"
                style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
              >
                Título (3 a 150 caracteres)
              </label>
              <input
                id="ticket_title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Problema con recompensa de misión"
                disabled={creating}
                style={{
                  padding: '0.55rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: 'var(--bg-charcoal)',
                  color: 'var(--text-white)',
                  fontSize: '0.88rem',
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '0.85rem',
              }}
            >
              <div style={{ display: 'grid', gap: '0.35rem' }}>
                <label
                  htmlFor="ticket_player_code"
                  style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
                >
                  Player Code (10 caracteres)
                </label>
                <input
                  id="ticket_player_code"
                  type="text"
                  maxLength={10}
                  value={playerCode}
                  onChange={(e) => setPlayerCode(e.target.value)}
                  placeholder="Ej. PLY005X9Z1"
                  disabled={creating}
                  style={{
                    padding: '0.55rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-mid)',
                    backgroundColor: 'var(--bg-charcoal)',
                    color: 'var(--text-white)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.88rem',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gap: '0.35rem' }}>
                <label
                  htmlFor="ticket_category_select"
                  style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
                >
                  Categoría
                </label>
                <select
                  id="ticket_category_select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  disabled={creating || loadingCategories || categories.length === 0}
                  style={{
                    padding: '0.55rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-mid)',
                    backgroundColor: 'var(--bg-charcoal)',
                    color: 'var(--text-white)',
                    fontSize: '0.88rem',
                  }}
                >
                  {loadingCategories ? (
                    <option value="">Cargando categorías...</option>
                  ) : categories.length === 0 ? (
                    <option value="">Sin categorías disponibles</option>
                  ) : (
                    categories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </option>
                    ))
                  )}
                </select>
                {categoriesError && (
                  <span style={{ fontSize: '0.76rem', color: '#fca5a5' }}>{categoriesError}</span>
                )}
              </div>

              <div style={{ display: 'grid', gap: '0.35rem' }}>
                <label
                  htmlFor="ticket_priority"
                  style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
                >
                  Prioridad
                </label>
                <select
                  id="ticket_priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  disabled={creating}
                  style={{
                    padding: '0.55rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-mid)',
                    backgroundColor: 'var(--bg-charcoal)',
                    color: 'var(--text-white)',
                    fontSize: '0.88rem',
                  }}
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <label
                htmlFor="ticket_description"
                style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
              >
                Descripción (5 a 4000 caracteres)
              </label>
              <textarea
                id="ticket_description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe detalladamente lo ocurrido en el juego..."
                disabled={creating}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: 'var(--bg-charcoal)',
                  color: 'var(--text-white)',
                  fontSize: '0.88rem',
                  resize: 'vertical',
                }}
              />
            </div>

            {createError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--accent-red-soft)',
                  border: '1px solid var(--accent-red)',
                  color: '#ffd2d6',
                  fontSize: '0.83rem',
                }}
              >
                <ShieldAlert size={16} color="#ff2e3b" />
                <span>{createError}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                disabled={creating}
                style={{
                  padding: '0.55rem 0.9rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-mid)',
                  backgroundColor: 'var(--bg-charcoal)',
                  color: 'var(--text-silver)',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating || loadingCategories}
                style={{
                  padding: '0.55rem 1.1rem',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  backgroundColor: 'var(--accent-orange)',
                  color: 'var(--text-white)',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: creating || loadingCategories ? 'not-allowed' : 'pointer',
                }}
              >
                {creating ? 'Enviando...' : 'Enviar ticket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedTicketId !== null && (
        <div
          style={{
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--accent-orange)',
            borderRadius: 'var(--radius-md)',
            padding: '1.5rem',
            display: 'grid',
            gap: '1.1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.08rem', color: 'var(--text-white)' }}>
                {ticketDetail
                  ? `Detalle del Ticket // ${ticketDetail.ticket.code || `#${ticketDetail.ticket.id}`}`
                  : `Detalle del Ticket #${selectedTicketId}`}
              </h3>
              {ticketDetail && (
                <span
                  style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-steel)',
                    color: 'var(--accent-amber)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {ticketDetail.ticket.current_status}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={closeTicketDetail}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-silver)',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          </div>

          {loadingDetail ? (
            <div style={{ padding: '1.25rem', color: 'var(--text-dim)', fontSize: '0.88rem' }}>
              Cargando información del ticket...
            </div>
          ) : detailError && !ticketDetail ? (
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--accent-red-soft)',
                border: '1px solid var(--accent-red)',
                color: '#ffd2d6',
                fontSize: '0.85rem',
              }}
            >
              {detailError}
            </div>
          ) : (
            ticketDetail && (
              <>
                <div style={{ display: 'grid', gap: '0.4rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-white)' }}>
                    {ticketDetail.ticket.title}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>
                    Categoría: {ticketDetail.ticket.category_name || `#${ticketDetail.ticket.category_id}`} ·
                    Prioridad: {ticketDetail.ticket.priority} · Jugador:{' '}
                    {ticketDetail.ticket.player_code || 'N/A'} ({ticketDetail.ticket.player_status || 'N/A'}) ·
                    Asignado:{' '}
                    {getAssigneeLabel(
                      ticketDetail.ticket.assignee_id,
                      ticketDetail.ticket.assignee_name
                    )}
                  </div>
                  <p
                    style={{
                      margin: '0.4rem 0 0',
                      padding: '0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-charcoal)',
                      color: 'var(--text-silver)',
                      fontSize: '0.88rem',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {ticketDetail.ticket.description || 'Sin descripción.'}
                  </p>
                  {ticketDetail.ticket.final_resolution && (
                    <div
                      style={{
                        padding: '0.65rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'rgba(34, 197, 94, 0.08)',
                        border: '1px solid rgba(34, 197, 94, 0.35)',
                        color: '#bbf7d0',
                        fontSize: '0.84rem',
                      }}
                    >
                      <strong>Resolución final:</strong> {ticketDetail.ticket.final_resolution}
                    </div>
                  )}
                </div>

                {canUpdateStatusInDetail && (
                  <form
                    onSubmit={handleDetailStatusSubmit}
                    style={{
                      display: 'grid',
                      gap: '0.75rem',
                      padding: '1rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-charcoal)',
                      border: '1px solid var(--border-mid)',
                    }}
                  >
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-white)' }}>
                      Actualizar estado del ticket
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'grid', gap: '0.3rem' }}>
                        <label
                          htmlFor="detail_target_status"
                          style={{ fontSize: '0.78rem', color: 'var(--text-silver)' }}
                        >
                          Nuevo estado
                        </label>
                        <select
                          id="detail_target_status"
                          value={targetStaffStatus}
                          onChange={(e) =>
                            setTargetStaffStatus(e.target.value as StaffEditableStatus)
                          }
                          disabled={updatingStatus}
                          style={{
                            padding: '0.5rem 0.65rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-obsidian)',
                            color: 'var(--text-white)',
                            fontSize: '0.84rem',
                          }}
                        >
                          {STAFF_TARGET_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ display: 'grid', gap: '0.3rem' }}>
                        <label
                          htmlFor="detail_status_note"
                          style={{ fontSize: '0.78rem', color: 'var(--text-silver)' }}
                        >
                          Nota / motivo (mín. 3 caracteres)
                        </label>
                        <input
                          id="detail_status_note"
                          type="text"
                          value={statusNote}
                          onChange={(e) => setStatusNote(e.target.value)}
                          placeholder="Ej. Revisando logs del jugador"
                          disabled={updatingStatus}
                          style={{
                            padding: '0.5rem 0.65rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-obsidian)',
                            color: 'var(--text-white)',
                            fontSize: '0.84rem',
                          }}
                        />
                      </div>
                    </div>

                    {targetStaffStatus === 'RESOLVED' && (
                      <div style={{ display: 'grid', gap: '0.3rem' }}>
                        <label
                          htmlFor="detail_final_resolution"
                          style={{ fontSize: '0.78rem', color: 'var(--text-silver)' }}
                        >
                          Resolución final (obligatoria para RESOLVED, mín. 3 caracteres)
                        </label>
                        <input
                          id="detail_final_resolution"
                          type="text"
                          value={finalResolution}
                          onChange={(e) => setFinalResolution(e.target.value)}
                          placeholder="Ej. Recompensa entregada correctamente"
                          disabled={updatingStatus}
                          style={{
                            padding: '0.5rem 0.65rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-mid)',
                            backgroundColor: 'var(--bg-obsidian)',
                            color: 'var(--text-white)',
                            fontSize: '0.84rem',
                          }}
                        />
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        disabled={updatingStatus}
                        style={{
                          padding: '0.5rem 1rem',
                          borderRadius: 'var(--radius-sm)',
                          border: 'none',
                          backgroundColor: 'var(--accent-orange)',
                          color: 'var(--text-white)',
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          cursor: updatingStatus ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {updatingStatus ? 'Guardando...' : 'Guardar estado'}
                      </button>
                    </div>
                  </form>
                )}

                {canShowReopenButton && (
                  <form
                    onSubmit={handleReopenSubmit}
                    style={{
                      display: 'grid',
                      gap: '0.65rem',
                      padding: '1rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-charcoal)',
                      border: '1px solid var(--accent-amber)',
                    }}
                  >
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-amber)' }}>
                      Reabrir ticket (reaperturas usadas: {ticketDetail.ticket.reopen_count ?? 0}/3)
                    </div>
                    <input
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Motivo para reabrir el ticket (mín. 3 caracteres)..."
                      disabled={reopening}
                      style={{
                        padding: '0.5rem 0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-mid)',
                        backgroundColor: 'var(--bg-obsidian)',
                        color: 'var(--text-white)',
                        fontSize: '0.84rem',
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        disabled={reopening}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.5rem 1rem',
                          borderRadius: 'var(--radius-sm)',
                          border: 'none',
                          backgroundColor: 'var(--accent-amber)',
                          color: '#111',
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          cursor: reopening ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <RotateCcw size={14} />
                        {reopening ? 'Reabriendo...' : 'Reabrir ticket'}
                      </button>
                    </div>
                  </form>
                )}

                {detailError && (
                  <div
                    style={{
                      padding: '0.7rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--accent-red-soft)',
                      border: '1px solid var(--accent-red)',
                      color: '#ffd2d6',
                      fontSize: '0.83rem',
                    }}
                  >
                    {detailError}
                  </div>
                )}

                <div style={{ display: 'grid', gap: '0.45rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-silver)' }}>
                    Historial ({ticketDetail.history.length})
                  </div>
                  {ticketDetail.history.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)' }}>
                      Sin movimientos registrados.
                    </div>
                  ) : (
                    ticketDetail.history.map((h) => (
                      <div
                        key={h.id}
                        style={{
                          padding: '0.55rem 0.75rem',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: 'var(--bg-charcoal)',
                          border: '1px solid var(--border-dark)',
                          fontSize: '0.8rem',
                          color: 'var(--text-silver)',
                        }}
                      >
                        <strong>{h.actor_name}</strong> ({h.actor_role}) · {h.event_type}
                        {h.previous_status || h.new_status
                          ? ` [${h.previous_status || '—'} → ${h.new_status}]`
                          : ''}
                        : {h.reason_or_note}
                      </div>
                    ))
                  )}
                </div>
              </>
            )
          )}
        </div>
      )}

      {infoMsg && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'rgba(34, 197, 94, 0.12)',
            border: '1px solid #22c55e',
            color: '#bbf7d0',
            fontSize: '0.85rem',
          }}
        >
          {infoMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--accent-red-soft)',
            border: '1px solid var(--accent-red)',
            color: '#ffd2d6',
            fontSize: '0.86rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gap: '0.55rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-white)' }}>
          Open ({openTickets.length})
        </h3>
        <div
          style={{
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--border-mid)',
            borderRadius: 'var(--radius-md)',
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.88rem',
                textAlign: 'left',
              }}
            >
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
                  <th style={{ padding: '0.85rem 1rem' }}>Título / Categoría</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Jugador</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Asignado</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Estado</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {renderTicketRows(openTickets, 'No hay tickets en Open.')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '0.55rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-silver)' }}>
          Finished ({finishedTickets.length})
        </h3>
        <div
          style={{
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--border-dark)',
            borderRadius: 'var(--radius-md)',
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.88rem',
                textAlign: 'left',
              }}
            >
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
                  <th style={{ padding: '0.85rem 1rem' }}>Título / Categoría</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Jugador</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Asignado</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Estado</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {renderTicketRows(finishedTickets, 'No hay tickets en Finished.')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};