'use client'

import { useState } from 'react'
import type { FootballStats } from '@/lib/report'
import { SERIES } from './palette'
import styles from './SeasonReport.module.css'

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0)

// Cómo terminaron los partidos: gana el local / empate / gana el visitante.
export function ResultSplit({ s }: { s: FootballStats }) {
  const parts = [
    { key: 'home', label: 'Ganó el local', value: s.homeWins, color: SERIES[0] },
    { key: 'draw', label: 'Empate', value: s.draws, color: SERIES[1] },
    { key: 'away', label: 'Ganó el visitante', value: s.awayWins, color: SERIES[2] },
  ]
  const [hover, setHover] = useState<string | null>(null)
  return (
    <div>
      <div className={styles.split} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
        {parts.map((p) =>
          p.value > 0 ? (
            <span
              key={p.key}
              className={styles.splitSeg}
              style={{ flexGrow: p.value, background: p.color, opacity: hover && hover !== p.key ? 0.5 : 1 }}
              onPointerEnter={() => setHover(p.key)}
              onPointerLeave={() => setHover(null)}
              title={`${p.label}: ${p.value} partidos (${pct(p.value, s.played)}%)`}
            />
          ) : null
        )}
      </div>
      <ul className={styles.splitLegend}>
        {parts.map((p) => (
          <li key={p.key} onPointerEnter={() => setHover(p.key)} onPointerLeave={() => setHover(null)}>
            <i className={styles.swatch} style={{ background: p.color }} />
            {p.label}
            <b>{pct(p.value, s.played)}%</b>
            <span className={styles.tipMuted}>{p.value} partidos</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type Metric = 'gf' | 'ga'

// Equipos: más goles a favor o más goles en contra (top 10), con el valor al final.
export function TeamGoals({ s }: { s: FootballStats }) {
  const [metric, setMetric] = useState<Metric>('gf')
  const rows = [...s.teams].sort((a, b) => b[metric] - a[metric] || a.team.localeCompare(b.team, 'es')).slice(0, 10)
  const max = Math.max(1, ...rows.map((r) => r[metric]))
  const color = metric === 'gf' ? SERIES[0] : SERIES[1]
  return (
    <div>
      <div className="segmented" role="tablist" style={{ marginBottom: '0.9rem' }}>
        <button type="button" role="tab" aria-selected={metric === 'gf'} onClick={() => setMetric('gf')}>Goles a favor</button>
        <button type="button" role="tab" aria-selected={metric === 'ga'} onClick={() => setMetric('ga')}>Goles en contra</button>
      </div>
      <ol className={styles.hbars}>
        {rows.map((r) => (
          <li key={r.team} title={`${r.team}: ${r.gf} a favor, ${r.ga} en contra en ${r.played} partidos`}>
            <span className={styles.hbarName}>{r.team}</span>
            <span className={styles.hbarTrack}>
              <span className={styles.hbarFill} style={{ width: `${(r[metric] / max) * 100}%`, background: color }} />
            </span>
            <b className={styles.hbarVal}>{r[metric]}</b>
          </li>
        ))}
      </ol>
      <p className={styles.hint}>Cuenta todos los partidos del Clausura que se jugaron en el prode, playoffs incluidos.</p>
    </div>
  )
}
