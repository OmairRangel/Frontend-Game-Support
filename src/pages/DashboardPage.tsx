import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  LifeBuoy,
  LogOut,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { UserManagementModule } from '../components/UserManagementModule';
import { TicketManagementModule } from '../components/TicketManagementModule';
import { ObtainPlayerCodePanel } from '../components/ObtainPlayerCodePanel';
import type { VerifiedPlayerCode } from '../api/players';
import { ROLE_RULES } from '../types/tickets';

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const role = user?.role || 'CUSTOMER';

  const canSeeUserModule = role === 'OWNER' || role === 'ADMIN';
  const canSeeTicketModule = role !== 'OWNER';

  const [activeTab, setActiveTab] = useState<'welcome' | 'users' | 'tickets'>('welcome');
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [verifiedPlayer, setVerifiedPlayer] = useState<VerifiedPlayerCode | null>(null);

  useEffect(() => {
    if (activeTab === 'users' && !canSeeUserModule) {
      setActiveTab('welcome');
    }
    if (activeTab === 'tickets' && !canSeeTicketModule) {
      setActiveTab('welcome');
    }
  }, [activeTab, canSeeUserModule, canSeeTicketModule]);

  const handleLogout = () => {
    setVerifiedPlayer(null);
    logout();
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '1.5rem',
        maxWidth: '1240px',
        margin: '0 auto',
      }}
    >
      <div>
        {/* Encabezado Superior */}
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '1.25rem 1.5rem',
            backgroundColor: 'var(--bg-obsidian)',
            border: '1px solid var(--border-mid)',
            borderLeft: '4px solid var(--accent-orange)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-steel)',
                border: '1px solid var(--border-dark)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <ShieldCheck size={22} color="#ff5a1f" />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h1
                  style={{
                    margin: 0,
                    fontSize: '1.2rem',
                    fontWeight: 800,
                    color: 'var(--text-white)',
                  }}
                >
                  GAME SUPPORT // COMMAND CENTER
                </h1>
                <span
                  style={{
                    padding: '0.18rem 0.55rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--accent-amber-soft)',
                    border: '1px solid var(--accent-amber)',
                    color: 'var(--accent-amber)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  {role}
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-silver)' }}>
                {user?.email}
                {role === 'CUSTOMER' && verifiedPlayer
                  ? ` · Player: ${verifiedPlayer.nickname} (${verifiedPlayer.player_code})`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 0.95rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--accent-red)',
              backgroundColor: 'var(--accent-red-soft)',
              color: 'var(--text-white)',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            <LogOut size={15} color="#ff2e3b" />
            Cerrar sesión
          </button>
        </header>

        {/* Menú de Navegación Dinámico */}
        <nav
          style={{
            display: 'flex',
            gap: '0.5rem',
            marginBottom: '1.25rem',
            borderBottom: '1px solid var(--border-dark)',
            paddingBottom: '0.5rem',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('welcome')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius-sm)',
              border: activeTab === 'welcome' ? '1px solid var(--accent-orange)' : '1px solid transparent',
              backgroundColor: activeTab === 'welcome' ? 'var(--bg-steel)' : 'transparent',
              color: activeTab === 'welcome' ? 'var(--text-white)' : 'var(--text-silver)',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            Inicio // Panel Rol
          </button>

          {canSeeUserModule && (
            <button
              type="button"
              onClick={() => setActiveTab('users')}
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
              Gestión de Usuarios
            </button>
          )}

          {canSeeTicketModule && (
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1rem',
                borderRadius: 'var(--radius-sm)',
                border: activeTab === 'tickets' ? '1px solid var(--accent-orange)' : '1px solid transparent',
                backgroundColor: activeTab === 'tickets' ? 'var(--bg-steel)' : 'transparent',
                color: activeTab === 'tickets' ? 'var(--text-white)' : 'var(--text-silver)',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <LifeBuoy size={16} color={activeTab === 'tickets' ? '#ff5a1f' : 'currentColor'} />
              Bandeja de Tickets
            </button>
          )}
        </nav>

        {/* Vista: Pantalla de Bienvenida Principal por Rol */}
        {activeTab === 'welcome' && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <div
              style={{
                backgroundColor: 'var(--bg-obsidian)',
                border: '1px solid var(--border-mid)',
                borderRadius: 'var(--radius-md)',
                padding: '2rem',
                display: 'grid',
                gap: '1.25rem',
              }}
            >
              <h2 style={{ margin: 0, color: 'var(--text-white)', fontSize: '1.4rem' }}>
                Bienvenido al Portal de Soporte, {role}
              </h2>

              {role === 'CUSTOMER' && (
                <p style={{ color: 'var(--text-silver)', lineHeight: '1.6', margin: 0 }}>
                  Gracias por conectarte al Centro de Ayuda. Primero verifica tu cuenta del juego para obtener tu{' '}
                  <code>player_code</code> y luego pasa a crear tus tickets.
                </p>
              )}

              {role === 'HELPER' && (
                <p style={{ color: 'var(--text-silver)', lineHeight: '1.6', margin: 0 }}>
                  Modo Atención Operativa Activo. Revisa la pestaña de tickets para atender casos asignados y verificar sanciones sobre entidades de jugadores.
                </p>
              )}

              {(role === 'ADMIN' || role === 'OWNER') && (
                <p style={{ color: 'var(--text-silver)', lineHeight: '1.6', margin: 0 }}>
                  Consola de Administración y Control Jerárquico. Tienes acceso para monitorear cuentas y gestionar la suspensión de usuarios según tu jerarquía.
                </p>
              )}
            </div>

            {role === 'CUSTOMER' && (
              <ObtainPlayerCodePanel
                verifiedPlayer={verifiedPlayer}
                onPlayerVerified={(player) => setVerifiedPlayer(player)}
                onProceedToTickets={() => setActiveTab('tickets')}
              />
            )}
          </div>
        )}

        {/* Vista: Módulo de Usuarios */}
        {activeTab === 'users' && canSeeUserModule && <UserManagementModule />}

        {/* Vista: Módulo de Tickets */}
        {activeTab === 'tickets' && canSeeTicketModule && <TicketManagementModule />}
      </div>

      {/* Footer con Hipervínculo para desplegar las Reglas del Sistema */}
      <footer
        style={{
          marginTop: '2rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--border-dark)',
          textAlign: 'center',
        }}
      >
        <button
          type="button"
          onClick={() => setShowRulesModal(true)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--accent-orange)',
            textDecoration: 'underline',
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontWeight: 600,
          }}
        >
          <BookOpen size={14} />
          Ver directrices y reglas obligatorias para el rol ({role})
        </button>
      </footer>

      {/* Modal / Banner de Reglas Incumplibles */}
      {showRulesModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-obsidian)',
              border: '1px solid var(--accent-orange)',
              borderRadius: 'var(--radius-md)',
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, color: 'var(--text-white)', fontSize: '1.1rem' }}>
                Directrices del Sistema // Rol: {role}
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-silver)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: '0.85rem', marginBottom: '1.25rem' }}>
              {(ROLE_RULES[role] || ROLE_RULES.CUSTOMER).map((rule, idx) => (
                <div
                  key={idx}
                  style={{
                    backgroundColor: 'var(--bg-charcoal)',
                    padding: '0.85rem',
                    borderRadius: 'var(--radius-sm)',
                    borderLeft: '3px solid var(--accent-orange)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--text-white)', fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                    {rule.title}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-silver)' }}>{rule.description}</div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              style={{
                width: '100%',
                padding: '0.6rem',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                backgroundColor: 'var(--accent-orange)',
                color: 'var(--text-white)',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  );
};