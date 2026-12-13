// Fases del torneo argentino (Fase de Grupos → Playoffs) y nombres de cada ronda.
//
// Las fases se definen por fecha de corte sobre la clave `round` de los partidos
// (YYYY-MM-DD del primer partido de la fecha). No requiere cambios en la base:
// los puntos por fecha ya vienen de get_round_scores / get_group_round_scores y
// acá solo se agrupan por fase.
//
// Para una temporada nueva alcanza con agregar sus fases a PHASES.

import type { RoundScore } from './awards'

export type PhaseKind = 'regular' | 'playoffs'

export type PhaseDef = {
  key: string
  kind: PhaseKind
  name: string // "Fase de Grupos" | "Playoffs"
  season: string // "Torneo Clausura 2026"
  from: string // round >= from (inclusive)
  to: string | null // round < to (exclusivo); null = abierta
}

export const PHASES: PhaseDef[] = [
  {
    key: 'clausura-2026-grupos',
    kind: 'regular',
    name: 'Fase de Grupos',
    season: 'Torneo Clausura 2026',
    from: '2026-07-01',
    to: '2026-11-15',
  },
  {
    key: 'clausura-2026-playoffs',
    kind: 'playoffs',
    name: 'Playoffs',
    season: 'Torneo Clausura 2026',
    from: '2026-11-15',
    // Cerrada: el Clausura 2026 terminó con la final del 12/12. Lo que traiga el
    // sync del 2027 no es parte de estos playoffs (ver src/lib/season.ts).
    to: '2027-01-01',
  },
]

export function phaseDefOf(round: string | null | undefined): PhaseDef | null {
  if (!round) return null
  return PHASES.find((p) => round >= p.from && (p.to === null || round < p.to)) ?? null
}

// ¿Esta clave de fecha pertenece a una fase de playoffs? (la usa el sync para
// no mezclar los cruces con las fechas regulares al agrupar).
export function isPlayoffRound(round: string | null | undefined): boolean {
  return phaseDefOf(round)?.kind === 'playoffs'
}

// ---------------------------------------------------------------------------
// Instancias de playoffs
// ---------------------------------------------------------------------------

export type StageKey = 'r32' | 'r16' | 'qf' | 'sf' | 'final'

export const STAGES: { key: StageKey; name: string; short: string; size: number }[] = [
  { key: 'r32', name: 'Dieciseisavos de final', short: '16avos', size: 16 },
  { key: 'r16', name: 'Octavos de final', short: 'Octavos', size: 8 },
  { key: 'qf', name: 'Cuartos de final', short: 'Cuartos', size: 4 },
  { key: 'sf', name: 'Semifinales', short: 'Semis', size: 2 },
  { key: 'final', name: 'Final', short: 'Final', size: 1 },
]

// Cuadro que se muestra en la UI (el Clausura arranca en octavos).
export const BRACKET: StageKey[] = ['r16', 'qf', 'sf', 'final']

// Instancia de una ronda de playoffs. Las instancias van en orden (octavos →
// cuartos → semis → final), así que cada ronda es la que sigue a la anterior.
// Mirar solo la cantidad de partidos no alcanza: ESPN a veces publica una
// instancia incompleta (una semi con rivales definidos y la otra todavía no) y
// "1 partido" se confundiría con la Final. La primera ronda de la fase sí se
// reconoce por tamaño, porque no hay una anterior contra la cual ubicarla.
function nextStageIndex(prev: number | null, n: number): number | null {
  if (n <= 0) return null
  if (prev === null) {
    const exact = STAGES.findIndex((s) => s.size === n)
    if (exact >= 0) return exact
    // Instancia publicada a medias: la más chica que todavía la contiene.
    for (let i = STAGES.length - 1; i >= 0; i--) if (STAGES[i].size >= n) return i
    return null
  }
  const next = prev + 1
  return next < STAGES.length && STAGES[next].size >= n ? next : null
}

// ---------------------------------------------------------------------------
// Etiquetas por fecha / ronda
// ---------------------------------------------------------------------------

export type RoundInfo = {
  round: string
  phaseKey: string | null
  kind: PhaseKind
  label: string // "Fecha 7" | "Octavos de final"
  short: string // "F7" | "Octavos"
  number: number | null // número de fecha dentro de la fase regular
  stage: StageKey | null
}

type MatchLite = { round: string | null; status?: string | null; match_date?: string | null }

/**
 * Arma el nombre de cada fecha. Las fechas regulares se numeran dentro de su
 * fase (Fecha 1..16) y las de playoffs se nombran por la cantidad de partidos
 * de la ronda (8 = Octavos, 4 = Cuartos, 2 = Semis, 1 = Final).
 */
export function buildRoundInfo(matches: MatchLite[]): Map<string, RoundInfo> {
  const counts = new Map<string, number>()
  for (const m of matches) {
    if (!m.round) continue
    counts.set(m.round, (counts.get(m.round) || 0) + 1)
  }
  const rounds = [...counts.keys()].sort()

  const seqByPhase = new Map<string, number>()
  // Última instancia asignada en cada fase de playoffs (índice en STAGES).
  const lastStage = new Map<string, number>()
  const out = new Map<string, RoundInfo>()
  for (const round of rounds) {
    const def = phaseDefOf(round)
    const phaseKey = def?.key ?? null
    const seq = (seqByPhase.get(phaseKey ?? '-') || 0) + 1
    seqByPhase.set(phaseKey ?? '-', seq)

    if (def?.kind === 'playoffs') {
      const idx = nextStageIndex(lastStage.get(def.key) ?? null, counts.get(round) || 0)
      const st = idx === null ? null : STAGES[idx]
      if (st && idx !== null) {
        lastStage.set(def.key, idx)
        out.set(round, { round, phaseKey, kind: 'playoffs', label: st.name, short: st.short, number: null, stage: st.key })
      } else {
        out.set(round, { round, phaseKey, kind: 'playoffs', label: `Playoffs · Ronda ${seq}`, short: `R${seq}`, number: null, stage: null })
      }
      continue
    }

    out.set(round, { round, phaseKey, kind: 'regular', label: `Fecha ${seq}`, short: `F${seq}`, number: seq, stage: null })
  }
  return out
}

export function roundLabel(info: Map<string, RoundInfo>, round: string | null | undefined): string {
  if (!round) return 'Fecha'
  return info.get(round)?.label ?? 'Fecha'
}

/**
 * ¿Terminó el torneo argentino? ESPN no da un flag de fin, y "no quedan
 * partidos sin finalizar" no alcanza: entre una instancia y la siguiente ESPN
 * tarda días en publicar los cruces (los rivales salen de la ronda anterior), y
 * en ese hueco todo lo cargado está finalizado. Así se dio por terminado el
 * Clausura 2026 con las semis y la final por jugar.
 *
 * Termina cuando no queda nada pendiente Y la última fase está cerrada de
 * verdad: si son playoffs, con la Final jugada; si es una fase regular a la que
 * le siguen playoffs (`to` definido), nunca (faltan los playoffs).
 */
export function tournamentEnded(matches: MatchLite[], info: Map<string, RoundInfo> = buildRoundInfo(matches)): boolean {
  if (matches.length === 0) return false
  if (matches.some((m) => m.status !== 'finished')) return false
  const last = [...info.keys()].sort().pop()
  const def = phaseDefOf(last)
  // Temporada sin fases configuradas en PHASES: no hay más información.
  if (!def) return true
  if (def.kind === 'regular') return def.to === null
  return [...info.values()].some((r) => r.phaseKey === def.key && r.stage === 'final')
}

// ---------------------------------------------------------------------------
// Partidos provisorios (los carga un admin antes de que ESPN publique el cruce)
// ---------------------------------------------------------------------------

type MatchWithTeams = MatchLite & { home_team?: string | null; away_team?: string | null }

// Instancias de la fase de playoffs en curso: la última con datos y su ronda.
function playoffStagesPresent(matches: MatchLite[]) {
  const info = buildRoundInfo(matches)
  const last = [...info.keys()].sort().pop()
  const def = phaseDefOf(last)
  if (!def || def.kind !== 'playoffs') return null
  const present = new Map<StageKey, { round: string; count: number }>()
  let lastIdx = -1
  let lastRound = ''
  for (const r of info.values()) {
    if (r.phaseKey !== def.key) continue
    if (r.round > lastRound) lastRound = r.round
    if (!r.stage) continue
    const count = matches.filter((m) => m.round === r.round).length
    present.set(r.stage, { round: r.round, count })
    lastIdx = Math.max(lastIdx, STAGES.findIndex((s) => s.key === r.stage))
  }
  return { def, info, present, lastIdx, lastRound }
}

/**
 * Instancias que se pueden cargar a mano: la última que ya tiene partidos, si
 * todavía le faltan (ej. una semi cargada y la otra no), y la siguiente.
 * No se puede saltear una (cargar la final sin semis): la instancia de cada
 * ronda se deduce del orden, y una ronda salteada se nombraría mal.
 */
export function provisionalStageOptions(matches: MatchLite[]): { key: StageKey; name: string }[] {
  const ctx = playoffStagesPresent(matches)
  if (!ctx || ctx.lastIdx < 0) return []
  const out: { key: StageKey; name: string }[] = []
  const last = STAGES[ctx.lastIdx]
  if ((ctx.present.get(last.key)?.count ?? 0) < last.size) out.push({ key: last.key, name: last.name })
  const next = STAGES[ctx.lastIdx + 1]
  if (next) out.push({ key: next.key, name: next.name })
  return out
}

export type ProvisionalPlan = { ok: true; round: string } | { ok: false; error: string }

/**
 * Valida un partido provisorio y le asigna la clave de ronda (`round`):
 * - Si la instancia ya tiene partidos, la misma clave (las dos semis juntas).
 * - Si es nueva, el día UTC del partido, igual que hace el sync con ESPN. Tiene
 *   que quedar después de la última ronda: la instancia se deduce del orden.
 */
export function planProvisionalMatch(
  matches: MatchWithTeams[],
  input: { stage: string; home: string; away: string; kickoff: Date },
  now: number = Date.now()
): ProvisionalPlan {
  const ctx = playoffStagesPresent(matches)
  const options = provisionalStageOptions(matches)
  const opt = options.find((o) => o.key === input.stage)
  if (!ctx || !opt) {
    return {
      ok: false,
      error: options.length
        ? `Solo se pueden cargar partidos de: ${options.map((o) => o.name).join(' o ')}.`
        : 'No hay una instancia de playoffs para completar.',
    }
  }
  const home = input.home.trim()
  const away = input.away.trim()
  if (!home || !away) return { ok: false, error: 'Elegí los dos equipos.' }
  if (home === away) return { ok: false, error: 'Local y visitante no pueden ser el mismo equipo.' }
  const t = input.kickoff.getTime()
  if (!Number.isFinite(t)) return { ok: false, error: 'La fecha y hora no son válidas.' }
  if (t <= now) return { ok: false, error: 'El partido tiene que ser a futuro (si no, no se puede pronosticar).' }

  const existing = ctx.present.get(opt.key)
  if (existing) {
    const size = STAGES.find((s) => s.key === opt.key)!.size
    if (existing.count >= size) return { ok: false, error: `${opt.name} ya tiene sus ${size} partidos.` }
    const busy = matches.some(
      (m) => m.round === existing.round && (m.home_team === home || m.away_team === home || m.home_team === away || m.away_team === away)
    )
    if (busy) return { ok: false, error: `Alguno de los dos equipos ya tiene partido en ${opt.name}.` }
    return { ok: true, round: existing.round }
  }

  const round = input.kickoff.toISOString().slice(0, 10)
  if (round <= ctx.lastRound) {
    const prev = ctx.info.get(ctx.lastRound)?.label ?? 'la ronda anterior'
    return { ok: false, error: `${opt.name} tiene que jugarse después de ${prev}.` }
  }
  if (phaseDefOf(round)?.key !== ctx.def.key) return { ok: false, error: 'La fecha cae fuera de los playoffs.' }
  return { ok: true, round }
}

// Versión serializable (para pasar de server a client components).
export function roundLabelRecord(info: Map<string, RoundInfo>): Record<string, string> {
  const rec: Record<string, string> = {}
  for (const [k, v] of info) rec[k] = v.label
  return rec
}

// ---------------------------------------------------------------------------
// Fases con datos
// ---------------------------------------------------------------------------

export type PhaseInfo = {
  def: PhaseDef
  rounds: string[] // ordenadas cronológicamente
  started: boolean // algún partido ya empezó
  complete: boolean // todos los partidos de la fase finalizados
  firstDate: string | null
  lastDate: string | null
  matchCount: number
  finishedCount: number
}

export function buildPhases(matches: MatchLite[], now: number = Date.now()): PhaseInfo[] {
  const byPhase = new Map<string, MatchLite[]>()
  for (const m of matches) {
    const def = phaseDefOf(m.round)
    if (!def) continue
    if (!byPhase.has(def.key)) byPhase.set(def.key, [])
    byPhase.get(def.key)!.push(m)
  }
  const out: PhaseInfo[] = []
  for (const def of PHASES) {
    const ms = byPhase.get(def.key)
    if (!ms || ms.length === 0) continue
    const dates = ms.map((m) => m.match_date || '').filter(Boolean).sort()
    out.push({
      def,
      rounds: [...new Set(ms.map((m) => m.round as string))].sort(),
      started: ms.some((m) => m.status !== 'pending' || (m.match_date ? new Date(m.match_date).getTime() <= now : false)),
      complete: ms.every((m) => m.status === 'finished'),
      firstDate: dates[0] ?? null,
      lastDate: dates[dates.length - 1] ?? null,
      matchCount: ms.length,
      finishedCount: ms.filter((m) => m.status === 'finished').length,
    })
  }
  return out
}

// Estado de cada instancia del cuadro de playoffs (para el encabezado).
export type BracketStage = {
  key: StageKey
  name: string
  short: string
  size: number
  status: 'done' | 'live' | 'next' | 'tbd'
  firstDate: string | null
  lastDate: string | null
}

export function bracketStatus(
  matches: (MatchLite & { match_date?: string | null })[],
  info: Map<string, RoundInfo>,
  phaseKey: string,
  now: number = Date.now()
): BracketStage[] {
  return BRACKET.map((key) => {
    const st = STAGES.find((s) => s.key === key)!
    const ms = matches.filter((m) => {
      const ri = m.round ? info.get(m.round) : null
      return ri?.phaseKey === phaseKey && ri.stage === key
    })
    const dates = ms.map((m) => m.match_date || '').filter(Boolean).sort()
    let status: BracketStage['status'] = 'tbd'
    if (ms.length > 0) {
      const allDone = ms.every((m) => m.status === 'finished')
      const started = ms.some((m) => m.status !== 'pending' || (m.match_date ? new Date(m.match_date).getTime() <= now : false))
      status = allDone ? 'done' : started ? 'live' : 'next'
    }
    return { key, name: st.name, short: st.short, size: st.size, status, firstDate: dates[0] ?? null, lastDate: dates[dates.length - 1] ?? null }
  })
}

// ---------------------------------------------------------------------------
// Tablas por fase
// ---------------------------------------------------------------------------

export type Standing = {
  userId: string
  name: string
  points: number
  exacts: number
  roundsPlayed: number
}

/**
 * Tabla de una fase: suma los puntos y exactos de las fechas de esa fase.
 * `members` agrega a los que todavía no sumaron (aparecen con 0).
 * Orden: puntos, y a igual puntaje gana el que más resultados exactos tiene.
 */
export function phaseStandings(
  scores: RoundScore[],
  rounds: Iterable<string>,
  members: { id: string; name: string }[] = []
): Standing[] {
  const set = new Set(rounds)
  const map = new Map<string, Standing>()
  for (const m of members) {
    map.set(m.id, { userId: m.id, name: m.name, points: 0, exacts: 0, roundsPlayed: 0 })
  }
  for (const s of scores) {
    if (!set.has(s.round)) continue
    const row = map.get(s.user_id) || { userId: s.user_id, name: s.display_name, points: 0, exacts: 0, roundsPlayed: 0 }
    row.points += Number(s.points) || 0
    row.exacts += Number(s.exacts) || 0
    row.roundsPlayed += 1
    row.name = s.display_name || row.name
    map.set(s.user_id, row)
  }
  return [...map.values()].sort(
    (a, b) => b.points - a.points || b.exacts - a.exacts || a.name.localeCompare(b.name, 'es')
  )
}

// Posición con empates (mismos puntos y mismos exactos comparten puesto).
export function standingPositions(rows: { points: number; exacts: number }[]): number[] {
  const pos: number[] = []
  rows.forEach((r, i) => {
    if (i > 0 && r.points === rows[i - 1].points && r.exacts === rows[i - 1].exacts) pos.push(pos[i - 1])
    else pos.push(i + 1)
  })
  return pos
}

// Matriz jugador × fecha (para el historial de la fase): puntos por fecha.
export function pointsMatrix(scores: RoundScore[], rounds: string[]): Map<string, Map<string, { points: number; exacts: number }>> {
  const set = new Set(rounds)
  const out = new Map<string, Map<string, { points: number; exacts: number }>>()
  for (const s of scores) {
    if (!set.has(s.round)) continue
    if (!out.has(s.user_id)) out.set(s.user_id, new Map())
    out.get(s.user_id)!.set(s.round, { points: Number(s.points) || 0, exacts: Number(s.exacts) || 0 })
  }
  return out
}
