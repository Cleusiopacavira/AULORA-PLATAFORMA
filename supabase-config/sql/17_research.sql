-- ============================================================================
-- AULORA — AULORA Research (trabalhos de investigação)
--
--   * research_projects        — o trabalho: especificações do docente, tema, problema, pergunta,
--                                objetivos, hipóteses, justificação, metodologia, dados da capa
--                                (instituição, curso, orientador, local), norma (ABNT ou APA), prazo e estado.
--   * research_sections        — capítulos do trabalho (capa → anexos), com texto e ordem.
--   * research_sources         — biblioteca de fontes do estudante (metadados reais), que pode
--                                apontar para um ficheiro da Mochila (materials).
--   * research_project_sources — que fontes cada trabalho usa (e por que ordem, para o IEEE).
--
-- As referências ABNT (NBR 6023) e APA 7 são geradas a partir destes metadados; nada é inventado.
-- Segurança (RLS): cada estudante só vê e altera as suas linhas; um capítulo ou uma ligação
-- só pode apontar para um trabalho / fonte / disciplina / material do próprio estudante.
--
-- Só cria coisas novas. Pode correr mais de uma vez.
-- ============================================================================

create table if not exists public.research_projects (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id     uuid references public.subjects(id) on delete set null,
  title          text not null check (char_length(title) between 1 and 200),
  kind           text not null default 'trabalho' check (kind in ('trabalho', 'tfc', 'artigo', 'relatorio', 'monografia')),
  theme          text check (char_length(theme) <= 1000),
  problem        text check (char_length(problem) <= 3000),
  question       text check (char_length(question) <= 1000),
  objectives     text check (char_length(objectives) <= 3000),
  hypotheses     text check (char_length(hypotheses) <= 3000),
  justification  text check (char_length(justification) <= 3000),
  methodology    text check (char_length(methodology) <= 5000),
  guidelines     text check (char_length(guidelines) <= 5000),
  institution    text check (char_length(institution) <= 200),
  course         text check (char_length(course) <= 150),
  advisor        text check (char_length(advisor) <= 150),
  city           text check (char_length(city) <= 100),
  citation_style text not null default 'abnt' check (citation_style in ('abnt', 'apa')),
  status         text not null default 'ideia' check (status in ('ideia', 'em_curso', 'revisao', 'concluido')),
  due_date       date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- Se uma versão anterior deste ficheiro já tiver sido executada: acrescenta o que falta.
alter table public.research_projects add column if not exists guidelines  text check (char_length(guidelines) <= 5000);
alter table public.research_projects add column if not exists institution text check (char_length(institution) <= 200);
alter table public.research_projects add column if not exists course      text check (char_length(course) <= 150);
alter table public.research_projects add column if not exists advisor     text check (char_length(advisor) <= 150);
alter table public.research_projects add column if not exists city        text check (char_length(city) <= 100);
alter table public.research_projects drop constraint if exists research_projects_citation_style_check;
update public.research_projects set citation_style = 'abnt' where citation_style not in ('abnt', 'apa');
alter table public.research_projects add constraint research_projects_citation_style_check check (citation_style in ('abnt', 'apa'));
alter table public.research_projects alter column citation_style set default 'abnt';
create index if not exists research_projects_user_idx on public.research_projects (user_id, updated_at desc);

create table if not exists public.research_sections (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.research_projects(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 150),
  content     text not null default '' check (char_length(content) <= 200000),
  position    integer not null default 0 check (position between 0 and 1000),
  updated_at  timestamptz not null default now()
);
create index if not exists research_sections_project_idx on public.research_sections (project_id, position);

create table if not exists public.research_sources (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type        text not null check (type in ('livro', 'artigo', 'tese', 'website', 'relatorio')),
  title       text not null check (char_length(title) between 1 and 500),
  -- [{ "family": "Silva", "given": "João" }, { "family": "Banco Nacional de Angola" }]
  authors     jsonb not null default '[]'::jsonb check (jsonb_typeof(authors) = 'array' and jsonb_array_length(authors) <= 30),
  year        integer check (year between 1400 and 2100),
  publisher   text check (char_length(publisher) <= 300),
  city        text check (char_length(city) <= 150),
  edition     text check (char_length(edition) <= 50),
  journal     text check (char_length(journal) <= 300),
  volume      text check (char_length(volume) <= 30),
  issue       text check (char_length(issue) <= 30),
  pages       text check (char_length(pages) <= 30),
  doi         text check (char_length(doi) <= 200),
  url         text check (char_length(url) <= 1000 and (url is null or url ~* '^https?://')),
  accessed    date,
  institution text check (char_length(institution) <= 300),
  degree      text check (degree in ('licenciatura', 'mestrado', 'doutoramento')),
  number      text check (char_length(number) <= 50),
  notes       text check (char_length(notes) <= 3000),
  material_id uuid references public.materials(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists research_sources_user_idx on public.research_sources (user_id, created_at desc);

create table if not exists public.research_project_sources (
  project_id uuid not null references public.research_projects(id) on delete cascade,
  source_id  uuid not null references public.research_sources(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position   integer not null default 0,
  primary key (project_id, source_id)
);

-- ---------------------------------------------------------------- RLS
alter table public.research_projects enable row level security;
alter table public.research_sections enable row level security;
alter table public.research_sources enable row level security;
alter table public.research_project_sources enable row level security;
revoke all on public.research_projects, public.research_sections, public.research_sources, public.research_project_sources from anon;

-- research_projects
drop policy if exists "research_projects_select_own" on public.research_projects;
create policy "research_projects_select_own" on public.research_projects
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "research_projects_insert_own" on public.research_projects;
create policy "research_projects_insert_own" on public.research_projects
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "research_projects_update_own" on public.research_projects;
create policy "research_projects_update_own" on public.research_projects
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "research_projects_delete_own" on public.research_projects;
create policy "research_projects_delete_own" on public.research_projects
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.research_projects from authenticated;
grant update (subject_id, title, kind, theme, problem, question, objectives, hypotheses, justification, methodology,
              guidelines, institution, course, advisor, city, citation_style, status, due_date, updated_at)
  on public.research_projects to authenticated;

-- research_sections (o trabalho tem de ser do estudante)
drop policy if exists "research_sections_select_own" on public.research_sections;
create policy "research_sections_select_own" on public.research_sections
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "research_sections_insert_own" on public.research_sections;
create policy "research_sections_insert_own" on public.research_sections
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.research_projects p where p.id = project_id and p.user_id = (select auth.uid()))
  );
drop policy if exists "research_sections_update_own" on public.research_sections;
create policy "research_sections_update_own" on public.research_sections
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "research_sections_delete_own" on public.research_sections;
create policy "research_sections_delete_own" on public.research_sections
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.research_sections from authenticated;
grant update (title, content, position, updated_at) on public.research_sections to authenticated;

-- research_sources (o material da Mochila tem de ser do estudante)
drop policy if exists "research_sources_select_own" on public.research_sources;
create policy "research_sources_select_own" on public.research_sources
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "research_sources_insert_own" on public.research_sources;
create policy "research_sources_insert_own" on public.research_sources
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (material_id is null or exists (select 1 from public.materials m where m.id = material_id and m.user_id = (select auth.uid())))
  );
drop policy if exists "research_sources_update_own" on public.research_sources;
create policy "research_sources_update_own" on public.research_sources
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (material_id is null or exists (select 1 from public.materials m where m.id = material_id and m.user_id = (select auth.uid())))
  );
drop policy if exists "research_sources_delete_own" on public.research_sources;
create policy "research_sources_delete_own" on public.research_sources
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.research_sources from authenticated;
grant update (type, title, authors, year, publisher, city, edition, journal, volume, issue, pages, doi, url, accessed, institution, degree, number, notes, material_id)
  on public.research_sources to authenticated;

-- research_project_sources (trabalho e fonte do próprio estudante)
drop policy if exists "research_ps_select_own" on public.research_project_sources;
create policy "research_ps_select_own" on public.research_project_sources
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "research_ps_insert_own" on public.research_project_sources;
create policy "research_ps_insert_own" on public.research_project_sources
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.research_projects p where p.id = project_id and p.user_id = (select auth.uid()))
    and exists (select 1 from public.research_sources s where s.id = source_id and s.user_id = (select auth.uid()))
  );
drop policy if exists "research_ps_update_own" on public.research_project_sources;
create policy "research_ps_update_own" on public.research_project_sources
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "research_ps_delete_own" on public.research_project_sources;
create policy "research_ps_delete_own" on public.research_project_sources
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.research_project_sources from authenticated;
grant update (position) on public.research_project_sources to authenticated;

-- ---------------------------------------------------------------- limites (abuso de espaço)
create or replace function public.research_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- IFs separados: o PL/pgSQL prepara a condição inteira, e "new" muda de tabela para tabela.
  if tg_table_name = 'research_projects' then
    if (select count(*) from public.research_projects where user_id = new.user_id) >= 50 then
      raise exception 'research_limit' using errcode = '54000';
    end if;
  elsif tg_table_name = 'research_sections' then
    if (select count(*) from public.research_sections s where s.project_id = (to_jsonb(new) ->> 'project_id')::uuid) >= 40 then
      raise exception 'research_limit' using errcode = '54000';
    end if;
  elsif tg_table_name = 'research_sources' then
    if (select count(*) from public.research_sources where user_id = new.user_id) >= 1000 then
      raise exception 'research_limit' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists research_projects_limit on public.research_projects;
create trigger research_projects_limit before insert on public.research_projects for each row execute function public.research_limits();
drop trigger if exists research_sections_limit on public.research_sections;
create trigger research_sections_limit before insert on public.research_sections for each row execute function public.research_limits();
drop trigger if exists research_sources_limit on public.research_sources;
create trigger research_sources_limit before insert on public.research_sources for each row execute function public.research_limits();
