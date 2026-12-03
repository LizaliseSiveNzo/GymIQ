-- This private, legacy announcement bucket was never intended for anonymous reads.
-- Keep the existing authenticated predicate while removing it from anonymous requests.
alter policy ann_files_read on storage.objects to authenticated;

revoke execute on function public.current_role_of() from public, anon;
revoke execute on function public.fn_coach_player_ids() from public, anon;
revoke execute on function public.fn_coach_player_user_ids() from public, anon;
revoke execute on function public.fn_coach_team_ids() from public, anon;
revoke execute on function public.fn_my_player_ids() from public, anon;
revoke execute on function public.fn_my_team_id() from public, anon;

-- Existing signed-in storage policies still need these helpers.
grant execute on function public.current_role_of() to authenticated;
grant execute on function public.fn_coach_player_ids() to authenticated;
grant execute on function public.fn_coach_player_user_ids() to authenticated;
grant execute on function public.fn_coach_team_ids() to authenticated;
grant execute on function public.fn_my_player_ids() to authenticated;
grant execute on function public.fn_my_team_id() to authenticated;
