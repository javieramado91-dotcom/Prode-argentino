'use client'

import { useState } from 'react'
import type { FootballStats, MyStats, ProdeStats } from '@/lib/report'
import { diaDeMes, FAREWELL, NEXT_SEASON, SEASON } from '@/lib/season'
import PageTabs from '@/components/PageTabs/PageTabs'
import { IconBall, IconBracket, IconCalendar, IconChart, IconStar, IconTarget, IconTrophy, IconUser } from '@/components/Icons/Icons'
import PointsRace from './PointsRace'
import RoundBars from './RoundBars'
import { ResultSplit, TeamGoals } from './FootballCharts'
import styles from './SeasonReport.module.css'

export type Highlight = { title: string; value: string; detail: string }
export type PathStage = { label: string; matches: { home: string; away: string; hs: number | null; as: number | null; note?: string }[] }


function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <strong className={styles.tileValue}>{value}</strong>
      {detail && <span className={styles.tileDetail}>{detail}</span>}
    </div>
  )
}

function Block({ title, icon, children, lead }: { title: string; icon?: React.ReactNode; lead?: string; children: React.ReactNode }) {
  return (
    <section className={`glass-panel ${styles.block}`}>
      <h3 className={styles.blockTitle}>{icon}{title}</h3>
      {lead && <p className={styles.blockLead}>{lead}</p>}
      {children}
    </section>
  )
}

export default function SeasonReport({
  scopeName,
  football,
  path,
  prodeAll,
  prodePlayoffs,
  highlights,
  mine,
  meId,
}: {
  scopeName: string
  football: FootballStats
  path: PathStage[]
  prodeAll: ProdeStats
  prodePlayoffs: ProdeStats | null
  highlights: Highlight[]
  mine: MyStats | null
  meId: string
}) {
  const [phase, setPhase] = useState<'all' | 'playoffs'>('all')
  const prode = phase === 'playoffs' && prodePlayoffs ? prodePlayoffs : prodeAll
  const f = SEASON.final
  const big = football.biggestWin

  const clausura = (
    <>
      <section className={`glass-panel ${styles.champion}`}>
        <span className={styles.championIcon}><IconTrophy size={30} /></span>
        <div>
          <div className="eyebrow">Campeón del {SEASON.short}</div>
          <h3 className={styles.championName}>{SEASON.champion}</h3>
          <p className={styles.blockLead}>
            Final del {diaDeMes(f.date)}: {f.home} {f.homeScore} - {f.awayScore} {f.away}. River {f.penalties}. {f.figure}.
          </p>
        </div>
      </section>

      <div className={styles.tiles}>
        <Tile label="Partidos" value={String(football.played)} detail="Fase de Grupos + Playoffs" />
        <Tile label="Goles" value={String(football.goals)} detail={`${football.avgGoals.toFixed(2).replace('.', ',')} por partido`} />
        {big && <Tile label="La goleada" value={`${big.homeScore}-${big.awayScore}`} detail={`${big.home} vs ${big.away}`} />}
        {football.topScorelines[0] && (
          <Tile label="Resultado más repetido" value={football.topScorelines[0].score} detail={`${football.topScorelines[0].count} veces`} />
        )}
        {football.bestDefense && (
          <Tile
            label="La valla menos vencida"
            value={football.bestDefense.team}
            detail={`${football.bestDefense.ga} goles en ${football.bestDefense.played} partidos`}
          />
        )}
      </div>

      <Block title="¿Quién ganó los partidos?" icon={<IconBall size={20} />}>
        <ResultSplit s={football} />
      </Block>
      <Block title="Equipos" icon={<IconChart size={20} />}>
        <TeamGoals s={football} />
      </Block>
      {path.length > 0 && (
        <Block title="El camino a la final" icon={<IconBracket size={20} />}>
          <div className={styles.path}>
            {path.map((st) => (
              <div key={st.label} className={styles.pathStage}>
                <span className={styles.pathLabel}>{st.label}</span>
                {st.matches.map((m, i) => (
                  <div key={i} className={styles.pathMatch}>
                    <span>{m.home}</span>
                    <b>{m.hs ?? '-'} - {m.as ?? '-'}</b>
                    <span>{m.away}</span>
                    {m.note && <em className={styles.tipMuted}>{m.note}</em>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Block>
      )}
    </>
  )

  const prodeTab = (
    <>
      {prodePlayoffs && (
        <div className="segmented" role="tablist" aria-label="Qué parte del torneo" style={{ marginBottom: '1rem' }}>
          <button type="button" role="tab" aria-selected={phase === 'all'} onClick={() => setPhase('all')}>Toda la temporada</button>
          <button type="button" role="tab" aria-selected={phase === 'playoffs'} className="gold" onClick={() => setPhase('playoffs')}>Copa Playoffs</button>
        </div>
      )}
      <div className={`${styles.tiles} ${styles.tiles3}`}>
        {highlights.map((h) => (
          <Tile key={h.title} label={h.title} value={h.value} detail={h.detail} />
        ))}
      </div>
      <Block
        title="La carrera de puntos"
        icon={<IconChart size={20} />}
        lead={phase === 'playoffs' ? 'Puntos acumulados ronda por ronda, de octavos a la final.' : 'Puntos acumulados fecha a fecha en todo el Clausura.'}
      >
        <PointsRace key={phase} stats={prode} meId={meId} />
      </Block>
      <Block title="Fecha por fecha" icon={<IconCalendar size={20} />} lead="Elegí un jugador y comparalo con el promedio de cada fecha.">
        <RoundBars key={phase} stats={prode} meId={meId} />
      </Block>
    </>
  )

  const mineTab = mine && mine.played > 0 ? (
    <>
      <div className={styles.tiles}>
        <Tile label="Pronósticos" value={String(mine.played)} detail="de partidos terminados" />
        <Tile label="Puntos" value={String(mine.points)} />
        <Tile label="Exactos" value={String(mine.exacts)} detail="6 puntos cada uno" />
        <Tile label="Efectividad" value={`${Math.round(mine.effectiveness)}%`} detail={`sumaste en ${mine.exacts + mine.hits} partidos`} />
      </div>
      <Block title="Cómo te fue" icon={<IconTarget size={20} />}>
        <div className={styles.split} role="img" aria-label={`Exactos ${mine.exacts}, ganador acertado ${mine.hits}, sin puntos ${mine.misses}`}>
          {[mine.exacts, mine.hits, mine.misses].map((v, i) =>
            v > 0 ? <span key={i} className={styles.splitSeg} style={{ flexGrow: v, background: ['#338ced', '#00a888', 'rgba(148,163,184,0.45)'][i] }} /> : null
          )}
        </div>
        <ul className={styles.splitLegend}>
          <li><i className={styles.swatch} style={{ background: '#338ced' }} />Exacto<b>{mine.exacts}</b></li>
          <li><i className={styles.swatch} style={{ background: '#00a888' }} />Ganador o empate<b>{mine.hits}</b></li>
          <li><i className={styles.swatch} style={{ background: 'rgba(148,163,184,0.45)' }} />Sin puntos<b>{mine.misses}</b></li>
        </ul>
      </Block>
      <div className={styles.twoCol}>
        <Block title="Tus resultados favoritos" icon={<IconStar size={20} />}>
          <ol className={styles.rankList}>
            {mine.topPredicted.map((t) => (
              <li key={t.score}><b>{t.score}</b><span className={styles.tipMuted}>{t.count} veces</span></li>
            ))}
          </ol>
        </Block>
        <Block title="Tus equipos" icon={<IconBall size={20} />} lead="Puntos promedio en los partidos de cada equipo (con 5 partidos o más).">
          {mine.bestTeam ? (
            <ul className={styles.rankList}>
              <li><span>Con el que mejor te fue</span><b>{mine.bestTeam.team}</b><span className={styles.tipMuted}>{mine.bestTeam.avg.toFixed(1).replace('.', ',')} por partido</span></li>
              {mine.worstTeam && (
                <li><span>El que no pudiste leer</span><b>{mine.worstTeam.team}</b><span className={styles.tipMuted}>{mine.worstTeam.avg.toFixed(1).replace('.', ',')} por partido</span></li>
              )}
            </ul>
          ) : (
            <p className={styles.tipMuted}>No hay equipos con 5 partidos pronosticados o más.</p>
          )}
        </Block>
      </div>
    </>
  ) : (
    <div className="glass-panel empty-state">No tenés pronósticos de partidos terminados en el {SEASON.short}.</div>
  )

  const next = (
    <>
      <section className={`glass-panel ${styles.farewell}`}>
        <h3 className={styles.championName}>{FAREWELL.title}</h3>
        <p className={styles.blockLead}>{FAREWELL.text}</p>
      </section>
      <div className={styles.tiles}>
        {NEXT_SEASON.tournaments.map((t) => (
          <Tile key={t.name} label={t.name} value={diaDeMes(t.from)} detail={`Arranca ese fin de semana. Final: ${diaDeMes(t.to)}.`} />
        ))}
      </div>
      <Block title={`Lo que viene en el Prode ${NEXT_SEASON.year}`} icon={<IconStar size={20} />}>
        <ul className={styles.nextList}>
          <li><b>Torneos con tus amigos a tu medida.</b> Vas a poder armar tu torneo y editarlo vos.</li>
          <li><b>Más gente.</b> La app se abre para que se sumen más grupos.</li>
          <li><b>Más números.</b> Resúmenes como este durante todo el año, fecha a fecha.</li>
        </ul>
      </Block>
    </>
  )

  return (
    <PageTabs
      sticky
      tabs={[
        { key: 'clausura', label: 'El Clausura', icon: <IconTrophy />, gold: true, content: clausura },
        { key: 'prode', label: scopeName, icon: <IconChart />, content: prodeTab },
        { key: 'mios', label: 'Tus números', icon: <IconUser />, content: mineTab },
        { key: 'next', label: String(NEXT_SEASON.year), icon: <IconCalendar />, content: next },
      ]}
    />
  )
}
