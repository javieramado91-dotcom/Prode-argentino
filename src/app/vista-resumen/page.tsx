// RAMA DE PRUEBA, NO MERGEAR: muestra el resumen con datos anónimos para revisarlo sin iniciar sesión.
import SeasonReport from '@/components/SeasonReport/SeasonReport'
import SeasonClosed from '@/components/SeasonClosed/SeasonClosed'
import { buildReport } from '../resumen/buildReport'
import { buildScopeData } from '@/lib/phaseData'
import fixture from './fixture.json'

export default function Vista() {
  const report = buildReport({
    matches: fixture.matches,
    scores: fixture.scores,
    members: fixture.members,
    myPredictions: fixture.preds,
    scopeName: 'MUNICOPA',
  })
  const scope = buildScopeData({ matches: fixture.matches, scores: fixture.scores, members: fixture.members, context: 'MUNICOPA' })
  return (
    <main style={{ padding: '0 2rem 2rem', maxWidth: '1000px', margin: '0 auto' }}>
      <div style={{ height: 24 }} />
      <SeasonClosed context="MUNICOPA" playoffRows={scope.playoffRows} generalRows={scope.general} reportHref="#" isGroup />
      <SeasonReport {...report} meId="u3" />
    </main>
  )
}
