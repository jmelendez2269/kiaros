begin;
-- Navigation metadata only. No passages, topics, titles or journal text.
alter table public.discovery_preferences
 add column forecast_date date,
 add column forecast_span text check (forecast_span in ('Day','Week','Month','Year')),
 add column forecast_kind text check (forecast_kind in ('story','theme','sky','review','upcoming','overview','memory','related')),
 add column forecast_picks uuid[],
 add constraint discovery_scope check (
   (forecast_date is null and forecast_span is null and forecast_kind is null and forecast_picks is null)
   or (forecast_date is not null and forecast_span is not null and forecast_kind is not null
     and coalesce(cardinality(forecast_picks),0)<=500));
notify pgrst,'reload schema';
commit;
