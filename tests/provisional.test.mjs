import assert from 'node:assert/strict'
import test from 'node:test'
import { isProvisionalApiId, linkProvisionals, normalizeTeam, stageFromSlug } from '../src/lib/provisional.ts'
import { buildRoundInfo, planProvisionalMatch, provisionalStageOptions } from '../src/lib/phases.ts'

const prov = (id, home, away, date = '2026-12-06T00:00Z', stage = 'sf') => ({ id, home, away, date, stage })
const espn = (id, home, away, date = '2026-12-06T00:00Z', stage = 'sf') => ({ id, home, away, date, stage })

test('instancia según el slug de ESPN', () => {
  assert.equal(stageFromSlug('clausura---round-of-16'), 'r16')
  assert.equal(stageFromSlug('clausura---quarterfinals'), 'qf')
  assert.equal(stageFromSlug('clausura---semifinals'), 'sf')
  assert.equal(stageFromSlug('clausura---final'), 'final')
  assert.equal(stageFromSlug('torneo-clausura'), null)
})

test('los provisorios usan api_id negativo (schema.sql borra los NULL)', () => {
  assert.equal(isProvisionalApiId(-1764500000000), true)
  assert.equal(isProvisionalApiId(401936353), false)
  assert.equal(isProvisionalApiId(null), false)
})

test('engancha por equipos aunque estén invertidos y con tildes distintas', () => {
  assert.equal(normalizeTeam('  Vélez  Sarsfield '), 'velez sarsfield')
  const { links, deferred } = linkProvisionals(
    [prov('p1', 'River Plate', 'Velez Sarsfield'), prov('p2', 'Boca Juniors', 'Rosario Central')],
    [espn('e1', 'Rosario Central', 'Boca Juniors'), espn('e2', 'Vélez Sarsfield', 'River Plate')]
  )
  assert.deepEqual([...links].sort(), [['e1', 'p2'], ['e2', 'p1']])
  assert.equal(deferred.size, 0)
})

test('si se eligió mal quién pasó por penales, engancha por el otro equipo', () => {
  const { links } = linkProvisionals(
    [prov('p1', 'Vélez Sarsfield', 'River Plate'), prov('p2', 'Boca Juniors', 'Barracas Central')],
    [espn('e1', 'Independiente', 'River Plate'), espn('e2', 'Boca Juniors', 'Rosario Central')]
  )
  assert.equal(links.get('e1'), 'p1')
  assert.equal(links.get('e2'), 'p2')
})

test('la final con rivales "a definir" se engancha por ser la única de su instancia', () => {
  const { links } = linkProvisionals(
    [prov('p1', 'Sf1 Ganador', 'River Plate', '2026-12-13T21:00Z', 'final')],
    [espn('e1', 'TBD', 'TBD', '2026-12-14T00:00Z', 'final')]
  )
  assert.equal(links.get('e1'), 'p1')
})

test('dos semis "a definir" ambiguas no se enganchan ni se insertan (evita duplicados)', () => {
  const { links, deferred } = linkProvisionals(
    [prov('p1', 'River Plate', 'Vélez Sarsfield', '2026-12-05T23:00Z'), prov('p2', 'Boca Juniors', 'Rosario Central', '2026-12-06T23:00Z')],
    [espn('e1', 'TBD', 'TBD', '2026-12-05T20:00Z'), espn('e2', 'TBD', 'TBD', '2026-12-06T20:00Z')]
  )
  assert.equal(links.size, 0)
  assert.deepEqual([...deferred].sort(), ['e1', 'e2'])
})

test('semis "a definir" con la hora exacta del provisorio se enganchan por horario', () => {
  const { links, deferred } = linkProvisionals(
    [prov('p1', 'River Plate', 'Vélez Sarsfield', '2026-12-05T23:00Z'), prov('p2', 'Boca Juniors', 'Rosario Central', '2026-12-06T23:00Z')],
    [espn('e1', 'TBD', 'TBD', '2026-12-06T23:00:00Z'), espn('e2', 'TBD', 'TBD', '2026-12-05T23:00:00Z')]
  )
  assert.equal(links.get('e1'), 'p2')
  assert.equal(links.get('e2'), 'p1')
  assert.equal(deferred.size, 0)
})

test('no toca eventos de otra instancia', () => {
  const { links, deferred } = linkProvisionals(
    [prov('p1', 'River Plate', 'Vélez Sarsfield', '2026-12-05T23:00Z', 'sf')],
    [espn('e1', 'Boca Juniors', 'Lanús', '2026-12-13T23:00Z', 'final')]
  )
  assert.equal(links.size, 0)
  assert.equal(deferred.size, 0)
})

// ---------------------------------------------------------------------------
// Validación de la carga manual (phases.ts)
// ---------------------------------------------------------------------------

const m = (round, home, away, status = 'finished') => ({ round, status, match_date: `${round}T20:00:00Z`, home_team: home, away_team: away })
const hastaCuartos = () => [
  ...Array.from({ length: 15 }, (_, i) => m('2026-11-08', `L${i}`, `V${i}`)),
  ...Array.from({ length: 8 }, (_, i) => m('2026-11-20', `A${i}`, `B${i}`)),
  m('2026-11-28', 'Vélez Sarsfield', 'Independiente'),
  m('2026-11-28', 'Instituto (Córdoba)', 'River Plate'),
  m('2026-11-28', 'Rosario Central', 'Barracas Central'),
  m('2026-11-28', 'Boca Juniors', 'Gimnasia La Plata'),
]
const NOW = Date.parse('2026-11-30T12:00:00Z')
const semi = (home, away, iso = '2026-12-06T00:00:00Z') => ({ stage: 'sf', home, away, kickoff: new Date(iso) })

test('con los cuartos cargados solo se pueden agregar semis', () => {
  assert.deepEqual(provisionalStageOptions(hastaCuartos()).map((o) => o.key), ['sf'])
})

test('la primera semi crea la ronda con el día UTC del partido; la segunda reusa la clave', () => {
  const p1 = planProvisionalMatch(hastaCuartos(), semi('River Plate', 'Vélez Sarsfield'), NOW)
  assert.deepEqual(p1, { ok: true, round: '2026-12-06' })

  const conUna = [...hastaCuartos(), m('2026-12-06', 'River Plate', 'Vélez Sarsfield', 'pending')]
  // Una semi sola se sigue llamando Semifinales (no "Final") y quedan semis o final.
  assert.equal(buildRoundInfo(conUna).get('2026-12-06').label, 'Semifinales')
  assert.deepEqual(provisionalStageOptions(conUna).map((o) => o.key), ['sf', 'final'])
  const p2 = planProvisionalMatch(conUna, semi('Boca Juniors', 'Rosario Central', '2026-12-07T00:00:00Z'), NOW)
  assert.deepEqual(p2, { ok: true, round: '2026-12-06' })
})

test('rechaza cargas inválidas', () => {
  const base = hastaCuartos()
  assert.equal(planProvisionalMatch(base, { ...semi('River Plate', 'Boca Juniors'), stage: 'final' }, NOW).ok, false)
  assert.equal(planProvisionalMatch(base, semi('River Plate', 'River Plate'), NOW).ok, false)
  assert.equal(planProvisionalMatch(base, semi('River Plate', 'Boca Juniors', '2026-11-29T00:00:00Z'), NOW).ok, false)

  const conUna = [...base, m('2026-12-06', 'River Plate', 'Vélez Sarsfield', 'pending')]
  assert.equal(planProvisionalMatch(conUna, semi('River Plate', 'Boca Juniors'), NOW).ok, false)

  const llenas = [...conUna, m('2026-12-06', 'Boca Juniors', 'Rosario Central', 'pending')]
  assert.deepEqual(provisionalStageOptions(llenas).map((o) => o.key), ['final'])
  assert.equal(planProvisionalMatch(llenas, semi('Independiente', 'Barracas Central'), NOW).ok, false)
})
