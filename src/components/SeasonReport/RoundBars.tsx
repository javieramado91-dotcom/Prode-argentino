'use client'

import { useState } from 'react'
import type { ProdeStats } from '@/lib/report'
import { GRID, MUTED_STRONG, SERIES } from './palette'
import styles from './SeasonReport.module.css'

const W = 720
const H = 240
const M = { l: 34, r: 10, t: 12, b: 32 }

// Barra con la punta de arriba redondeada (4px) y apoyada en la base.
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/**
 * Puntos de un jugador en cada fecha contra el promedio del ámbito (raya gris).
 * Se elige el jugador; la escala es la misma para todos, así se pueden comparar.
 */
export default function RoundBars({ stats, meId }: { stats: ProdeStats; meId: string }) {
  const def = stats.players.find((p) => p.userId === meId)?.userId ?? stats.players[0]?.userId ?? ''
  const [who, setWho] = useState(def)
  const [hover, setHover] = useState<number | null>(null)
  const player = stats.players.find((p) => p.userId === who) ?? stats.players[0]
  if (!player) return null

  const n = stats.rounds.length
  const avgByRound = new Map(stats.roundAverages.map((r) => [r.round, r.avg]))
  const max = Math.max(1, ...stats.players.flatMap((p) => p.perRound.map((v) => v ?? 0)))
  const yMax = Math.ceil(max / 6) * 6
  const band = (W - M.l - M.r) / Math.max(1, n)
  const bw = Math.max(4, band - 2) // 2px de separación entre barras
  const y = (v: number) => H - M.b - (v / yMax) * (H - M.t - M.b)
  const ticks = [0, yMax / 2, yMax].map((t) => Math.round(t))
  const step = Math.max(1, Math.ceil(n / 8))
  const color = SERIES[0]
  const played = player.perRound.filter((v) => v !== null).length

  return (
    <div>
      <div className={styles.controls}>
        <label className={styles.selectLabel}>
          Jugador
          <select className="input" value={player.userId} onChange={(e) => setWho(e.target.value)}>
            {stats.players.map((p) => (
              <option key={p.userId} value={p.userId}>
                {p.name}{p.userId === meId ? ' (vos)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.legend} aria-hidden="true">
          <span><i className={styles.swatch} style={{ background: color }} /> Puntos de {player.name}</span>
          <span><i className={styles.swatchLine} /> Promedio de la fecha</span>
        </div>
      </div>
      <div className={styles.chartBox}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={styles.svg}
          role="img"
          aria-label={`${player.name}: ${player.total} puntos en ${played} fechas.`}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={GRID} />
              <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className={styles.axis}>{t}</text>
            </g>
          ))}
          {stats.rounds.map((r, i) => {
            const v = player.perRound[i]
            const bx = M.l + i * band + (band - bw) / 2
            const avg = avgByRound.get(r.round)
            return (
              <g key={r.round}>
                {v !== null && v > 0 && <path d={barPath(bx, y(v), bw, H - M.b - y(v))} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} />}
                {avg !== undefined && (
                  <line x1={bx} x2={bx + bw} y1={y(avg)} y2={y(avg)} stroke={MUTED_STRONG} strokeWidth={2} strokeLinecap="round" />
                )}
                {(i % step === 0 || i === n - 1) && (
                  <text x={bx + bw / 2} y={H - 12} textAnchor="middle" className={styles.axis}>{r.short}</text>
                )}
                {/* zona sensible más grande que la barra */}
                <rect x={M.l + i * band} y={M.t} width={band} height={H - M.t - M.b} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div
            className={styles.tooltip}
            style={{ left: `${((M.l + (hover + 0.5) * band) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})` }}
            role="status"
          >
            <strong>{stats.rounds[hover].label}</strong>
            <span className={styles.tipRow}>
              {player.name} <b>{player.perRound[hover] === null ? 'no jugó' : `${player.perRound[hover]} pts`}</b>
            </span>
            <span className={styles.tipMuted}>Promedio: {(avgByRound.get(stats.rounds[hover].round) ?? 0).toFixed(1)} pts</span>
          </div>
        )}
      </div>
    </div>
  )
}
