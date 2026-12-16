-- Plazafolio · esquema de base de datos (Supabase / Postgres)
-- La app es de solo lectura: los datos financieros solo los escribe el sincronizador (service role).
-- La persona usuaria solo escribe su configuración: ajustes y grupos.

-- Dueño único de la app
create table if not exists app_owner (
  id boolean primary key default true check (id),
  user_id uuid not null references auth.users(id)
);
create or replace function is_owner() returns boolean language sql stable as $$
  select exists (select 1 from app_owner where user_id = auth.uid())
$$;

-- Fuentes y sincronización
create table if not exists sources (
  kind text primary key check (kind in ('portfolio_performance', 'excel')),
  drive_file_id text,
  file_name text,
  modified_time timestamptz,
  last_synced_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'ok', 'error')),
  error text
);
create table if not exists sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  trigger text not null check (trigger in ('open', 'cron', 'manual')),
  status text not null default 'running' check (status in ('running', 'ok', 'error', 'skipped')),
  summary jsonb
);

-- Datos de Portfolio Performance (y Bitcoin desde el Excel, con id 'BTC')
create table if not exists securities (
  id text primary key,                 -- uuid de PP o 'BTC'
  name text not null,
  isin text,
  ticker text,
  yahoo_symbol text,                   -- cotización principal en Yahoo (p. ej. PEP, no PEP.DE), para dividendos y ranking
  currency text,
  source text not null default 'portfolio_performance',
  retired boolean not null default false,
  attributes jsonb not null default '{}'
);
create table if not exists prices (
  security_id text not null references securities(id) on delete cascade,
  date date not null,
  close numeric not null,
  source text not null default 'portfolio_performance',
  primary key (security_id, date)
);
create table if not exists transactions (
  id text primary key,
  type text not null,
  date date not null,
  account text,
  portfolio text,
  security_id text references securities(id),
  amount numeric not null,
  shares numeric not null default 0,
  fees numeric not null default 0,
  taxes numeric not null default 0,
  ex_date date,
  note text
);
create index if not exists transactions_security_date on transactions (security_id, date);
create table if not exists classifications (
  taxonomy text not null,              -- 'Regiones (MSCI)', 'Industrias (GICS)'
  id text not null,
  parent_id text,
  name text not null,
  color text,
  primary key (taxonomy, id)
);
create table if not exists classification_assignments (
  taxonomy text not null,
  classification_id text not null,
  security_id text not null references securities(id) on delete cascade,
  weight numeric not null,             -- 0..1
  primary key (taxonomy, classification_id, security_id)
);

-- Datos del Excel que PP no tiene
create table if not exists excel_assets (
  isin text,
  name text not null,
  class_code text not null,            -- FE, LQ, BTC, ORO, RVA, RVD, RFD
  annual_dividend numeric,
  payments_per_year int,
  primary key (class_code, name)
);
create table if not exists plan_contributions (
  month text not null,                 -- 'AAAA-MM'
  class_code text not null,
  isin text,
  name text not null,
  amount numeric not null,
  primary key (month, class_code, name)
);

-- Foto diaria y ranking
create table if not exists snapshots (
  date date primary key,
  total numeric not null,
  invested numeric not null,
  cash numeric not null,
  bitcoin numeric not null default 0,
  contributed numeric,                 -- aportado acumulado
  positions jsonb not null
);
-- Añadido para el Ranking: ticker del Excel (candidatos que no están en PP)
alter table if exists excel_assets add column if not exists ticker text;

create table if not exists rankings (
  date date not null,
  security_id text not null,
  score numeric,
  signal text,
  breakdown jsonb,
  primary key (date, security_id)
);

-- Configuración de la persona usuaria (lo único que escribe la app)
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
insert into settings (key, value) values
  ('goal', '{"amount": 100000, "currency": "EUR"}'),
  ('theme', '"dark"')
on conflict (key) do nothing;

create table if not exists groups (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort int not null default 0,
  target_weight numeric                -- 0..1, opcional
);
insert into groups (name, sort) values
  ('Núcleo', 1), ('Satélite', 2), ('Dividendos Núcleo', 3), ('Dividendos Satélite', 4), ('Dejar diluir', 5), ('Lista de sustitución', 6)
on conflict (name) do nothing;
create table if not exists group_members (
  group_id bigint not null references groups(id) on delete cascade,
  security_key text not null,          -- ISIN, o 'BTC'
  target_weight numeric,
  primary key (security_key)           -- cada activo, en un solo grupo
);

-- Credenciales de Google (solo el servidor; nunca visibles desde la app)
create table if not exists google_credentials (
  id boolean primary key default true check (id),
  refresh_token_encrypted text not null,
  scope text not null,
  updated_at timestamptz not null default now()
);

-- Seguridad: lectura para el dueño; escritura de datos financieros solo con service role
do $$
declare t text;
begin
  foreach t in array array['sources','sync_runs','securities','prices','transactions','classifications',
    'classification_assignments','excel_assets','plan_contributions','snapshots','rankings','settings','groups','group_members','google_credentials','app_owner']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
  foreach t in array array['sources','sync_runs','securities','prices','transactions','classifications',
    'classification_assignments','excel_assets','plan_contributions','snapshots','rankings','settings','groups','group_members']
  loop
    execute format('drop policy if exists owner_read on %I', t);
    execute format('create policy owner_read on %I for select using (is_owner())', t);
  end loop;
  foreach t in array array['settings','groups','group_members']
  loop
    execute format('drop policy if exists owner_write on %I', t);
    execute format('create policy owner_write on %I for all using (is_owner()) with check (is_owner())', t);
  end loop;
end $$;
-- google_credentials y app_owner no tienen políticas: solo el service role los toca.

-- Vistas precalculadas (Resumen, Cartera, Dividendos, Análisis, Plan): las escribe el servidor al sincronizar
create table if not exists view_cache (
  name text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table view_cache enable row level security;
drop policy if exists owner_read on view_cache;
create policy owner_read on view_cache for select using (is_owner());
