import assert from 'node:assert/strict'
import test from 'node:test'
import { footballStats, prodeStats, myStats } from '../src/lib/report.ts'
import { inClosedSeason, SEASON } from '../src/lib/season.ts'
import { isPlayoffRound } from '../src/lib/phases.ts'

const m = (home, away, hs, as, status = 'finished', round = '2026-10-01') => ({
  home_team: home, away_team: away, home_score: hs, away_score: as, status, round, match_date: `${round}T20:00:00Z`,
})

test('footballStats cuenta goles, resultados, goleada y marcadores', () => {
  const s = footballStats([
    m('River', 'Independiente', 6, 1),
    m('Central', 'Boca', 2, 0),
    m('Boca', 'River', 1, 1),
    m('Central', 'River', 0, 0),
    m('Boca', 'Central', 0, 2),
    m('Lanús', 'Boca', null, null, 'pending'),
  ])
  assert.equal(s.played, 5)
  assert.equal(s.goals, 13)
  assert.equal(s.homeWins, 2)
  assert.equal(s.awayWins, 1)
  assert.equal(s.draws, 2)
  assert.deepEqual(
    { h: s.biggestWin.home, a: s.biggestWin.away, hs: s.biggestWin.homeScore },
    { h: 'River', a: 'Independiente', hs: 6 }
  )
  // 2-0 y 0-2 son el mismo marcador
  assert.deepEqual(s.topScorelines[0], { score: '2-0', count: 2 })
  assert.equal(s.teams[0].team, 'River')
  assert.equal(s.teams[0].gf, 7)
  assert.equal(s.bestDefense.team, 'Central')
})

test('footballStats sin partidos no divide por cero', () => {
  const s = footballStats([])
  assert.equal(s.played, 0)
  assert.equal(s.avgGoals, 0)
  assert.equal(s.biggestWin, null)
  assert.equal(s.bestDefense, null)
})

test('prodeStats arma la carrera acumulada y los destacados', () => {
  const rounds = [
    { round: 'r1', label: 'Fecha 1', short: 'F1' },
    { round: 'r2', label: 'Fecha 2', short: 'F2' },
    { round: 'r3', label: 'Final', short: 'Final' },
  ]
  const sc = (round, user_id, display_name, points, exacts = 0) => ({ round, user_id, display_name, points, exacts })
  const s = prodeStats(
    [sc('r1', 'a', 'Ana', 9, 1), sc('r1', 'b', 'Beto', 3), sc('r2', 'a', 'Ana', 3), sc('r2', 'b', 'Beto', 12, 2), sc('r3', 'b', 'Beto', 0), sc('zz', 'a', 'Ana', 99)],
    rounds
  )
  assert.equal(s.players[0].name, 'Beto')
  assert.deepEqual(s.players[0].cumulative, [3, 15, 15])
  assert.deepEqual(s.players[1].perRound, [9, 3, null]) // Ana no jugó la final
  assert.deepEqual(s.players[1].cumulative, [9, 12, 12])
  assert.equal(s.totalPoints, 27) // la ronda "zz" no es del ámbito
  assert.deepEqual(s.bestSingle, { name: 'Beto', points: 12, label: 'Fecha 2' })
  assert.equal(s.easiest.label, 'Fecha 2')
  assert.equal(s.hardest.label, 'Final')
})

test('myStats separa exactos, aciertos y errores', () => {
  const p = (ph, pa, hs, as, pts, home = 'River', away = 'Boca') => ({
    predicted_home_score: ph, predicted_away_score: pa, points_earned: pts, home_team: home, away_team: away, home_score: hs, away_score: as, status: 'finished',
  })
  const s = myStats([p(1, 0, 1, 0, 6), p(2, 0, 1, 0, 3), p(1, 1, 2, 0, 0), p(1, 0, 1, 0, 12), { ...p(1, 0, null, null, null), status: 'pending' }])
  assert.equal(s.played, 4)
  assert.equal(s.exacts, 2)
  assert.equal(s.hits, 1)
  assert.equal(s.misses, 1)
  assert.equal(s.points, 21)
  assert.equal(s.effectiveness, 75)
  assert.deepEqual(s.topPredicted[0], { score: '1-0', count: 2 })
  assert.equal(s.bestTeam, null) // menos de 5 partidos por equipo
})

test('la temporada cerrada deja afuera las rondas del 2027', () => {
  assert.equal(SEASON.closed, true)
  assert.equal(inClosedSeason('2026-12-12'), true)
  assert.equal(inClosedSeason('2027-01-24'), false)
  assert.equal(inClosedSeason(null), false)
  assert.equal(inClosedSeason('2027-01-24', { ...SEASON, closed: false }), true)
  // Los cruces del Clausura siguen siendo playoffs; el 2027 ya no.
  assert.equal(isPlayoffRound('2026-12-12'), true)
  assert.equal(isPlayoffRound('2027-01-24'), false)
})

test('diaDeMes escribe la fecha de calendario sin correrla de día', async () => {
  const { diaDeMes } = await import('../src/lib/season.ts')
  assert.equal(diaDeMes('2027-01-24'), '24 de enero')
  assert.equal(diaDeMes('2027-12-12'), '12 de diciembre')
})
