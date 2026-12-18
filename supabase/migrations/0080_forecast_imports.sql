begin;
alter table public.forecasts
 add column origin text check(origin in ('import','note')),
 add column source_url text check(length(source_url)<=2048 and source_url like 'https://%'),
 alter column video drop not null,
 drop constraint forecasts_note_check,
 add check(length(note)<=case when origin='import' then 120000 else 4000 end),
 add check(video is not null or (origin is not distinct from 'import' and length(trim(note))>0 and seconds=0));
notify pgrst,'reload schema';
commit;
