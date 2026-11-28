import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Flame, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, notice, clearNotice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch {
      // El aviso queda controlado por AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '1.5rem',
        backgroundImage:
          'linear-gradient(135deg, rgba(225, 29, 42, 0.08) 0%, rgba(255, 90, 31, 0.05) 45%, rgba(9, 9, 11, 0.92) 100%)',
      }}
    >
      <section
        aria-labelledby="login-title"
        style={{
          width: '100%',
          maxWidth: '430px',
          backgroundColor: 'var(--bg-obsidian)',
          border: '1px solid var(--border-mid)',
          borderTop: '4px solid var(--accent-orange)',
          borderRadius: 'var(--radius-md)',
          padding: '2rem',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.28rem 0.65rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-steel)',
            border: '1px solid var(--border-dark)',
            color: 'var(--accent-amber)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: '0.9rem',
          }}
        >
          <Flame size={14} color="#ffb800" aria-hidden="true" />
          <span>GAME OPS // SUPPORT DESK</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.4rem' }}>
          <Lock size={21} color="#ff5a1f" aria-hidden="true" />
          <h1
            id="login-title"
            style={{
              margin: 0,
              fontSize: '1.5rem',
              fontWeight: 800,
              color: 'var(--text-white)',
              letterSpacing: '-0.02em',
            }}
          >
            Acceso al Centro de Soporte
          </h1>
        </div>

        <p style={{ margin: '0 0 1.45rem', color: 'var(--text-silver)', fontSize: '0.92rem', lineHeight: 1.45 }}>
          Ingresa tus credenciales para gestionar tickets, apelaciones, jugadores y operaciones.
        </p>

        {notice && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '0.75rem',
              padding: '0.9rem 1rem',
              borderRadius: 'var(--radius-sm)',
              marginBottom: '1.35rem',
              fontSize: '0.88rem',
              backgroundColor:
                notice.type === 'error' ? 'var(--accent-red-soft)' : 'var(--accent-amber-soft)',
              backgroundImage: notice.type === 'warning' ? 'var(--pattern-hazard)' : 'none',
              border: `1px solid ${
                notice.type === 'error' ? 'var(--accent-red)' : 'var(--accent-amber)'
              }`,
              color: notice.type === 'error' ? '#ffd2d6' : 'var(--bg-paper-pure)',
            }}
          >
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
              {notice.type === 'error' ? (
                <ShieldAlert
                  size={18}
                  color="#ff2e3b"
                  style={{ flexShrink: 0, marginTop: 1 }}
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  size={18}
                  color="#ffb800"
                  style={{ flexShrink: 0, marginTop: 1 }}
                  aria-hidden="true"
                />
              )}
              <span style={{ fontWeight: 500 }}>{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={clearNotice}
              aria-label="Cerrar aviso"
              style={{
                background: 'rgba(9, 9, 11, 0.45)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: '4px',
                color: 'var(--text-white)',
                cursor: 'pointer',
                fontSize: '0.9rem',
                lineHeight: 1,
                padding: '0.2rem 0.45rem',
              }}
            >
              ×
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1.05rem' }}>
          <div style={{ display: 'grid', gap: '0.42rem' }}>
            <label
              htmlFor="email"
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--text-silver)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@support.com"
              style={{
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-mid)',
                backgroundColor: 'var(--bg-charcoal)',
                color: 'var(--text-white)',
                fontSize: '0.95rem',
              }}
            />
          </div>

          <div style={{ display: 'grid', gap: '0.42rem' }}>
            <label
              htmlFor="password"
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--text-silver)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              style={{
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-mid)',
                backgroundColor: 'var(--bg-charcoal)',
                color: 'var(--text-white)',
                fontSize: '0.95rem',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              marginTop: '0.4rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem',
              padding: '0.8rem 1rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid transparent',
              background: submitting
                ? 'var(--bg-steel)'
                : 'linear-gradient(90deg, var(--accent-red) 0%, var(--accent-orange) 65%, var(--accent-amber) 100%)',
              color: submitting ? 'var(--text-dim)' : '#09090b',
              fontWeight: 800,
              fontSize: '0.96rem',
              letterSpacing: '0.02em',
              cursor: submitting ? 'not-allowed' : 'pointer',
            }}
          >
            <LogIn size={18} aria-hidden="true" />
            {submitting ? 'Conectando...' : 'Entrar al Panel'}
          </button>
        </form>

        <div
          style={{
            marginTop: '1.4rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-dark)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.76rem',
            color: 'var(--text-dim)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <span>ROLES: OWNER · ADMIN · HELPER · CUSTOMER</span>
          <span style={{ color: 'var(--accent-orange)' }}>LIVE DB</span>
        </div>
      </section>
    </main>
  );
};