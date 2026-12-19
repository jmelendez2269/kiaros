-- Optional starter plan. The existing profile's access policies and account deletion apply.
-- 0071–0081 are in use on the integration branch.
alter table public.user_profiles add column if not exists first_visit jsonb
  check (first_visit is null or (jsonb_typeof(first_visit) = 'object' and octet_length(first_visit::text) <= 16384));
