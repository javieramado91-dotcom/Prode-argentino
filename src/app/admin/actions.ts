'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { notifyUserApproved } from '@/lib/notify';
import { planProvisionalMatch } from '@/lib/phases';
import { isProvisionalApiId, newProvisionalApiId } from '@/lib/provisional';
import { desdeHoraAR } from '@/lib/fecha';

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autorizado');

  const { data: profile } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (!profile?.is_admin) throw new Error('Prohibido');
  return supabase;
}

export async function approveUser(formData: FormData) {
  const supabase = await requireAdmin();
  const userId = formData.get('userId') as string;

  // Pasa por la RPC (SECURITY DEFINER) en vez de un UPDATE directo: la tabla
  // `users` ya no acepta escrituras de `is_approved` desde una sesión normal,
  // porque eso era también la puerta para auto-asignarse `is_admin`.
  const { data, error } = await supabase.rpc('admin_approve_user', { uid: userId });

  if (error) throw new Error(error.message);

  const updated = data?.[0];

  // Avisar al usuario por email que ya puede ingresar. Si el envío falla o el
  // mailer no está configurado, NO rompemos la aprobación (ya quedó aprobado).
  if (updated?.email) {
    await notifyUserApproved(updated.email, updated.display_name);
  }

  revalidatePath('/admin');
  revalidatePath('/dashboard');
}

// Elimina un usuario por completo (perfil, pronósticos, membresías y cuenta).
export async function deleteUser(formData: FormData) {
  const supabase = await requireAdmin();
  const userId = formData.get('userId') as string;

  const { error } = await supabase.rpc('admin_delete_user', { uid: userId });
  if (error) throw new Error(error.message);
  revalidatePath('/admin');
  revalidatePath('/dashboard');
}

// Marca un partido como "Partido de la Fecha" (vale doble). Solo uno por ronda:
// primero limpia el destacado de esa ronda y luego marca el elegido.
export async function toggleFeatured(formData: FormData) {
  const supabase = await requireAdmin();
  const matchId = formData.get('matchId') as string;

  const { data: match } = await supabase
    .from('matches')
    .select('round, featured')
    .eq('id', matchId)
    .single();
  if (!match) throw new Error('Partido no encontrado');

  // Desmarca todos los de la misma ronda. Con `round` nulo, `.eq('round', null)`
  // no filtra lo que uno espera en PostgREST: usamos `.is()` para ese caso.
  const sameRound = supabase.from('matches').update({ featured: false });
  await (match.round === null
    ? sameRound.is('round', null)
    : sameRound.eq('round', match.round));

  // Si no estaba destacado, lo destaca (si ya lo estaba, queda desmarcado).
  if (!match.featured) {
    await supabase.from('matches').update({ featured: true }).eq('id', matchId);
  }

  // Los puntos cambian según el x2: recalcular.
  await supabase.rpc('recalculate_points');
  revalidatePath('/admin');
  revalidatePath('/dashboard');
}

// ---------------------------------------------------------------------------
// Partidos provisorios de playoffs
// ---------------------------------------------------------------------------
// ESPN publica cada instancia recién cuando se conocen los rivales. Para que se
// pueda pronosticar antes, el admin carga el cruce a mano y el sync lo engancha
// con el evento de ESPN cuando aparece (ver src/lib/provisional.ts).
// La escritura la autoriza la base (política matches_admin_write); requireAdmin
// es solo para devolver un error claro.

export type ProvisionalState = { error?: string; ok?: string } | null;

export async function addProvisionalMatch(
  _prev: ProvisionalState,
  formData: FormData
): Promise<ProvisionalState> {
  const supabase = await requireAdmin();
  const stage = String(formData.get('stage') || '');
  const home = String(formData.get('home') || '');
  const away = String(formData.get('away') || '');
  const kickoff = desdeHoraAR(String(formData.get('kickoff') || ''));
  if (!kickoff) return { error: 'Completá la fecha y la hora del partido.' };

  const { data: matches, error: readError } = await supabase
    .from('matches')
    .select('round, status, match_date, home_team, away_team, home_logo, away_logo')
    .order('match_date', { ascending: true });
  if (readError) return { error: readError.message };

  const plan = planProvisionalMatch(matches || [], { stage, home, away, kickoff });
  if (!plan.ok) return { error: plan.error };

  // El escudo, del último partido de cada equipo (ESPN no lo da hasta publicar).
  const logoOf = (team: string) => {
    for (const m of [...(matches || [])].reverse()) {
      if (m.home_team === team && m.home_logo) return m.home_logo;
      if (m.away_team === team && m.away_logo) return m.away_logo;
    }
    return null;
  };

  const { error } = await supabase.from('matches').insert({
    api_id: newProvisionalApiId(),
    home_team: home.trim(),
    away_team: away.trim(),
    home_logo: logoOf(home.trim()),
    away_logo: logoOf(away.trim()),
    match_date: kickoff.toISOString(),
    round: plan.round,
    status: 'pending',
  });
  if (error) return { error: error.message };

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  return { ok: `Listo: ${home} vs ${away} ya se puede pronosticar.` };
}

// Borra un partido provisorio (por ejemplo, cargado con un error). Solo los
// provisorios: los de ESPN los maneja el sync. Se llevan sus pronósticos.
export async function deleteProvisionalMatch(formData: FormData) {
  const supabase = await requireAdmin();
  const matchId = formData.get('matchId') as string;

  const { data: match } = await supabase.from('matches').select('api_id').eq('id', matchId).single();
  if (!match) throw new Error('Partido no encontrado');
  if (!isProvisionalApiId(match.api_id)) throw new Error('Solo se pueden borrar partidos provisorios.');

  const { error } = await supabase.from('matches').delete().eq('id', matchId);
  if (error) throw new Error(error.message);
  await supabase.rpc('recalculate_points');
  revalidatePath('/admin');
  revalidatePath('/dashboard');
}
