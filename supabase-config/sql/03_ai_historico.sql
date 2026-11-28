-- =====================================================================
-- AULORA AI — histórico de conversas
-- Executar UMA vez no Supabase: Dashboard → SQL Editor → New query → colar → Run.
-- Seguro: só CRIA tabelas novas (não altera nem apaga nada existente) e pode
-- ser executado de novo sem erro.
--
-- Cada estudante só vê, cria e apaga as SUAS conversas (RLS com auth.uid()).
-- Ao apagar a conta, as conversas são apagadas (on delete cascade).
-- =====================================================================

create table if not exists public.ai_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.ai_conversations (id) on delete cascade,
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null check (char_length(content) between 1 and 40000),
  created_at       timestamptz not null default now()
);

create index if not exists ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc);
create index if not exists ai_messages_conversation_idx
  on public.ai_messages (conversation_id, id);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

-- Conversas: tudo só sobre as próprias.
drop policy if exists "ai_conversations: ver as minhas" on public.ai_conversations;
create policy "ai_conversations: ver as minhas" on public.ai_conversations
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "ai_conversations: criar as minhas" on public.ai_conversations;
create policy "ai_conversations: criar as minhas" on public.ai_conversations
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "ai_conversations: editar as minhas" on public.ai_conversations;
create policy "ai_conversations: editar as minhas" on public.ai_conversations
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "ai_conversations: apagar as minhas" on public.ai_conversations;
create policy "ai_conversations: apagar as minhas" on public.ai_conversations
  for delete to authenticated using (user_id = auth.uid());

-- Mensagens: ver/apagar as próprias; criar só dentro de uma conversa própria.
drop policy if exists "ai_messages: ver as minhas" on public.ai_messages;
create policy "ai_messages: ver as minhas" on public.ai_messages
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "ai_messages: criar nas minhas conversas" on public.ai_messages;
create policy "ai_messages: criar nas minhas conversas" on public.ai_messages
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "ai_messages: apagar as minhas" on public.ai_messages;
create policy "ai_messages: apagar as minhas" on public.ai_messages
  for delete to authenticated using (user_id = auth.uid());

-- Sem acesso para visitantes sem sessão.
revoke all on public.ai_conversations from anon;
revoke all on public.ai_messages from anon;
