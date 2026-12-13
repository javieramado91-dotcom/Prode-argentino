// Cierre de temporada: qué torneo argentino terminó, cómo terminó y qué viene.
//
// Va en su propio módulo, sin imports, para que los tests lo carguen directo
// (ver "Tests" en AGENTS.md).
//
// Con `closed: true` la app queda "congelada" en el Clausura 2026: el dashboard
// y los torneos solo muestran las fechas de esa temporada aunque el sync traiga
// partidos del 2027, la copa de playoffs queda cerrada con su campeón y se ve el
// resumen del torneo. Un torneo renovado después de la final (start_round
// posterior a SEASON.final.date) no queda congelado: es el próximo torneo del
// grupo. Para abrir la temporada 2027: agregar sus fases en PHASES
// (src/lib/phases.ts) y pasar `closed` a false (o armar la config nueva acá).

export type ClosedSeason = {
  closed: boolean
  key: string
  name: string // "Torneo Clausura 2026"
  short: string // "Clausura 2026"
  // Primera clave de ronda (YYYY-MM-DD) que ya NO es de esta temporada.
  until: string
  champion: string
  runnerUp: string
  final: {
    home: string
    away: string
    homeScore: number
    awayScore: number
    penalties: string
    figure: string
    date: string // YYYY-MM-DD
  }
}

export const SEASON: ClosedSeason = {
  closed: true,
  key: 'clausura-2026',
  name: 'Torneo Clausura 2026',
  short: 'Clausura 2026',
  until: '2027-01-01',
  champion: 'River Plate',
  runnerUp: 'Rosario Central',
  final: {
    home: 'Rosario Central',
    away: 'River Plate',
    homeScore: 0,
    awayScore: 0,
    penalties: 'ganó 4 a 2 por penales',
    figure: 'Santiago Beltrán, el arquero de River, atajó dos penales',
    date: '2026-12-12',
  },
}

// Lo que viene. Fechas del calendario 2027 que publicó la Liga Profesional.
export const NEXT_SEASON = {
  year: 2027,
  tournaments: [
    { name: 'Torneo Apertura 2027', from: '2027-01-24', to: '2027-06-06' },
    { name: 'Torneo Clausura 2027', from: '2027-07-04', to: '2027-12-12' },
  ],
}

export const FAREWELL = {
  title: '¡Gracias por participar!',
  text: 'Nos vemos en 2027 con cosas nuevas y ganas de pasarla bien.',
}

/**
 * ¿Esta ronda es de la temporada cerrada? Con la temporada abierta (closed:
 * false) todo cuenta. Las rondas sin clave quedan afuera igual que antes.
 */
export function inClosedSeason(round: string | null | undefined, season: ClosedSeason = SEASON): boolean {
  if (!round) return false
  if (!season.closed) return true
  return round < season.until
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "2027-01-24" → "24 de enero". Es una fecha de calendario sin hora, así que no
// pasa por la zona horaria (no hace falta fecha.ts).
export function diaDeMes(ymd: string): string {
  const [, m, d] = ymd.split('-').map(Number)
  return `${d} de ${MESES[m - 1]}`
}
