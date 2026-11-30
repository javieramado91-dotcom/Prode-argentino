// Partidos provisorios de playoffs: los carga un admin antes de que ESPN
// publique el cruce, y la sincronización los "engancha" al evento de ESPN
// cuando aparece.
//
// Por qué hace falta: ESPN publica cada instancia recién cuando se conocen los
// rivales, a veces pocos días antes. Para poder pronosticar antes, el admin
// carga el partido a mano. Pero el sync identifica los partidos por `api_id`
// (el id de ESPN): sin el enganche, el evento de ESPN entraría como un partido
// NUEVO y los pronósticos quedarían colgados del provisorio, sin sumar puntos.
//
// El provisorio lleva un `api_id` NEGATIVO, no NULL: `schema.sql` borra los
// partidos con `api_id` NULL (y sus pronósticos) cada vez que se corre.
//
// Va en su propio módulo, sin imports, para que los tests lo carguen directo
// (el runner no resuelve alias ni rutas sin extensión).

export type StageKeyLite = 'r32' | 'r16' | 'qf' | 'sf' | 'final'

export function isProvisionalApiId(apiId: number | string | null | undefined): boolean {
  if (apiId === null || apiId === undefined || apiId === '') return false
  return Number(apiId) < 0
}

// Negativo y único en la práctica (milisegundos). El índice único de api_id
// rechazaría un choque igual.
export function newProvisionalApiId(now: number = Date.now()): number {
  return -now
}

// Instancia según el slug de ESPN: 'clausura---round-of-16',
// 'clausura---quarterfinals', 'clausura---semifinals', 'clausura---final'.
export function stageFromSlug(slug: string | null | undefined): StageKeyLite | null {
  if (!slug) return null
  if (/semifinal/.test(slug)) return 'sf'
  if (/quarterfinal/.test(slug)) return 'qf'
  if (/round-of-16/.test(slug)) return 'r16'
  if (/round-of-32/.test(slug)) return 'r32'
  if (/(^|-)final$/.test(slug)) return 'final'
  return null
}

// "Unión (Santa Fe)" ≡ "union (santa fe)": sin tildes, minúsculas, espacios simples.
export function normalizeTeam(name: string | null | undefined): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export type LinkCandidate = {
  id: string
  home: string
  away: string
  date: string
  stage: StageKeyLite | null
}

type Pass = (p: LinkCandidate, e: LinkCandidate) => boolean

const teamsOf = (m: LinkCandidate) => [normalizeTeam(m.home), normalizeTeam(m.away)]
const sameStage = (p: LinkCandidate, e: LinkCandidate) => p.stage !== null && p.stage === e.stage

// De más seguro a menos seguro. Cada pasada solo engancha pares que se eligen
// mutuamente sin ambigüedad (un candidato de cada lado).
const PASSES: Pass[] = [
  // 1) Los mismos dos equipos (en cualquier orden de local/visitante).
  (p, e) => {
    const [a, b] = teamsOf(p)
    const [c, d] = teamsOf(e)
    return (a === c && b === d) || (a === d && b === c)
  },
  // 2) Misma instancia y un equipo en común: el admin eligió mal quién pasó
  //    por penales, pero el otro equipo identifica el cruce.
  (p, e) => sameStage(p, e) && teamsOf(p).some((t) => teamsOf(e).includes(t)),
  // 3) Misma instancia y misma hora de inicio (ESPN con rivales "a definir").
  (p, e) => sameStage(p, e) && new Date(p.date).getTime() === new Date(e.date).getTime(),
  // 4) Misma instancia y es el único que queda de cada lado (típico: la final).
  (p, e) => sameStage(p, e),
]

/**
 * Empareja partidos provisorios con eventos de playoffs de ESPN que todavía no
 * están en la base.
 *
 * - `links`: evento de ESPN → provisorio. Hay que pasarle el id de ESPN al
 *   provisorio ANTES del upsert, así el upsert lo actualiza en vez de duplicarlo.
 * - `deferred`: eventos que no se pudieron enganchar pero cuya instancia todavía
 *   tiene provisorios sin enganchar. NO se insertan en esta sincronización:
 *   seguramente son el mismo partido con datos que todavía no coinciden (rivales
 *   "a definir") y meterlos crearía un duplicado. Se reintenta en el próximo sync.
 */
export function linkProvisionals(
  provisionals: LinkCandidate[],
  events: LinkCandidate[]
): { links: Map<string, string>; deferred: Set<string> } {
  const links = new Map<string, string>()
  const usedProv = new Set<string>()

  for (const pass of PASSES) {
    let changed = true
    // Repetir la pasada: un enganche puede dejar a otro par sin ambigüedad.
    while (changed) {
      changed = false
      const freeEvents = events.filter((e) => !links.has(e.id))
      const freeProvs = provisionals.filter((p) => !usedProv.has(p.id))
      for (const e of freeEvents) {
        if (links.has(e.id)) continue
        const candidates = freeProvs.filter((p) => !usedProv.has(p.id) && pass(p, e))
        if (candidates.length !== 1) continue
        const p = candidates[0]
        const rivals = freeEvents.filter((x) => !links.has(x.id) && pass(p, x))
        if (rivals.length !== 1) continue
        links.set(e.id, p.id)
        usedProv.add(p.id)
        changed = true
      }
    }
  }

  const pendingStages = new Set(
    provisionals.filter((p) => !usedProv.has(p.id) && p.stage).map((p) => p.stage as StageKeyLite)
  )
  const deferred = new Set(
    events.filter((e) => !links.has(e.id) && e.stage && pendingStages.has(e.stage)).map((e) => e.id)
  )
  return { links, deferred }
}
