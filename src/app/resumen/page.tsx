import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import TopNav from '@/components/TopNav/TopNav'
import SeasonReport, { type Highlight, type PathStage } from '@/components/SeasonReport/SeasonReport'
import { leaders } from '@/components/SeasonClosed/SeasonClosed'
import styles from '@/components/SeasonReport/SeasonReport.module.css'
import { buildScopeData } from '@/lib/phaseData'
import { BRACKET, STAGES } from '@/lib/phases'
import { computeFechaWinners, type RoundScore } from '@/lib/awards'
import { footballStats, myStats, prodeStats, type MyPrediction, type ReportRound } from '@/lib/report'
import { inClosedSeason, SEASON } from '@/lib/season'

export const dynamic = 'force-dynamic'

type GroupLite = { id: string; name: string; start_round: string | null }
type MatchLite = {
  id: string
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  status: string
  round: string | null
  match_date: string
}
type PredLite = { match_id: string; predicted_home_score: number; predicted_away_score: number; points_earned: number | null }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Resumen de la temporada cerrada: el torneo argentino, el prode del ámbito
// elegido (ranking general o uno de mis torneos), mis números y lo que viene.
export default async function ResumenPage(props: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await props.searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('is_approved').eq('id', user.id).single()
  if (!profile?.is_approved) redirect('/pending-approval')

  const { data: groupsData } = await supabase.rpc('my_groups')
  const groups = (groupsData || []) as GroupLite[]
  // Solo torneos de los que soy miembro (my_groups ya lo filtra); otro id → ranking general.
  const group = t ? groups.find((g) => g.id === t) ?? null : null
  const scopeName = group ? group.name : 'Ranking general'

  const [{ data: matchData }, { data: scoreData }, { data: memberData }, { data: predData }] = await Promise.all([
    supabase
      .from('matches')
      .select('id, home_team, away_team, home_score, away_score, status, round, match_date')
      .order('match_date', { ascending: true }),
    group ? supabase.rpc('get_group_round_scores', { gid: group.id }) : supabase.rpc('get_round_scores'),
    group ? supabase.rpc('get_group_leaderboard', { gid: group.id }) : supabase.rpc('get_leaderboard'),
    supabase.from('predictions').select('match_id, predicted_home_score, predicted_away_score, points_earned').eq('user_id', user.id),
  ])

  const matches = ((matchData || []) as MatchLite[]).filter((m) => inClosedSeason(m.round))
  const scores = ((scoreData || []) as RoundScore[]).filter((s) => inClosedSeason(s.round))
  const members = ((memberData || []) as { user_id: string; display_name: string }[]).map((r) => ({ id: r.user_id, name: r.display_name }))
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
    highlights.push({ title: 'La mejor fecha', value: `${prodeAll.bestSingle.points} pts`, detail: `${prodeAll.bestSingle.name} en la ${prodeAll.bestSingle.label}` })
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
  if (prodeAll.hardest) {
    highlights.push({ title: 'La fecha más difícil', value: prodeAll.hardest.label, detail: `${prodeAll.hardest.avg.toFixed(1).replace('.', ',')} pts de promedio` })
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
  const minePreds: MyPrediction[] = ((predData || []) as PredLite[]).flatMap((p) => {
    const m = byId.get(p.match_id)
    if (!m) return []
    return [{ ...p, home_team: m.home_team, away_team: m.away_team, home_score: m.home_score, away_score: m.away_score, status: m.status }]
  })
  const mine = myStats(minePreds)

  return (
    <main className="animate-fade-in" style={{ padding: '0 2rem 2rem', maxWidth: '1000px', margin: '0 auto' }}>
      <TopNav />
      <header style={{ marginBottom: '0.5rem' }}>
        <div className="eyebrow">Resumen · {SEASON.name}</div>
        <h1 className="page-title" style={{ marginTop: 4 }}>Así terminó el {SEASON.short}</h1>
      </header>
      <nav className={styles.scopeRow} aria-label="Ver el resumen de">
        <Link href="/resumen" className={styles.scopeLink} aria-current={!group ? 'page' : undefined}>Ranking general</Link>
        {groups.map((g) => (
          <Link key={g.id} href={`/resumen?t=${g.id}`} className={styles.scopeLink} aria-current={group?.id === g.id ? 'page' : undefined}>
            {g.name}
          </Link>
        ))}
      </nav>
      <SeasonReport
        scopeName={scopeName}
        football={footballStats(matches)}
        path={path}
        prodeAll={prodeAll}
        prodePlayoffs={prodePlayoffs}
        highlights={highlights}
        mine={mine}
        meId={user.id}
      />
    </main>
  )
}
