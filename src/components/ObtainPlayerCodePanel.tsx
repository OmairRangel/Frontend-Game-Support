import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, KeyRound, ShieldAlert, Trash2, User } from 'lucide-react';
import { verifyPlayerCredentials, type VerifiedPlayerCode } from '../api/players';

interface ObtainPlayerCodePanelProps {
  verifiedPlayer: VerifiedPlayerCode | null;
  onPlayerVerified: (player: VerifiedPlayerCode | null) => void;
  onProceedToTickets?: () => void;
}

export const ObtainPlayerCodePanel: React.FC<ObtainPlayerCodePanelProps> = ({
  verifiedPlayer,
  onPlayerVerified,
  onProceedToTickets,
}) => {
  const [gameUsername, setGameUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCopied(false);

    if (!gameUsername.trim() || !password) {
      setErrorMsg('Ingresa tu usuario del juego y tu contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyPlayerCredentials({
        game_username: gameUsername,
        password,
      });
      onPlayerVerified(result);
      setPassword('');
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { detail?: string } } };
      const status = axiosErr?.response?.status;
      const detail = axiosErr?.response?.data?.detail;

      if (status === 429) {
        setErrorMsg(detail || 'Demasiados intentos fallidos. Espera unos minutos.');
      } else if (status === 401) {
        setErrorMsg(
          detail || 'Credenciales del jugador inválidas. Verifica game_username y contraseña.'
        );
      } else {
        setErrorMsg(detail || 'No se pudo verificar tu cuenta de jugador.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPlayerCode = async () => {
    if (!verifiedPlayer?.player_code) return;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(verifiedPlayer.player_code);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = verifiedPlayer.player_code;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('No se pudo copiar el Player Code al portapapeles.');
    }
  };

  const handleClearCredentials = () => {
    setCopied(false);
    onPlayerVerified(null);
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-obsidian)',
        border: '1px solid var(--border-mid)',
        borderRadius: 'var(--radius-md)',
        padding: '1.5rem',
        display: 'grid',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <KeyRound size={20} color="var(--accent-orange)" />
        <h3 style={{ margin: 0, color: 'var(--text-white)', fontSize: '1.1rem' }}>
          Obtener Player Code (Verificación de Cuenta de Juego)
        </h3>
      </div>

      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-silver)', lineHeight: 1.5 }}>
        Valida tus credenciales del juego para consultar tu <strong>player_code</strong> y tu{' '}
        <strong>@nickname</strong>. Este código será necesario para crear tus tickets.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.85rem', maxWidth: '460px' }}>
        <div style={{ display: 'grid', gap: '0.35rem' }}>
          <label
            htmlFor="game_username"
            style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
          >
            Game Username
          </label>
          <div style={{ position: 'relative' }}>
            <User
              size={15}
              color="var(--text-dim)"
              style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              id="game_username"
              type="text"
              value={gameUsername}
              onChange={(e) => setGameUsername(e.target.value)}
              placeholder="Ej. jugador_demo"
              disabled={submitting}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem 0.55rem 2.2rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-mid)',
                backgroundColor: 'var(--bg-charcoal)',
                color: 'var(--text-white)',
                fontSize: '0.88rem',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gap: '0.35rem' }}>
          <label
            htmlFor="game_password"
            style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-silver)' }}
          >
            Contraseña en el Juego
          </label>
          <input
            id="game_password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            disabled={submitting}
            style={{
              width: '100%',
              padding: '0.55rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-mid)',
              backgroundColor: 'var(--bg-charcoal)',
              color: 'var(--text-white)',
              fontSize: '0.88rem',
            }}
          />
        </div>

        {errorMsg && (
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
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: '0.6rem 1rem',
            borderRadius: 'var(--radius-sm)',
            border: 'none',
            backgroundColor: 'var(--accent-orange)',
            color: 'var(--text-white)',
            fontWeight: 700,
            fontSize: '0.88rem',
            cursor: submitting ? 'not-allowed' : 'pointer',
            width: 'fit-content',
          }}
        >
          {submitting ? 'Verificando...' : 'Obtain Your Player Code'}
        </button>
      </form>

      {verifiedPlayer && (
        <div style={{ display: 'grid', gap: '0.65rem', marginTop: '0.35rem' }}>
          <div
            style={{
              padding: '0.95rem 1.1rem',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'rgba(34, 197, 94, 0.1)',
              border: '1px solid #22c55e',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  color: '#4ade80',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                }}
              >
                <CheckCircle2 size={16} />
                Jugador verificado
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.86rem',
                  color: 'var(--text-white)',
                }}
              >
                <span>
                  Player Code:{' '}
                  <strong style={{ color: 'var(--accent-orange)' }}>
                    {verifiedPlayer.player_code}
                  </strong>
                </span>

                <button
                  type="button"
                  onClick={handleCopyPlayerCode}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.25rem 0.55rem',
                    borderRadius: 'var(--radius-sm)',
                    border: copied ? '1px solid #22c55e' : '1px solid var(--border-mid)',
                    backgroundColor: copied ? 'rgba(34, 197, 94, 0.18)' : 'var(--bg-charcoal)',
                    color: copied ? '#4ade80' : 'var(--text-white)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? 'copiado' : 'Copiar Player Code'}
                </button>

                <span>
                  · Nickname:{' '}
                  <strong style={{ color: 'var(--accent-amber)' }}>{verifiedPlayer.nickname}</strong>
                </span>
              </div>
            </div>

            {onProceedToTickets && (
              <button
                type="button"
                onClick={onProceedToTickets}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--accent-amber)',
                  backgroundColor: 'var(--accent-amber-soft)',
                  color: 'var(--accent-amber)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Ir a Tickets
              </button>
            )}
          </div>

          <div>
            <button
              type="button"
              onClick={handleClearCredentials}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--accent-red)',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={14} />
              quitar credenciales
            </button>
          </div>
        </div>
      )}
    </div>
  );
};