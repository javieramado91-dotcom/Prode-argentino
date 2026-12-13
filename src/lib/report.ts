// Números del resumen de temporada (/resumen). Puro y sin imports, para poder
// testearlo directo (ver "Tests" en AGENTS.md).
//
// Tres bloques:
// - footballStats: el torneo argentino en sí (goles, resultados, equipos).
// - prodeStats:    cómo le fue a cada jugador del ámbito (general o un torneo).
// - myStats:       los pronósticos propios de quien mira.

export type ReportMatch = {
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  status: string | null
  round: string | null
  match_date: string
}

export type TeamLine = { team: string; played: number; gf: number; ga: number }

export type FootballStats = {
  played: number
  goals: number
  avgGoals: number
  homeWins: number
  draws: number
  awayWins: number
  biggestWin: { home: string; away: string; homeScore: number; awayScore: number; date: string } | null
  topScorelines: { score: string; count: number }[]
  teams: TeamLine[] // ordenados por goles a favor
  bestDefense: TeamLine | null // menos goles en contra por partido (con partidos suficientes)
}

const isPlayed = (m: ReportMatch) =>
  m.status === 'finished' && typeof m.home_score === 'number' && typeof m.away_score === 'number'

export function footballStats(matches: ReportMatch[]): FootballStats {
  const done = matches.filter(isPlayed)
  let goals = 0
  let homeWins = 0
  let draws = 0
  let awayWins = 0
  let biggest: FootballStats['biggestWin'] = null
  const scorelines = new Map<string, number>()
  const teams = new Map<string, TeamLine>()
  const team = (name: string) => {
    let t = teams.get(name)
    if (!t) teams.set(name, (t = { team: name, played: 0, gf: 0, ga: 0 }))
    return t
  }

  for (const m of done) {
    const hs = m.home_score as number
    const as = m.away_score as number
    goals += hs + as
    if (hs > as) homeWins++
    else if (hs < as) awayWins++
    else draws++
    // El marcador se cuenta siempre de mayor a menor ("2-1" es 2-1 o 1-2).
    const key = `${Math.max(hs, as)}-${Math.min(hs, as)}`
    scorelines.set(key, (scorelines.get(key) || 0) + 1)
    const h = team(m.home_team)
    const a = team(m.away_team)
    h.played++
    a.played++
    h.gf += hs
    h.ga += as
    a.gf += as
    a.ga += hs
    const diff = Math.abs(hs - as)
    if (diff > 0) {
      const bd = biggest ? Math.abs(biggest.homeScore - biggest.awayScore) : -1
      const bg = biggest ? biggest.homeScore + biggest.awayScore : -1
      if (diff > bd || (diff === bd && hs + as > bg)) {
        biggest = { home: m.home_team, away: m.away_team, homeScore: hs, awayScore: as, date: m.match_date }
      }
    }
  }

  const teamList = [...teams.values()].sort((a, b) => b.gf - a.gf || a.ga - b.ga || a.team.localeCompare(b.team, 'es'))
  // Mejor defensa: entre los que jugaron al menos la mitad de lo que jugó el que más jugó.
  const maxPlayed = Math.max(0, ...teamList.map((t) => t.played))
  const eligible = teamList.filter((t) => t.played >= Math.max(1, Math.ceil(maxPlayed / 2)))
  const bestDefense =
    eligible.sort((a, b) => a.ga / a.played - b.ga / b.played || b.played - a.played || a.team.localeCompare(b.team, 'es'))[0] ??
    null

  return {
    played: done.length,
    goals,
    avgGoals: done.length ? goals / done.length : 0,
    homeWins,
    draws,
    awayWins,
    biggestWin: biggest,
    topScorelines: [...scorelines.entries()]
      .map(([score, count]) => ({ score, count }))
      .sort((a, b) => b.count - a.count || a.score.localeCompare(b.score))
      .slice(0, 5),
    teams: teamList,
    bestDefense,
  }
}

// ---------------------------------------------------------------------------
// Prode: carrera de puntos y destacados del ámbito
// ---------------------------------------------------------------------------

export type ReportScore = { round: string; user_id: string; display_name: string; points: number; exacts: number }
export type ReportRound = { round: string; label: string; short: string }

export type RacePlayer = {
  userId: string
  name: string
  perRound: (number | null)[] // puntos en cada ronda (null = no jugó esa ronda)
  cumulative: number[]
  total: number
  exacts: number
}

export type ProdeStats = {
  rounds: ReportRound[]
  players: RacePlayer[] // ordenados por puntos, después exactos, después nombre
  totalPoints: number
  totalExacts: number
  bestSingle: { name: string; points: number; label: string } | null
  roundAverages: { round: string; label: string; short: string; avg: number; players: number }[]
  easiest: { label: string; avg: number } | null
  hardest: { label: string; avg: number } | null
}

export function prodeStats(scores: ReportScore[], rounds: ReportRound[]): ProdeStats {
  const index = new Map(rounds.map((r, i) => [r.round, i]))
  const byUser = new Map<string, RacePlayer>()
  let bestSingle: ProdeStats['bestSingle'] = null

  for (const s of scores) {
    const i = index.get(s.round)
    if (i === undefined) continue
    let p = byUser.get(s.user_id)
    if (!p) {
      p = { userId: s.user_id, name: s.display_name, perRound: rounds.map(() => null), cumulative: [], total: 0, exacts: 0 }
      byUser.set(s.user_id, p)
    }
    const pts = Number(s.points) || 0
    p.perRound[i] = (p.perRound[i] ?? 0) + pts
    p.total += pts
    p.exacts += Number(s.exacts) || 0
    p.name = s.display_name || p.name
    if (!bestSingle || pts > bestSingle.points) bestSingle = { name: p.name, points: pts, label: rounds[i].label }
  }

  const players = [...byUser.values()]
  for (const p of players) {
    let acc = 0
    p.cumulative = p.perRound.map((v) => (acc += v ?? 0))
  }
  players.sort((a, b) => b.total - a.total || b.exacts - a.exacts || a.name.localeCompare(b.name, 'es'))

  const roundAverages = rounds
    .map((r, i) => {
      const vals = players.map((p) => p.perRound[i]).filter((v): v is number => v !== null)
      return { round: r.round, label: r.label, short: r.short, players: vals.length, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0 }
    })
    .filter((r) => r.players > 0)
  const sortedAvg = [...roundAverages].sort((a, b) => b.avg - a.avg)

  return {
    rounds,
    players,
    totalPoints: players.reduce((a, p) => a + p.total, 0),
    totalExacts: players.reduce((a, p) => a + p.exacts, 0),
    bestSingle,
    roundAverages,
    easiest: sortedAvg[0] ? { label: sortedAvg[0].label, avg: sortedAvg[0].avg } : null,
    hardest: sortedAvg.length ? { label: sortedAvg[sortedAvg.length - 1].label, avg: sortedAvg[sortedAvg.length - 1].avg } : null,
  }
}

// ---------------------------------------------------------------------------
// Mis números
// ---------------------------------------------------------------------------

export type MyPrediction = {
  predicted_home_score: number
  predicted_away_score: number
  points_earned: number | null
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  status: string | null
}

export type MyStats = {
  played: number // pronósticos de partidos terminados
  points: number
  exacts: number
  hits: number // ganador o empate acertado, sin el marcador
  misses: number
  effectiveness: number // % de pronósticos que sumaron algo
  topPredicted: { score: string; count: number }[]
  bestTeam: { team: string; avg: number; matches: number } | null
  worstTeam: { team: string; avg: number; matches: number } | null
}

const MIN_TEAM_MATCHES = 5

export function myStats(preds: MyPrediction[]): MyStats {
  const done = preds.filter(
    (p) => p.status === 'finished' && p.points_earned !== null && typeof p.home_score === 'number' && typeof p.away_score === 'number'
  )
  let points = 0
  let exacts = 0
  let hits = 0
  const predicted = new Map<string, number>()
  const byTeam = new Map<string, { pts: number; n: number }>()

  for (const p of done) {
    const pts = p.points_earned ?? 0
    points += pts
    const exact = p.predicted_home_score === p.home_score && p.predicted_away_score === p.away_score
    if (exact) exacts++
    else if (pts > 0) hits++
    const key = `${p.predicted_home_score}-${p.predicted_away_score}`
    predicted.set(key, (predicted.get(key) || 0) + 1)
    for (const t of [p.home_team, p.away_team]) {
      const row = byTeam.get(t) || { pts: 0, n: 0 }
      row.pts += pts
      row.n++
      byTeam.set(t, row)
    }
  }

  const teams = [...byTeam.entries()]
    .filter(([, v]) => v.n >= MIN_TEAM_MATCHES)
    .map(([team, v]) => ({ team, avg: v.pts / v.n, matches: v.n }))
    .sort((a, b) => b.avg - a.avg || b.matches - a.matches || a.team.localeCompare(b.team, 'es'))

  return {
    played: done.length,
    points,
    exacts,
    hits,
    misses: done.length - exacts - hits,
    effectiveness: done.length ? ((exacts + hits) / done.length) * 100 : 0,
    topPredicted: [...predicted.entries()]
      .map(([score, count]) => ({ score, count }))
      .sort((a, b) => b.count - a.count || a.score.localeCompare(b.score))
      .slice(0, 5),
    bestTeam: teams[0] ?? null,
    worstTeam: teams.length > 1 ? teams[teams.length - 1] : null,
  }
}
