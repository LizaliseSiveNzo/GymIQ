-- Retired academy role-management endpoints are not used by GymIQ.
-- Owner access is controlled independently by owner_dashboard_access.
revoke execute on function public.admin_set_role(uuid,public.user_role) from public,anon,authenticated;
revoke execute on function public.admin_set_role_by_email(text,public.user_role) from public,anon,authenticated;
