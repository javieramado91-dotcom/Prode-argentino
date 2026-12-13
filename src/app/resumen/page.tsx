import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import TopNav from '@/components/TopNav/TopNav'
import SeasonReport from '@/components/SeasonReport/SeasonReport'
import styles from '@/components/SeasonReport/SeasonReport.module.css'
import type { RoundScore } from '@/lib/awards'
import { SEASON } from '@/lib/season'
import { buildReport, type ReportMatchRow, type ReportPrediction } from './buildReport'

export const dynamic = 'force-dynamic'

type GroupLite = { id: string; name: string; start_round: string | null }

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

  const report = buildReport({
    matches: (matchData || []) as ReportMatchRow[],
    scores: (scoreData || []) as RoundScore[],
    members: ((memberData || []) as { user_id: string; display_name: string }[]).map((r) => ({ id: r.user_id, name: r.display_name })),
    myPredictions: (predData || []) as ReportPrediction[],
    scopeName,
  })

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
      <SeasonReport {...report} meId={user.id} />
    </main>
  )
}
