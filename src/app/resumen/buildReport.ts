import { leaders } from '@/components/SeasonClosed/SeasonClosed'
import type { Highlight, PathStage } from '@/components/SeasonReport/SeasonReport'
import { buildScopeData } from '@/lib/phaseData'
import { BRACKET, STAGES } from '@/lib/phases'
import { computeFechaWinners, type RoundScore } from '@/lib/awards'
import { footballStats, myStats, prodeStats, type MyPrediction, type ReportRound } from '@/lib/report'
import { inClosedSeason, SEASON } from '@/lib/season'

export type ReportMatchRow = {
  id: string
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  status: string
  round: string | null
  match_date: string
}
export type ReportPrediction = { match_id: string; predicted_home_score: number; predicted_away_score: number; points_earned: number | null }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Arma todo lo que muestra /resumen a partir de los datos crudos de Supabase.
// Puro (sin consultas), así la página solo trae datos y esto se puede probar aparte.
export function buildReport({
  matches: allMatches,
  scores: allScores,
  members,
  myPredictions,
  scopeName,
}: {
  matches: ReportMatchRow[]
  scores: RoundScore[]
  members: { id: string; name: string }[]
  myPredictions: ReportPrediction[]
  scopeName: string
}) {
  const matches = allMatches.filter((m) => inClosedSeason(m.round))
  const scores = allScores.filter((s) => inClosedSeason(s.round))
  const scope = buildScopeData({ matches, scores, members, context: scopeName })

  const roundOrder = [...scope.info.keys()].sort()
  const scored = new Set(scores.map((s) => s.round))
  const toReport = (r: string): ReportRound => ({ round: r, label: scope.info.get(r)?.label ?? r, short: scope.info.get(r)?.short ?? r })
  const prodeAll = prodeStats(scores, roundOrder.filter((r) => scored.has(r)).map(toReport))
  const playoffRounds = (scope.playoffs?.rounds ?? []).filter((r) => scored.has(r))
  const prodePlayoffs = playoffRounds.length ? prodeStats(scores, playoffRounds.map(toReport)) : null

  // ---- Destacados del ámbito
  const highlights: Highlight[] = []
  const champ = leaders(scope.playoffRows)
  if (champ) highlights.push({ title: 'Campeón Copa Playoffs', value: champ.names.join(' y '), detail: `${champ.points} pts · ${plural(champ.exacts, 'exacto', 'exactos')}` })
  const gen = leaders(scope.general)
  if (gen) highlights.push({ title: 'Primero en la general', value: gen.names.join(' y '), detail: `${gen.points} pts en todo el Clausura` })
  if (prodeAll.bestSingle) {
    highlights.push({ title: 'La mejor fecha', value: `${prodeAll.bestSingle.points} pts`, detail: `${prodeAll.bestSingle.name} · ${prodeAll.bestSingle.label}` })
  }
  const topExacts = [...prodeAll.players].sort((a, b) => b.exacts - a.exacts)[0]
  if (topExacts && topExacts.exacts > 0) {
    const tied = prodeAll.players.filter((p) => p.exacts === topExacts.exacts).map((p) => p.name)
    highlights.push({ title: 'Más resultados exactos', value: tied.join(' y '), detail: plural(topExacts.exacts, 'exacto', 'exactos') })
  }
  const wins = new Map<string, { name: string; n: number }>()
  for (const w of computeFechaWinners(scores, roundOrder, scope.info)) {
    w.winnerIds.forEach((id, i) => {
      const row = wins.get(id) || { name: w.winners[i], n: 0 }
      row.n++
      wins.set(id, row)
    })
  }
  const maxWins = Math.max(0, ...[...wins.values()].map((w) => w.n))
  if (maxWins > 0) {
    const who = [...wins.values()].filter((w) => w.n === maxWins).map((w) => w.name)
    highlights.push({ title: 'Más fechas ganadas', value: who.join(' y '), detail: plural(maxWins, 'fecha ganada', 'fechas ganadas') })
  }
  // La fecha más difícil se busca solo en la Fase de Grupos: las rondas de
  // playoffs tienen menos partidos (la final, uno solo) y no se comparan bien.
  const playoffSet = new Set(playoffRounds)
  const groupAverages = prodeAll.roundAverages.filter((r) => !playoffSet.has(r.round))
  const hardest = groupAverages.length ? groupAverages.reduce((min, r) => (r.avg < min.avg ? r : min)) : null
  if (hardest) {
    highlights.push({ title: 'La fecha más difícil', value: hardest.label, detail: `${hardest.avg.toFixed(1).replace('.', ',')} pts de promedio` })
  }

  // ---- Camino a la final (cuadro de playoffs)
  const path: PathStage[] = []
  if (scope.playoffs) {
    for (const key of BRACKET) {
      const ms = matches.filter((m) => {
        const ri = m.round ? scope.info.get(m.round) : null
        return ri?.phaseKey === scope.playoffs!.def.key && ri.stage === key
      })
      if (ms.length === 0) continue
      path.push({
        label: STAGES.find((s) => s.key === key)!.name,
        matches: ms.map((m) => ({
          home: m.home_team,
          away: m.away_team,
          hs: m.home_score,
          as: m.away_score,
          note: key === 'final' && m.round === SEASON.final.date ? `${SEASON.champion} ${SEASON.final.penalties}` : undefined,
        })),
      })
    }
  }

  // ---- Mis números (todo el Clausura, con los partidos de la temporada)
  const byId = new Map(matches.map((m) => [m.id, m]))
  const minePreds: MyPrediction[] = myPredictions.flatMap((p) => {
    const m = byId.get(p.match_id)
    if (!m) return []
    return [{ ...p, home_team: m.home_team, away_team: m.away_team, home_score: m.home_score, away_score: m.away_score, status: m.status }]
  })
  const mine = myStats(minePreds)

  return { scopeName, football: footballStats(matches), path, prodeAll, prodePlayoffs, highlights, mine }
}

