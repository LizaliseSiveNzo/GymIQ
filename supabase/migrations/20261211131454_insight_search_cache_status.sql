alter table public.insight_video_cache add column status text not null default 'complete' check (status in ('complete','unavailable'));
alter table public.food_insight_search_cache add column status text not null default 'complete' check (status in ('complete','partial','unavailable'));
