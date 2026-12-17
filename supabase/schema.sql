-- ═══════════════════════════════════════════════════════════════════════════
--  Ricettario — schema Supabase
--  Esegui TUTTO questo file una volta in: Supabase → SQL Editor → New query → Run
--  (è sicuro rieseguirlo: usa "if not exists" / "or replace")
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) Chi può usare l'app. Sostituisci con le DUE email (la tua e quella della tua ragazza).
create table if not exists public.members (
  email text primary key
);
alter table public.members enable row level security;   -- nessuna policy: si modifica solo da SQL Editor

insert into public.members (email) values
  ('LA-TUA-EMAIL@esempio.it'),
  ('EMAIL-DELLA-TUA-RAGAZZA@esempio.it')
on conflict do nothing;

-- 2) Tabella unica con tutti i dati (ricette, dispensa, spesa, immagini, impostazioni).
create table if not exists public.entities (
  kind       text    not null,                 -- 'recipe' | 'pantry' | 'shopping' | 'image' | 'settings'
  id         text    not null,
  data       jsonb   not null,
  deleted    boolean not null default false,   -- cancellazione "morbida": si propaga agli altri dispositivi
  updated_at bigint  not null,                 -- ms, deciso dal client: vince la modifica più recente
  server_ts  timestamptz not null default now(),
  primary key (kind, id)
);
create index if not exists entities_server_ts_idx on public.entities (server_ts);

create or replace function public.touch_server_ts() returns trigger
language plpgsql as $$
begin
  new.server_ts := now();
  return new;
end $$;

drop trigger if exists entities_touch on public.entities;
create trigger entities_touch before insert or update on public.entities
  for each row execute function public.touch_server_ts();

-- 3) Sicurezza: solo gli utenti loggati la cui email (confermata) è in "members".
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

alter table public.entities enable row level security;

drop policy if exists "members_select" on public.entities;
drop policy if exists "members_insert" on public.entities;
drop policy if exists "members_update" on public.entities;
drop policy if exists "members_delete" on public.entities;
create policy "members_select" on public.entities for select to authenticated using (public.is_member());
create policy "members_insert" on public.entities for insert to authenticated with check (public.is_member());
create policy "members_update" on public.entities for update to authenticated using (public.is_member()) with check (public.is_member());
create policy "members_delete" on public.entities for delete to authenticated using (public.is_member());

-- 4) Scrittura "last-write-wins": una riga più vecchia non sovrascrive mai una più recente.
create or replace function public.push_entities(rows jsonb) returns integer
language plpgsql security invoker as $$
declare n integer;
begin
  insert into public.entities as e (kind, id, data, deleted, updated_at)
  select r->>'kind', r->>'id', r->'data', coalesce((r->>'deleted')::boolean, false), (r->>'updated_at')::bigint
  from jsonb_array_elements(rows) r
  on conflict (kind, id) do update
    set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at
    where e.updated_at <= excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.push_entities(jsonb) to authenticated;

-- 5) Aggiornamenti in tempo reale tra i dispositivi.
do $$
begin
  alter publication supabase_realtime add table public.entities;
exception when duplicate_object then null;
end $$;
