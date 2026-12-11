create table public.food_insight_search_cache (
 recipe_id text primary key,
 videos jsonb not null,
 sources jsonb not null,
 updated_at timestamptz not null default now()
);
alter table public.food_insight_search_cache enable row level security;
revoke all on public.food_insight_search_cache from public, anon, authenticated;
grant select, insert, update on public.food_insight_search_cache to service_role;
