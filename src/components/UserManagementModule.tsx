import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Gamepad2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { getUsers, getPlayers, toggleUserStatus, updatePlayerStatus } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import type { PlayerAccount, PlayerStatus, UserAccount } from '../types/users';

const PLAYER_STATUSES: PlayerStatus[] = ['ACTIVE', 'IN_REST', 'BLOCKED', 'SUSPENDED'];

function getPlayerBadgeStyle(status: PlayerStatus): {
  bg: string;
  border: string;
  color: string;
} {
  switch (status) {
    case 'ACTIVE':
      return {
        bg: 'rgba(34, 197, 94, 0.12)',
        border: '#22c55e',
        color: '#4ade80',
      };
    case 'IN_REST':
      return {
        bg: 'var(--accent-amber-soft)',
        border: 'var(--accent-amber)',
        color: 'var(--accent-amber)',
      };
    case 'BLOCKED':
      return {
        bg: 'rgba(255, 90, 31, 0.16)',
        border: 'var(--accent-orange)',
        color: '#ff8a5b',
      };
    case 'SUSPENDED':
    default:
      return {
        bg: 'var(--accent-red-soft)',
        border: 'var(--accent-red)',
        color: '#ffd2d6',
      };
  }
}

export const UserManagementModule: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'players'>('users');

  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [playersList, setPlayersList] = useState<PlayerAccount[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [playerActionCode, setPlayerActionCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const canManagePlayers =
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'HELPER' ||
    currentUser?.role === 'OWNER';

  const loadData = useCallback(async () => {
    if (!currentUser || currentUser.role === 'CUSTOMER') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [usersResult, playersResult] = await Promise.allSettled([
        getUsers(),
        getPlayers(),
      ]);

      if (usersResult.status === 'fulfilled') {
        setUsersList(Array.isArray(usersResult.value) ? usersResult.value : []);
      } else {
        setUsersList([]);
        const reason = usersResult.reason as {
          response?: { data?: { detail?: string } };
          message?: string;
        };
        setErrorMsg(
          reason?.response?.data?.detail ||
            reason?.message ||
            'No se pudo obtener la lista de usuarios desde /users.'
        );
      }

      if (playersResult.status === 'fulfilled') {
        setPlayersList(Array.isArray(playersResult.value) ? playersResult.value : []);
      } else {
        setPlayersList([]);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtrar usuarios según la jerarquía de roles
  const visibleUsers = useMemo(() => {
    if (!currentUser || !Array.isArray(usersList)) return [];

    return usersList.filter((u) => {
      if (!u || typeof u !== 'object') return false;

      if (currentUser.role === 'ADMIN' && (u.role === 'OWNER' || u.role === 'ADMIN')) {
        return false;
      }
      if (currentUser.role === 'HELPER' && u.role !== 'CUSTOMER') {
        return false;
      }

      const emailMatch = (u.email || '').toLowerCase().includes(searchQuery.toLowerCase());
      const roleMatch = roleFilter === 'ALL' || u.role === roleFilter;
      const statusMatch = statusFilter === 'ALL' || u.account_status === statusFilter;

      return emailMatch && roleMatch && statusMatch;
    });
  }, [usersList, currentUser, searchQuery, roleFilter, statusFilter]);

  // Filtrar jugadores por player_code, nickname, game_username y player_status
  const visiblePlayers = useMemo(() => {
    if (!Array.isArray(playersList)) return [];

    return playersList.filter((p) => {
      if (!p || typeof p !== 'object') return false;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (p.player_code || '').toLowerCase().includes(q) ||
        (p.nickname || '').toLowerCase().includes(q) ||
        (p.game_username || '').toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'ALL' || p.player_status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [playersList, searchQuery, statusFilter]);

  const handleToggleStatus = async (userToUpdate: UserAccount) => {
    const nextStatus = userToUpdate.account_status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    if (
      !confirm(
        `¿Seguro que deseas cambiar el estado de ${userToUpdate.email} a ${nextStatus}?`
      )
    ) {
      return;
    }

    setActionLoadingId(userToUpdate.id);
    try {
      const updated = await toggleUserStatus(userToUpdate.id, nextStatus);
      setUsersList((prev) =>
        (Array.isArray(prev) ? prev : []).map((u) => (u.id === updated.id ? updated : u))
      );
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      alert(axiosErr?.response?.data?.detail || 'No tienes permisos para alterar este usuario.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePlayerStatusChange = async (
    player: PlayerAccount,
    nextStatus: PlayerStatus
  ) => {
    if (!canManagePlayers || player.player_status === nextStatus) return;

    let reason: string | null = null;
    if (nextStatus !== 'ACTIVE') {
      const inputReason = prompt(
        `Motivo para cambiar a ${nextStatus} al jugador ${player.nickname || player.game_username} (${player.player_code}):`,
        player.status_reason || `Estado cambiado a ${nextStatus} desde soporte`
      );
      if (inputReason === null) return;
      reason = inputReason.trim() || `Estado cambiado a ${nextStatus} desde soporte`;
    } else {
      if (
        !confirm(
          `¿Seguro que deseas restaurar el estado a ACTIVE para ${player.nickname || player.game_username} (${player.player_code})?`
        )
      ) {
        return;
      }
      reason = null;
    }

    setPlayerActionCode(player.player_code);
    try {
      const updated = await updatePlayerStatus(player.player_code, {
        player_status: nextStatus,
        status_reason: reason,
      });

      setPlayersList((prev) =>
        (Array.isArray(prev) ? prev : []).map((item) =>
          item.player_code === player.player_code
            ? {
                ...item,
                ...updated,
                player_code: player.player_code,
                nickname: updated.nickname || item.nickname,
                game_username: updated.game_username || item.game_username,
                player_status: updated.player_status || nextStatus,
                status_reason:
                  updated.status_reason !== undefined ? updated.status_reason : reason,
              }
            : item
        )
      );
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { detail?: string } } };
      const status = axiosErr?.response?.status;
      if (status === 404 || status === 405) {
        alert(
          'El backend aún no tiene la ruta PATCH /players/{player_code}/status implementada en app/players.py.'
        );
      } else {
        alert(
          axiosErr?.response?.data?.detail ||
            'No se pudo actualizar el estado del jugador.'
        );
      }
    } finally {
      setPlayerActionCode(null);
    }
  };

  if (currentUser?.role === 'CUSTOMER') {
    return (
      <div
        style={{
          padding: '2rem',
          backgroundColor: 'var(--bg-obsidian)',
          border: '1px solid var(--border-mid)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--text-silver)',
          textAlign: 'center',
        }}
      >
        <ShieldAlert size={36} color="#ff2e3b" style={{ marginBottom: '0.5rem' }} />
        <h3>Acceso Restringido</h3>
        <p>Tu rol (CUSTOMER) no tiene permisos para acceder a la gestión de usuarios del sistema.</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Selector de Pestañas (Tabs) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid var(--border-dark)',
          paddingBottom: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('users');
              setStatusFilter('ALL');
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius-sm)',
              border: activeTab === 'users' ? '1px solid var(--accent-orange)' : '1px solid transparent',
              backgroundColor: activeTab === 'users' ? 'var(--bg-steel)' : 'transparent',
              color: activeTab === 'users' ? 'var(--text-white)' : 'var(--text-silver)',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            <Users size={16} color={activeTab === 'users' ? '#ff5a1f' : 'currentColor'} />
            Usuarios del Sistema ({visibleUsers.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('players');
              setStatusFilter('ALL');
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius-sm)',
              border: activeTab === 'players' ? '1px solid var(--accent-orange)' : '1px solid transparent',
              backgroundColor: activeTab === 'players' ? 'var(--bg-steel)' : 'transparent',
              color: activeTab === 'players' ? 'var(--text-white)' : 'var(--text-silver)',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            <Gamepad2 size={16} color={activeTab === 'players' ? '#ff5a1f' : 'currentColor'} />
            Entidades Jugadores ({visiblePlayers.length})
          </button>
        </div>

        <button
          type="button"
          onClick={loadData}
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
          <RefreshCw size={14} />
          Actualizar Lista
        </button>
      </div>

      {/* Controles de Búsqueda y Filtros */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          backgroundColor: 'var(--bg-obsidian)',
          padding: '0.85rem 1rem',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border-dark)',
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={16}
            color="var(--text-dim)"
            style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            placeholder={
              activeTab === 'users'
                ? 'Buscar por correo electrónico...'
                : 'Buscar por Player Code, @nickname o Game Username...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '0.5rem 0.75rem 0.5rem 2.3rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.85rem',
            }}
          />
        </div>

        {activeTab === 'users' && (
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.85rem',
            }}
          >
            <option value="ALL">Todos los roles</option>
            {currentUser?.role === 'OWNER' && <option value="ADMIN">ADMIN</option>}
            <option value="HELPER">HELPER</option>
            <option value="CUSTOMER">CUSTOMER</option>
          </select>
        )}

        {activeTab === 'users' ? (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.85rem',
            }}
          >
            <option value="ALL">Todos los estados</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
        ) : (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.85rem',
            }}
          >
            <option value="ALL">Todos los estados</option>
            {PLAYER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        )}
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--accent-red-soft)',
            border: '1px solid var(--accent-red)',
            color: '#ffd2d6',
            fontSize: '0.85rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* DataTable: TABLA DE USUARIOS */}
      {activeTab === 'users' && (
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
                    letterSpacing: '0.05em',
                  }}
                >
                  <th style={{ padding: '0.85rem 1rem' }}>ID</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Usuario / Email</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Rol</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Estado Cuenta</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
                      Cargando registros de usuarios...
                    </td>
                  </tr>
                ) : visibleUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}>
                      No se encontraron usuarios bajo los criterios o jerarquía de tu rol ({currentUser?.role}).
                    </td>
                  </tr>
                ) : (
                  visibleUsers.map((u) => {
                    const isSuspended = u.account_status === 'SUSPENDED';
                    const canModify =
                      (currentUser?.role === 'OWNER' && u.role !== 'OWNER') ||
                      (currentUser?.role === 'ADMIN' && (u.role === 'HELPER' || u.role === 'CUSTOMER'));

                    return (
                      <tr
                        key={u.id}
                        style={{
                          borderBottom: '1px solid var(--border-dark)',
                          backgroundColor: isSuspended ? 'rgba(225, 29, 42, 0.05)' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
                          #{u.id}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: 'var(--text-white)' }}>
                          {u.email}
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <span
                            style={{
                              padding: '0.15rem 0.5rem',
                              borderRadius: 'var(--radius-sm)',
                              backgroundColor: 'var(--bg-steel)',
                              border: '1px solid var(--border-mid)',
                              color: u.role === 'OWNER' ? '#ff5a1f' : u.role === 'ADMIN' ? '#ffb800' : 'var(--text-silver)',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              fontFamily: 'var(--font-mono)',
                            }}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.55rem',
                              borderRadius: 'var(--radius-sm)',
                              backgroundColor: isSuspended ? 'var(--accent-red-soft)' : 'rgba(34, 197, 94, 0.12)',
                              border: `1px solid ${isSuspended ? 'var(--accent-red)' : '#22c55e'}`,
                              color: isSuspended ? '#ffd2d6' : '#4ade80',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                            }}
                          >
                            {isSuspended ? <UserX size={13} /> : <UserCheck size={13} />}
                            {u.account_status}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                          {canModify ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              disabled={actionLoadingId === u.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.4rem 0.75rem',
                                borderRadius: 'var(--radius-sm)',
                                border: `1px solid ${isSuspended ? 'var(--accent-amber)' : 'var(--accent-red)'}`,
                                backgroundColor: isSuspended ? 'var(--accent-amber-soft)' : 'var(--accent-red-soft)',
                                color: 'var(--text-white)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: actionLoadingId === u.id ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {isSuspended ? (
                                <>
                                  <CheckCircle2 size={13} color="#ffb800" /> Reactivar
                                </>
                              ) : (
                                <>
                                  <AlertOctagon size={13} color="#ff2e3b" /> Suspender
                                </>
                              )}
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                              Protegido
                            </span>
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
      )}

      {/* DataTable: TABLA SEPARADA DE PLAYERS */}
      {activeTab === 'players' && (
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
                    letterSpacing: '0.05em',
                  }}
                >
                  <th style={{ padding: '0.85rem 1rem' }}>Player Code</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Nickname</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Game Username</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Estado</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Motivo</th>
                  {canManagePlayers && (
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Cambiar Estado</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={canManagePlayers ? 6 : 5}
                      style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}
                    >
                      Cargando lista de jugadores...
                    </td>
                  </tr>
                ) : visiblePlayers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManagePlayers ? 6 : 5}
                      style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)' }}
                    >
                      No se encontraron entidades de jugadores registradas.
                    </td>
                  </tr>
                ) : (
                  visiblePlayers.map((p) => {
                    const badge = getPlayerBadgeStyle(p.player_status);
                    const isBusy = playerActionCode === p.player_code;

                    return (
                      <tr
                        key={p.player_code}
                        style={{
                          borderBottom: '1px solid var(--border-dark)',
                          backgroundColor:
                            p.player_status === 'SUSPENDED' || p.player_status === 'BLOCKED'
                              ? 'rgba(225, 29, 42, 0.05)'
                              : 'transparent',
                        }}
                      >
                        <td
                          style={{
                            padding: '0.85rem 1rem',
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                            color: 'var(--accent-orange)',
                          }}
                        >
                          {p.player_code}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: 'var(--accent-amber)' }}>
                          {p.nickname}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: 'var(--text-white)' }}>
                          {p.game_username}
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <span
                            style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: 'var(--radius-sm)',
                              backgroundColor: badge.bg,
                              border: `1px solid ${badge.border}`,
                              color: badge.color,
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              fontFamily: 'var(--font-mono)',
                            }}
                          >
                            {p.player_status}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', fontSize: '0.82rem', color: 'var(--text-silver)' }}>
                          {p.status_reason || 'Sin motivo registrado'}
                        </td>
                        {canManagePlayers && (
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <select
                              aria-label={`Estado de ${p.game_username}`}
                              disabled={isBusy}
                              value={p.player_status}
                              onChange={(e) =>
                                handlePlayerStatusChange(p, e.target.value as PlayerStatus)
                              }
                              style={{
                                padding: '0.38rem 0.65rem',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid var(--border-mid)',
                                backgroundColor: 'var(--bg-charcoal)',
                                color: 'var(--text-white)',
                                fontSize: '0.8rem',
                                fontWeight: 600,
                                cursor: isBusy ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {PLAYER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};