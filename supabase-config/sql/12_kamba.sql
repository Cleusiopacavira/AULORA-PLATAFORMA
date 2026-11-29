-- ============================================================================
-- AULORA — Kamba (foto do quadro/caderno → explicação, resumo, exercícios, cartões, datas)
--
-- A foto NÃO é guardada: só o resultado em texto que a AULORA AI tirou dela.
-- Cada explicação pode ser partilhada com a turma por um link público (/k/<código>),
-- que mostra só o conteúdo (nunca quem a criou). O estudante pode desligar a partilha.
--
-- Só cria coisas novas.
-- ============================================================================

create table if not exists public.kamba_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 160),
  explanation text not null check (char_length(explanation) <= 20000),
  summary     jsonb not null default '[]'::jsonb check (jsonb_typeof(summary) = 'array'),
  exercises   jsonb not null default '[]'::jsonb check (jsonb_typeof(exercises) = 'array'),
  cards       jsonb not null default '[]'::jsonb check (jsonb_typeof(cards) = 'array'),
  dates       jsonb not null default '[]'::jsonb check (jsonb_typeof(dates) = 'array'),
  share_code  text unique check (share_code ~ '^[A-Za-z0-9_-]{10,16}$'),
  shared_at   timestamptz,
  views       integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint kamba_size check (pg_column_size(summary) + pg_column_size(exercises) + pg_column_size(cards) + pg_column_size(dates) < 200000)
);
create index if not exists kamba_notes_user_idx on public.kamba_notes (user_id, created_at desc);

alter table public.kamba_notes enable row level security;
revoke all on public.kamba_notes from anon;

drop policy if exists "kamba_select_own" on public.kamba_notes;
create policy "kamba_select_own" on public.kamba_notes
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "kamba_insert_own" on public.kamba_notes;
create policy "kamba_insert_own" on public.kamba_notes
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and share_code is null
    and views = 0
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "kamba_update_own" on public.kamba_notes;
create policy "kamba_update_own" on public.kamba_notes
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "kamba_delete_own" on public.kamba_notes;
create policy "kamba_delete_own" on public.kamba_notes
  for delete to authenticated using ((select auth.uid()) = user_id);
-- O estudante muda o título, a disciplina e a partilha (o código é gerado no servidor da AULORA).
revoke update on public.kamba_notes from authenticated;
grant update (title, subject_id, share_code, shared_at) on public.kamba_notes to authenticated;

-- ---------------------------------------------------------------- leitura pública
-- Devolve só o conteúdo partilhado (sem dono, sem ids) e conta a visita.
create or replace function public.kamba_shared(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if p_code is null or p_code !~ '^[A-Za-z0-9_-]{10,16}$' then return null; end if;
  update public.kamba_notes set views = views + 1 where share_code = p_code
  returning jsonb_build_object(
    'title', title,
    'subject', (select s.name from public.subjects s where s.id = subject_id),
    'explanation', explanation,
    'summary', summary,
    'exercises', exercises,
    'cards', jsonb_array_length(cards),
    'shared_at', shared_at,
    'views', views
  ) into v;
  return v;
end $$;
revoke all on function public.kamba_shared(text) from public;
grant execute on function public.kamba_shared(text) to anon, authenticated;
