-- Older search results were collected without an English-language restriction.
alter table public.insight_video_cache add column if not exists language_version integer not null default 0;
alter table public.food_insight_search_cache add column if not exists language_version integer not null default 0;
