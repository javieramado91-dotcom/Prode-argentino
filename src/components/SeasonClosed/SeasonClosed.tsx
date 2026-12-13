import type { ReactNode } from 'react'
import Link from 'next/link'
import { standingPositions, type Standing } from '@/lib/phases'
import { FAREWELL, SEASON } from '@/lib/season'
import { IconBracket, IconChart, IconTable, IconTrophy } from '@/components/Icons/Icons'
import styles from './SeasonClosed.module.css'

// Los que terminaron primeros (puede haber empate en puntos y exactos).
export function leaders(rows: Standing[]): { names: string[]; points: number; exacts: number } | null {
  if (rows.length === 0 || rows[0].points <= 0) return null
  const pos = standingPositions(rows)
  const first = rows.filter((_, i) => pos[i] === 1)
  return { names: first.map((r) => r.name), points: first[0].points, exacts: first[0].exacts }
}

function Champ({
  icon,
  title,
  data,
  gold,
}: {
  icon: React.ReactNode
  title: string
  data: { names: string[]; points: number; exacts: number } | null
  gold?: boolean
}) {
  return (
    <div className={`${styles.champ} ${gold ? styles.champGold : ''}`}>
      <span className={styles.champIcon}>{icon}</span>
      <span className={styles.champTitle}>{title}</span>
      {data ? (
        <>
          <strong className={styles.champName}>{data.names.join(' y ')}</strong>
          <span className={styles.champPts}>
            {data.points} pts · {data.exacts} {data.exacts === 1 ? 'exacto' : 'exactos'}
          </span>
        </>
      ) : (
        <strong className={styles.champName}>Sin puntos</strong>
      )}
    </div>
  )
}

/**
 * Cartel de cierre de temporada: reemplaza al de Playoffs cuando el torneo
 * argentino terminó (SEASON.closed). Muestra al campeón real, a los campeones
 * del ámbito (copa de playoffs y tabla general) y el saludo hasta el año que viene.
 * Las tablas no se tocan: siguen abajo para consultar.
 */
export default function SeasonClosed({
  context,
  playoffRows,
  generalRows,
  reportHref,
  isGroup = false,
  renew = null,
}: {
  context: string
  playoffRows: Standing[]
  generalRows: Standing[]
  reportHref: string
  isGroup?: boolean
  // Botón para abrir el próximo torneo (solo lo ve el creador del grupo).
  renew?: ReactNode
}) {
  const f = SEASON.final
  return (
    <section className={`glass-panel ${styles.wrap}`} aria-labelledby="season-closed-title">
      <div className={styles.top}>
        <span className="tag tag-gold"><IconTrophy /> {SEASON.short} · Finalizado</span>
        <h2 id="season-closed-title" className={styles.title}>{FAREWELL.title}</h2>
        <p className={styles.lead}>
          {isGroup ? (
            <>La copa de playoffs de <strong>{context}</strong> quedó cerrada. </>
          ) : (
            <>Terminó el {SEASON.short} y la copa quedó cerrada. </>
          )}
          {FAREWELL.text}
        </p>
        <p className={styles.real}>
          {SEASON.champion} es el campeón: empató {f.homeScore} a {f.awayScore} con {SEASON.runnerUp} en la final y{' '}
          {f.penalties}.
        </p>
      </div>
      <div className={styles.champs}>
        <Champ icon={<IconBracket size={20} />} title="Campeón de la Copa Playoffs" data={leaders(playoffRows)} gold />
        <Champ icon={<IconTable size={20} />} title="Primero en la tabla general" data={leaders(generalRows)} />
      </div>
      <div className={styles.foot}>
        <Link href={reportHref} className="btn-gold">
          <IconChart /> Ver el resumen del torneo
        </Link>
        <span className={styles.note}>Las tablas y el historial quedan guardados para consultar.</span>
      </div>
      {renew}
    </section>
  )
}
