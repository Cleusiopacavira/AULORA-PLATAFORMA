-- ============================================================================
-- AULORA — PROPOSTA de esquema para os módulos académicos.
--
-- >>> NÃO FOI EXECUTADO. NÃO EXECUTAR sem autorização explícita do proprietário
-- >>> e sem antes comparar com o resultado de 00_inspect_schema_READONLY.sql.
--
-- Princípios:
--  * Só cria tabelas novas (create table if not exists). Não altera nem apaga nada.
--  * Cada linha pertence a um utilizador (user_id = auth.uid()).
--  * RLS ativo em todas as tabelas; cada utilizador só vê e altera os seus dados.
--  * Se alguma destas tabelas já existir com outro desenho, ajustar antes de aplicar.
-- ============================================================================

-- Disciplinas
create table if not exists public.subjects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  teacher     text,
  year        smallint,
  semester    smallint,
  created_at  timestamptz not null default now()
);

-- Notas / avaliações
create table if not exists public.grades (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid not null references public.subjects(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  value       numeric(5,2) not null check (value >= 0),
  max_value   numeric(5,2) not null default 20 check (max_value > 0),
  weight      numeric(5,2) not null default 1 check (weight > 0),
  graded_on   date,
  created_at  timestamptz not null default now()
);

-- Tarefas
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 200),
  notes       text,
  due_at      timestamptz,
  priority    smallint not null default 2 check (priority between 1 and 3),
  completed   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Eventos / compromissos (aulas, exames, entregas)
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 200),
  kind        text not null default 'other' check (kind in ('class','exam','deadline','other')),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Objetivos
create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  period      text not null default 'weekly' check (period in ('daily','weekly','semester','custom')),
  target_date date,
  achieved    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Despesas académicas
create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category    text not null check (category in ('tuition','transport','food','materials','other')),
  amount      numeric(12,2) not null check (amount >= 0),
  currency    char(3) not null default 'AOA',
  spent_on    date not null default current_date,
  note        text,
  created_at  timestamptz not null default now()
);

-- Índices
create index if not exists grades_user_subject_idx   on public.grades   (user_id, subject_id);
create index if not exists tasks_user_due_idx        on public.tasks    (user_id, completed, due_at);
create index if not exists events_user_start_idx     on public.events   (user_id, starts_at);
create index if not exists expenses_user_date_idx    on public.expenses (user_id, spent_on);

-- RLS: o utilizador só acede às suas próprias linhas.
do $$
declare t text;
begin
  foreach t in array array['subjects','grades','tasks','events','goals','expenses'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "%1$s_select_own" on public.%1$I', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "%1$s_insert_own" on public.%1$I', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "%1$s_update_own" on public.%1$I', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "%1$s_delete_own" on public.%1$I', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
