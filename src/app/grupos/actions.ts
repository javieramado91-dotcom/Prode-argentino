'use server';

import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { tournamentEnded } from '@/lib/phases';

export type UserMatch = { id: string; display_name: string };

// Busca personas por nombre para sumar al torneo (solo miembros; excluye a los
// que ya están). Devuelve hasta 10 coincidencias.
export async function searchUsersForGroup(groupId: string, query: string): Promise<UserMatch[]> {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Debés iniciar sesión.');

  const { data, error } = await supabase.rpc('search_users_for_group', { gid: groupId, q });
  if (error) {
    console.error('search_users_for_group:', error.message);
    throw new Error('No se pudo buscar usuarios.');
  }
  return data || [];
}

export type GroupPrediction = {
  display_name: string
  predicted_home_score: number
  predicted_away_score: number
  points_earned: number | null
}

// Pronósticos de un partido, SOLO de los miembros de este torneo (y solo si el
// partido ya empezó). Así cada uno ve a sus contrincantes, no a todos.
export async function getGroupMatchPredictions(
  groupId: string,
  matchId: string
): Promise<GroupPrediction[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Debés iniciar sesión.')

  const { data, error } = await supabase.rpc('get_group_match_predictions', {
    gid: groupId,
    mid: matchId,
  })
  if (error) {
    console.error('get_group_match_predictions:', error.message)
    throw new Error('No se pudieron cargar los pronósticos.')
  }
  return data || []
}

export type MemberResult = {
  round: string
  match_id: string
  match_date: string
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  status: 'pending' | 'in_progress' | 'finished'
  predicted_home_score: number
  predicted_away_score: number
  points_earned: number | null
}

// Resultados de un jugador dentro del torneo (para segmentar por fecha en el
// front). Solo partidos empezados, solo miembros, desde la fecha de arranque.
export async function getGroupMemberResults(
  groupId: string,
  memberId: string
): Promise<MemberResult[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Debés iniciar sesión.')

  const { data, error } = await supabase.rpc('get_group_member_results', {
    gid: groupId,
    uid: memberId,
  })
  if (error) {
    console.error('get_group_member_results:', error.message)
    throw new Error('No se pudieron cargar los resultados.')
  }
  return data || []
}

// Renueva el torneo para el nuevo torneo argentino (solo el creador, y solo si
// el torneo argentino terminó). Redirige al torneo nuevo.
export async function renewGroupAction(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const groupId = formData.get('groupId') as string

  // renew_group (SQL) solo exige que no queden partidos sin finalizar, y eso
  // también se cumple entre una instancia de playoffs y la siguiente, antes de
  // que ESPN publique los cruces. Renovar ahí parte el torneo a la mitad.
  const { data: matchRows } = await supabase.from('matches').select('round, status, match_date')
  if (!tournamentEnded(matchRows || [])) {
    redirect(`/grupos/${groupId}?error=` + encodeURIComponent('El torneo argentino todavía no terminó: faltan instancias de playoffs.'))
  }

  const { data, error } = await supabase.rpc('renew_group', { gid: groupId })
  if (error) redirect(`/grupos/${groupId}?error=` + encodeURIComponent(error.message))

  const newId = data?.[0]?.id
  redirect(newId ? `/grupos/${newId}` : '/grupos')
}

// Elimina un torneo (solo el creador). Redirige a "Mis torneos".
export async function deleteGroupAction(groupId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { error } = await supabase.rpc('delete_group', { gid: groupId })
  if (error) redirect(`/grupos/${groupId}?error=` + encodeURIComponent(error.message))

  redirect('/grupos')
}

// Agrega a una persona al torneo por su id (la eligió de la búsqueda por nombre).
export async function addUserToGroup(groupId: string, userId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Debés iniciar sesión.');

  const { error } = await supabase.rpc('add_user_to_group', { gid: groupId, uid: userId });
  if (error) {
    console.error('add_user_to_group:', error.message);
    throw new Error(error.message || 'No se pudo agregar a la persona.');
  }
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true };
}

export async function createGroupAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const name = (formData.get('name') as string)?.trim();
  if (!name) redirect('/grupos?error=' + encodeURIComponent('Poné un nombre al torneo'));

  const startRound = ((formData.get('start_round') as string) || '').trim() || null;

  const { data, error } = await supabase.rpc('create_group', {
    p_name: name,
    p_start_round: startRound,
  });
  if (error) redirect('/grupos?error=' + encodeURIComponent(error.message));

  const groupId = data?.[0]?.id;
  redirect(groupId ? `/grupos/${groupId}` : '/grupos');
}

export async function joinGroupAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const code = (formData.get('code') as string)?.trim();
  if (!code) redirect('/grupos?error=' + encodeURIComponent('Ingresá un código'));

  const { data, error } = await supabase.rpc('join_group', { p_code: code });
  if (error) redirect('/grupos?error=' + encodeURIComponent(error.message));

  redirect(data ? `/grupos/${data}` : '/grupos');
}
