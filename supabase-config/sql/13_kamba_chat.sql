-- ============================================================================
-- AULORA — Kamba: conversa sobre cada explicação
--
-- Corre DEPOIS do 12_kamba.sql.
-- Guarda as perguntas do estudante e as respostas do Kamba de cada explicação
-- ("não percebi o passo 3", "dá-me outro exemplo"…). Cada estudante só vê as suas.
-- Apagar a explicação apaga a conversa. Só cria coisas novas.
-- ============================================================================

create table if not exists public.kamba_messages (
  id         uuid primary key default gen_random_uuid(),
  note_id    uuid not null references public.kamba_notes(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null check (char_length(content) between 1 and 12000),
  created_at timestamptz not null default now()
);
create index if not exists kamba_messages_note_idx on public.kamba_messages (note_id, created_at);

alter table public.kamba_messages enable row level security;
revoke all on public.kamba_messages from anon;
revoke update on public.kamba_messages from authenticated;

drop policy if exists "kamba_messages_select_own" on public.kamba_messages;
create policy "kamba_messages_select_own" on public.kamba_messages
  for select to authenticated using ((select auth.uid()) = user_id);

-- Só em explicações do próprio estudante.
drop policy if exists "kamba_messages_insert_own" on public.kamba_messages;
create policy "kamba_messages_insert_own" on public.kamba_messages
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.kamba_notes n where n.id = note_id and n.user_id = (select auth.uid()))
  );

drop policy if exists "kamba_messages_delete_own" on public.kamba_messages;
create policy "kamba_messages_delete_own" on public.kamba_messages
  for delete to authenticated using ((select auth.uid()) = user_id);
