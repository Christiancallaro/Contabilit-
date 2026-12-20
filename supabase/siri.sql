create table if not exists public.siri_tokens (
  token text primary key,
  user_id uuid not null unique default auth.uid() references auth.users on delete cascade,
  creato timestamptz not null default now()
);
alter table public.siri_tokens enable row level security;
drop policy if exists "solo la mia chiave" on public.siri_tokens;
create policy "solo la mia chiave" on public.siri_tokens
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.siri_tokens to authenticated;
grant select on public.siri_tokens to service_role;
grant select on public.movimenti to service_role;
