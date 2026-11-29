-- ============================================================================
-- AULORA — Módulo Revisão (flashcards com repetição espaçada + quiz)
--
-- Corre DEPOIS do 07_notificacoes.sql (e do 08).
--   * review_decks — baralhos (opcionalmente ligados a uma disciplina).
--   * review_cards — cartões (frente/verso) e o estado da repetição espaçada.
--   * review_log   — cada resposta dada (estatísticas e sequência de dias).
--   * Lembrete diário às 18:00 (Luanda) quando há cartões para rever.
--
-- Só cria coisas novas; nas notificações acrescenta o tipo "review" e a preferência.
-- ============================================================================

create table if not exists public.review_decks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  created_at  timestamptz not null default now()
);
create index if not exists review_decks_user_idx on public.review_decks (user_id);

create table if not exists public.review_cards (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id          uuid not null references public.review_decks(id) on delete cascade,
  front            text not null check (char_length(front) between 1 and 1000),
  back             text not null check (char_length(back) between 1 and 2000),
  ease             numeric(4,2) not null default 2.5 check (ease between 1.3 and 3.0),
  interval_days    integer not null default 0 check (interval_days between 0 and 365),
  reps             integer not null default 0 check (reps >= 0),
  lapses           integer not null default 0 check (lapses >= 0),
  due_at           timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists review_cards_deck_idx on public.review_cards (deck_id);
create index if not exists review_cards_due_idx on public.review_cards (user_id, due_at);

create table if not exists public.review_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id     uuid not null references public.review_cards(id) on delete cascade,
  rating      smallint not null check (rating between 1 and 4),
  reviewed_at timestamptz not null default now()
);
create index if not exists review_log_user_idx on public.review_log (user_id, reviewed_at desc);

-- ---------------------------------------------------------------- RLS
alter table public.review_decks enable row level security;
alter table public.review_cards enable row level security;
alter table public.review_log   enable row level security;
revoke all on public.review_decks, public.review_cards, public.review_log from anon;

-- Baralhos: só os próprios; a disciplina (se houver) também tem de ser do estudante.
drop policy if exists "review_decks_select_own" on public.review_decks;
create policy "review_decks_select_own" on public.review_decks
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "review_decks_insert_own" on public.review_decks;
create policy "review_decks_insert_own" on public.review_decks
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "review_decks_update_own" on public.review_decks;
create policy "review_decks_update_own" on public.review_decks
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "review_decks_delete_own" on public.review_decks;
create policy "review_decks_delete_own" on public.review_decks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Cartões: só nos baralhos do próprio estudante.
drop policy if exists "review_cards_select_own" on public.review_cards;
create policy "review_cards_select_own" on public.review_cards
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "review_cards_insert_own" on public.review_cards;
create policy "review_cards_insert_own" on public.review_cards
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.review_decks d where d.id = deck_id and d.user_id = (select auth.uid()))
  );
drop policy if exists "review_cards_update_own" on public.review_cards;
create policy "review_cards_update_own" on public.review_cards
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.review_decks d where d.id = deck_id and d.user_id = (select auth.uid()))
  );
drop policy if exists "review_cards_delete_own" on public.review_cards;
create policy "review_cards_delete_own" on public.review_cards
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Registo de respostas: só ler e acrescentar (não se altera o histórico).
drop policy if exists "review_log_select_own" on public.review_log;
create policy "review_log_select_own" on public.review_log
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "review_log_insert_own" on public.review_log;
create policy "review_log_insert_own" on public.review_log
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.review_cards c where c.id = card_id and c.user_id = (select auth.uid()))
  );
revoke update, delete on public.review_log from authenticated;

-- ---------------------------------------------------------------- lembrete diário
alter table public.notification_prefs add column if not exists reviews_enabled boolean not null default true;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('event', 'assessment', 'task', 'test', 'review', 'announcement'));

-- Chamado por notifications_generate() (07) quando esta função existe.
create or replace function public.notifications_generate_reviews()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_fire timestamptz := (v_today::timestamp + time '18:00') at time zone 'Africa/Luanda';
begin
  if now() < v_fire then return 0; end if;
  insert into public.notifications (user_id, kind, dedupe_key, title, body, url, fire_at)
  select c.user_id, 'review', 'review:' || v_today,
         case when count(*) = 1 then 'Tens 1 cartão para rever hoje' else 'Tens ' || count(*) || ' cartões para rever hoje' end,
         'Uma revisão de poucos minutos agora ajuda-te a lembrar no dia do teste.',
         '/dashboard/review',
         v_fire
  from public.review_cards c
  left join public.notification_prefs p on p.user_id = c.user_id
  where coalesce(p.reviews_enabled, true)
    and c.due_at <= now()
  group by c.user_id
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.notifications_generate_reviews() from public, anon, authenticated;
