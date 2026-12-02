-- ============================================================================
-- AULORA — AULORA Lab (projetos e progresso dos percursos)
--
--   * lab_projects  — projetos do estudante (código HTML/CSS/JS/Python guardado como texto),
--                     opcionalmente ligados a uma disciplina.
--   * lab_progress  — exercícios concluídos (Programming, Logic e Algorithms Lab).
--   * ai_requests   — passa a aceitar as rotas "lab" e "research" no registo técnico da AI.
--
-- Segurança:
--   * O código NUNCA é executado no servidor nem na base de dados: é só texto.
--     Corre no browser do estudante, num iframe isolado (sandbox, origem opaca).
--   * RLS: cada estudante só vê, cria, altera e apaga as suas linhas.
--   * Tamanho máximo do código de um projeto: 200 KB.
--
-- Só cria coisas novas (e alarga uma lista de valores permitidos). Pode correr mais de uma vez.
-- ============================================================================

create table if not exists public.lab_projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 600),
  tech        text not null default 'web' check (tech in ('web', 'javascript', 'python', 'sql', 'logic', 'algorithms')),
  status      text not null default 'rascunho' check (status in ('rascunho', 'em_curso', 'concluido')),
  files       jsonb not null default '{}'::jsonb check (jsonb_typeof(files) = 'object' and pg_column_size(files) <= 204800),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists lab_projects_user_idx on public.lab_projects (user_id, updated_at desc);

alter table public.lab_projects enable row level security;
revoke all on public.lab_projects from anon;

drop policy if exists "lab_projects_select_own" on public.lab_projects;
create policy "lab_projects_select_own" on public.lab_projects
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "lab_projects_insert_own" on public.lab_projects;
create policy "lab_projects_insert_own" on public.lab_projects
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "lab_projects_update_own" on public.lab_projects;
create policy "lab_projects_update_own" on public.lab_projects
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "lab_projects_delete_own" on public.lab_projects;
create policy "lab_projects_delete_own" on public.lab_projects
  for delete to authenticated using ((select auth.uid()) = user_id);
-- O dono não muda; o resto sim.
revoke update on public.lab_projects from authenticated;
grant update (subject_id, title, description, tech, status, files, updated_at) on public.lab_projects to authenticated;

-- Limite de projetos por estudante (evita abuso de espaço).
create or replace function public.lab_projects_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.lab_projects where user_id = new.user_id) >= 100 then
    raise exception 'lab_project_limit' using errcode = '54000';
  end if;
  return new;
end;
$$;
drop trigger if exists lab_projects_limit on public.lab_projects;
create trigger lab_projects_limit before insert on public.lab_projects
  for each row execute function public.lab_projects_limit();

-- ---------------------------------------------------------------- progresso
create table if not exists public.lab_progress (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- ex.: "prog:js-soma", "logic:meio-somador", "algo:bubble"
  item         text not null check (item ~ '^(prog|logic|algo|sql):[a-z0-9-]{1,60}$'),
  completed_at timestamptz not null default now(),
  primary key (user_id, item)
);

alter table public.lab_progress enable row level security;
revoke all on public.lab_progress from anon;

drop policy if exists "lab_progress_select_own" on public.lab_progress;
create policy "lab_progress_select_own" on public.lab_progress
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "lab_progress_insert_own" on public.lab_progress;
create policy "lab_progress_insert_own" on public.lab_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "lab_progress_delete_own" on public.lab_progress;
create policy "lab_progress_delete_own" on public.lab_progress
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.lab_progress from authenticated;

-- ---------------------------------------------------------------- registo da AI (SQL 15)
do $$
begin
  if to_regclass('public.ai_requests') is not null then
    alter table public.ai_requests drop constraint if exists ai_requests_route_check;
    alter table public.ai_requests add constraint ai_requests_route_check
      check (route in ('chat', 'plan', 'flashcards', 'kamba', 'kamba_chat', 'lab', 'research'));
  end if;
end;
$$;
