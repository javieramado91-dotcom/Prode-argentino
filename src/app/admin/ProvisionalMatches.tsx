'use client';

import { useActionState } from 'react';
import { addProvisionalMatch, deleteProvisionalMatch, type ProvisionalState } from './actions';
import ConfirmSubmit from '@/components/ConfirmSubmit/ConfirmSubmit';
import { fechaCompleta } from '@/lib/fecha';

export type ProvisionalRow = {
  id: string;
  home_team: string;
  away_team: string;
  match_date: string;
  label: string;
};

const field: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.7rem',
  borderRadius: 10,
  border: '1px solid rgba(148,163,184,0.25)',
  background: 'var(--color-bg-inset)',
  color: 'var(--color-text-main)',
  fontFamily: 'inherit',
  fontSize: '0.92rem',
};
const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  color: 'var(--color-text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: 4,
};

// Carga de cruces de playoffs antes de que ESPN los publique. Cuando ESPN los
// publica, el sync los engancha solo (y desde ahí horario y resultado vienen de ESPN).
export default function ProvisionalMatches({
  options,
  teams,
  provisionals,
}: {
  options: { key: string; name: string }[];
  teams: string[];
  provisionals: ProvisionalRow[];
}) {
  const [state, formAction, pending] = useActionState<ProvisionalState, FormData>(addProvisionalMatch, null);

  return (
    <section className="glass-panel animate-fade-in" style={{ padding: '1.5rem', marginTop: '1.25rem' }}>
      <h2 style={{ fontSize: '1.25rem', marginBottom: '0.35rem' }}>🗓️ Cruces de playoffs que ESPN todavía no publicó</h2>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: '1.1rem', fontSize: '0.88rem', lineHeight: 1.45 }}>
        Cargalos para que se pueda pronosticar antes. Cuando ESPN publique el partido, se engancha solo y se conservan los
        pronósticos. Usá el <strong>día y la hora oficiales</strong> (hora argentina): los pronósticos se cierran a esa hora.
      </p>

      {options.length === 0 ? (
        <p style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: '1rem 0' }}>
          No hay una instancia de playoffs para completar.
        </p>
      ) : (
        <form action={formAction} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <label>
            <span style={labelStyle}>Instancia</span>
            <select name="stage" required style={field} defaultValue={options[0].key}>
              {options.map((o) => (
                <option key={o.key} value={o.key}>{o.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span style={labelStyle}>Local</span>
            <select name="home" required style={field} defaultValue="">
              <option value="" disabled>Elegí…</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>
            <span style={labelStyle}>Visitante</span>
            <select name="away" required style={field} defaultValue="">
              <option value="" disabled>Elegí…</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>
            <span style={labelStyle}>Día y hora (Argentina)</span>
            <input type="datetime-local" name="kickoff" required style={field} />
          </label>
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? 'Guardando…' : '+ Agregar partido'}
          </button>
        </form>
      )}

      {state?.error && (
        <p role="alert" style={{ color: 'var(--color-danger)', fontSize: '0.88rem', marginTop: '0.8rem' }}>{state.error}</p>
      )}
      {state?.ok && (
        <p role="status" style={{ color: 'var(--color-success)', fontSize: '0.88rem', marginTop: '0.8rem' }}>{state.ok}</p>
      )}

      {provisionals.length > 0 && (
        <div style={{ marginTop: '1.25rem' }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.6rem' }}>Esperando a ESPN</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {provisionals.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  padding: '0.7rem 0.9rem',
                  borderRadius: 10,
                  background: 'var(--color-bg-inset)',
                  border: '1px solid rgba(148,163,184,0.14)',
                  fontSize: '0.9rem',
                }}
              >
                <span>
                  <strong>{m.label}</strong> · {m.home_team} vs {m.away_team}
                  <span style={{ color: 'var(--color-text-muted)' }}> · {fechaCompleta(m.match_date)}</span>
                </span>
                <form action={deleteProvisionalMatch} style={{ margin: 0 }}>
                  <input type="hidden" name="matchId" value={m.id} />
                  <ConfirmSubmit
                    message={`¿Borrar ${m.home_team} vs ${m.away_team}?\n\nSe borran también los pronósticos que ya se cargaron para este partido.`}
                    className="btn-ghost btn-sm"
                    style={{ color: 'var(--color-danger)', borderColor: 'rgba(248,113,113,0.3)' }}
                  >
                    Borrar
                  </ConfirmSubmit>
                </form>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
