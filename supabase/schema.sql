-- Incolla tutto in Supabase > SQL Editor > New query, poi premi Run.
create table if not exists public.movimenti (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('spesa','entrata')),
  importo numeric(12,2) not null check (importo > 0),
  descr text not null default '',
  cat text not null default 'Altro',
  data date not null default current_date,
  creato timestamptz not null default now()
);
create index if not exists movimenti_user_data on public.movimenti (user_id, data desc);

create table if not exists public.impostazioni (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  limite numeric(12,2) not null default 0
);

alter table public.movimenti enable row level security;
alter table public.impostazioni enable row level security;

drop policy if exists "solo i miei movimenti" on public.movimenti;
create policy "solo i miei movimenti" on public.movimenti
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "solo le mie impostazioni" on public.impostazioni;
create policy "solo le mie impostazioni" on public.impostazioni
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.movimenti to authenticated;
grant select, insert, update, delete on public.impostazioni to authenticated;
