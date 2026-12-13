'use client'

import { useMemo, useRef, useState } from 'react'
import type { ProdeStats } from '@/lib/report'
import { GRID, MUTED, SERIES, SURFACE } from './palette'
import styles from './SeasonReport.module.css'

const W = 720
const H = 300
const M = { l: 40, r: 14, t: 14, b: 34 }
const MAX_SELECTED = SERIES.length

function initialSelection(stats: ProdeStats, meId: string): string[] {
  const top = stats.players.slice(0, 3).map((p) => p.userId)
  if (stats.players.some((p) => p.userId === meId) && !top.includes(meId)) top.push(meId)
  return top.slice(0, MAX_SELECTED)
}

/**
 * Carrera de puntos: acumulado de cada jugador fecha a fecha. Se comparan hasta
 * 4 a la vez (color fijo por jugador mientras está elegido); el resto queda en
 * gris de fondo. Al pasar el mouse (o el dedo) se ve el acumulado de esa fecha.
 */
export default function PointsRace({ stats, meId }: { stats: ProdeStats; meId: string }) {
  const [selected, setSelected] = useState<string[]>(() => initialSelection(stats, meId))
  // Color de cada elegido: el primer lugar libre de la paleta, y no cambia mientras siga elegido.
  const [slots, setSlots] = useState<Record<string, number>>(() =>
    Object.fromEntries(initialSelection(stats, meId).map((id, i) => [id, i]))
  )
  const [hover, setHover] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)

  const n = stats.rounds.length
  const max = Math.max(1, ...stats.players.map((p) => p.total))
  const yMax = Math.ceil(max / 50) * 50 || 50
  const x = (i: number) => M.l + (n <= 1 ? (W - M.l - M.r) / 2 : (i * (W - M.l - M.r)) / (n - 1))
  const y = (v: number) => H - M.b - (v / yMax) * (H - M.t - M.b)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax))
  const step = Math.max(1, Math.ceil(n / 8))

  const paths = useMemo(
    () =>
      new Map(
        stats.players.map((p) => [p.userId, p.cumulative.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')])
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stats, yMax]
  )

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      setSelected(selected.filter((s) => s !== id))
      const next = { ...slots }
      delete next[id]
      setSlots(next)
      return
    }
    if (selected.length >= MAX_SELECTED) return
    const used = new Set(Object.values(slots))
    const free = SERIES.findIndex((_, i) => !used.has(i))
    setSelected([...selected, id])
    setSlots({ ...slots, [id]: free })
  }

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = svgRef.current
    if (!svg || n === 0) return
    const box = svg.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const i = n <= 1 ? 0 : Math.round(((px - M.l) / (W - M.l - M.r)) * (n - 1))
    setHover(Math.min(n - 1, Math.max(0, i)))
  }

  const chosen = stats.players.filter((p) => selected.includes(p.userId))
  const tipRows = hover === null ? [] : [...chosen].sort((a, b) => b.cumulative[hover] - a.cumulative[hover])

  if (n === 0 || stats.players.length === 0) return <div className="empty-state">Todavía no hay puntos para mostrar.</div>

  return (
    <div>
      <div className={styles.chipRow} role="group" aria-label="Jugadores a comparar">
        {stats.players.map((p) => {
          const on = selected.includes(p.userId)
          const color = on ? SERIES[slots[p.userId] ?? 0] : undefined
          return (
            <button
              key={p.userId}
              type="button"
              className={styles.chip}
              aria-pressed={on}
              disabled={!on && selected.length >= MAX_SELECTED}
              onClick={() => toggle(p.userId)}
            >
              <span className={styles.dot} style={on ? { background: color, borderColor: color } : undefined} aria-hidden="true" />
              {p.name}
              {p.userId === meId && <span className={styles.you}>vos</span>}
            </button>
          )
        })}
      </div>
      <p className={styles.hint}>
        Tocá hasta {MAX_SELECTED} nombres para compararlos. {selected.length >= MAX_SELECTED ? 'Sacá uno para elegir otro.' : ''}
      </p>

      {asTable ? (
        <table className={styles.table}>
          <thead>
            <tr><th>#</th><th>Jugador</th><th>Exactos</th><th>Puntos</th></tr>
          </thead>
          <tbody>
            {stats.players.map((p, i) => (
              <tr key={p.userId} className={p.userId === meId ? styles.meRow : undefined}>
                <td>{i + 1}</td><td>{p.name}</td><td>{p.exacts}</td><td><strong>{p.total}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={styles.chartBox}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className={styles.svg}
            role="img"
            aria-label={`Puntos acumulados por fecha. Lidera ${stats.players[0].name} con ${stats.players[0].total} puntos.`}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={GRID} />
                <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className={styles.axis}>{t}</text>
              </g>
            ))}
            {stats.rounds.map((r, i) =>
              i % step === 0 || i === n - 1 ? (
                <text key={r.round} x={x(i)} y={H - 12} textAnchor="middle" className={styles.axis}>{r.short}</text>
              ) : null
            )}
            {stats.players
              .filter((p) => !selected.includes(p.userId))
              .map((p) => (
                <path key={p.userId} d={paths.get(p.userId)} fill="none" stroke={MUTED} strokeWidth={1.25} />
              ))}
            {chosen.map((p) => {
              const c = SERIES[slots[p.userId] ?? 0]
              return (
                <g key={p.userId}>
                  <path d={paths.get(p.userId)} fill="none" stroke={c} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx={x(n - 1)} cy={y(p.total)} r={4.5} fill={c} stroke={SURFACE} strokeWidth={2} />
                </g>
              )
            })}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={H - M.b} stroke="rgba(241,245,249,0.35)" />
                {chosen.map((p) => (
                  <circle key={p.userId} cx={x(hover)} cy={y(p.cumulative[hover])} r={5} fill={SERIES[slots[p.userId] ?? 0]} stroke={SURFACE} strokeWidth={2} />
                ))}
              </g>
            )}
            <rect
              x={M.l - 10}
              y={M.t}
              width={W - M.l - M.r + 20}
              height={H - M.t - M.b}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
          {hover !== null && (
            <div
              className={styles.tooltip}
              style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})` }}
              role="status"
            >
              <strong>{stats.rounds[hover].label}</strong>
              {tipRows.length === 0 && <span className={styles.tipMuted}>Elegí jugadores para ver sus puntos</span>}
              {tipRows.map((p) => (
                <span key={p.userId} className={styles.tipRow}>
                  <span className={styles.dot} style={{ background: SERIES[slots[p.userId] ?? 0], borderColor: SERIES[slots[p.userId] ?? 0] }} />
                  {p.name}
                  <b>{p.cumulative[hover]}</b>
                  <span className={styles.tipMuted}>{p.perRound[hover] === null ? 'no jugó' : `+${p.perRound[hover]}`}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <button type="button" className={`btn-ghost btn-sm ${styles.tableToggle}`} onClick={() => setAsTable(!asTable)}>
        {asTable ? 'Ver gráfico' : 'Ver como tabla'}
      </button>
    </div>
  )
}
