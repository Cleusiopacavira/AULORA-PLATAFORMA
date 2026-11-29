-- ============================================================================
-- AULORA — Notificações e lembretes (parte 1: tabelas e funções)
--
-- O que faz:
--   * notification_prefs  — preferências de cada estudante (antecedência, tipos ligados).
--   * push_subscriptions  — browsers/telemóveis onde o estudante ativou as notificações.
--   * notifications       — lembretes gerados (o sino da app e o histórico).
--   * notifications_generate() cria os lembretes que já chegaram à hora:
--       - eventos do Planner  (X minutos antes),
--       - testes e exames     (X dias antes às 08:00 e no próprio dia às 07:00, hora de Luanda),
--       - prazos de tarefas   (X horas antes; tarefas "até ao fim do dia" às 08:00).
--   * push_claim()/push_report() são usadas pelo servidor da AULORA para enviar as
--     notificações push. Só funcionam com o segredo guardado em aulora_private.config.
--
-- Só cria coisas novas. Não altera nem apaga tabelas existentes.
-- Depois de correr este ficheiro, corre o 08_notificacoes_agendamento.sql.
-- ============================================================================

-- ---------------------------------------------------------------- preferências
create table if not exists public.notification_prefs (
  user_id             uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  events_enabled      boolean not null default true,
  event_minutes       integer not null default 15 check (event_minutes between 5 and 1440),
  assessments_enabled boolean not null default true,
  assessment_days     integer not null default 1  check (assessment_days between 0 and 7),
  tasks_enabled       boolean not null default true,
  task_hours          integer not null default 24 check (task_hours between 1 and 168),
  updated_at          timestamptz not null default now()
);

alter table public.notification_prefs enable row level security;
drop policy if exists "notification_prefs_select_own" on public.notification_prefs;
create policy "notification_prefs_select_own" on public.notification_prefs
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "notification_prefs_insert_own" on public.notification_prefs;
create policy "notification_prefs_insert_own" on public.notification_prefs
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "notification_prefs_update_own" on public.notification_prefs;
create policy "notification_prefs_update_own" on public.notification_prefs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.notification_prefs from anon;

-- ---------------------------------------------------------------- dispositivos
-- Só aceita serviços de push conhecidos (Google/Chrome/Edge-Android, Mozilla, Microsoft, Apple).
create or replace function public.is_push_endpoint(p_endpoint text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_endpoint, '') ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/'
     and char_length(p_endpoint) <= 1000
$$;

create table if not exists public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  endpoint        text not null unique check (public.is_push_endpoint(endpoint)),
  p256dh          text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth            text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  user_agent      text check (char_length(user_agent) <= 300),
  created_at      timestamptz not null default now(),
  last_success_at timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
-- Inserir/atualizar só através de push_subscribe() (valida e limita a 10 dispositivos).
revoke all on public.push_subscriptions from anon;
revoke insert, update on public.push_subscriptions from authenticated;

-- ---------------------------------------------------------------- notificações
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('event', 'assessment', 'task', 'test')),
  ref_id      uuid,
  -- Identifica o lembrete (item + momento). Mudar a antecedência não duplica; mudar a data volta a avisar.
  dedupe_key  text not null,
  title       text not null check (char_length(title) <= 200),
  body        text not null default '' check (char_length(body) <= 400),
  url         text not null default '/dashboard' check (url ~ '^/dashboard'),
  fire_at     timestamptz not null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  push_status text not null default 'pending' check (push_status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on public.notifications (user_id, fire_at desc);
create index if not exists notifications_push_idx on public.notifications (fire_at) where push_status in ('pending', 'sending');

alter table public.notifications enable row level security;
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- O estudante só pode marcar como lida (read_at). Criar/apagar é só pelo sistema
-- (apagar faria o lembrete ser criado outra vez). Ao fim de 60 dias são apagados sozinhos.
revoke all on public.notifications from anon;
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------- segredo do envio
-- Esquema privado (não exposto pela API). O segredo é gerado aqui e nunca sai da base de dados,
-- exceto no pedido que o agendador (pg_cron) faz ao servidor da AULORA.
create schema if not exists aulora_private;
revoke all on schema aulora_private from public, anon, authenticated;
create table if not exists aulora_private.config (key text primary key, value text not null);
revoke all on aulora_private.config from public, anon, authenticated;
insert into aulora_private.config (key, value)
values ('dispatch_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

create or replace function aulora_private.check_dispatch_secret(p_secret text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or char_length(p_secret) < 32 or not exists (
    select 1 from aulora_private.config where key = 'dispatch_secret' and value = p_secret
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
revoke all on function aulora_private.check_dispatch_secret(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- gerar lembretes
-- Cria os lembretes cuja hora já chegou e cujo evento/prazo ainda não passou.
-- Se o item foi criado já dentro da antecedência, o aviso sai logo. Repetir não duplica nada.
create or replace function public.notifications_generate()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_total integer := 0;
  v_n integer;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
begin
  -- 1) Eventos do Planner
  insert into public.notifications (user_id, kind, ref_id, dedupe_key, title, body, url, fire_at)
  select e.user_id, 'event', e.id, 'event:' || e.id || ':' || e.start_at,
         left(
           case when l.mins < 60 then 'Daqui a ' || l.mins || ' min: '
                when l.mins < 1440 then 'Daqui a ' || round(l.mins / 60.0)::int || ' h: '
                when round(l.mins / 1440.0) = 1 then 'Daqui a 1 dia: '
                else 'Daqui a ' || round(l.mins / 1440.0)::int || ' dias: ' end || e.title, 200),
         left(
           case e.event_type when 'class' then 'Aula' when 'exam' then 'Exame' when 'study' then 'Sessão de estudo'
                             when 'meeting' then 'Reunião' else 'Evento' end
           || ' · ' || to_char(e.start_at at time zone 'Africa/Luanda', 'DD/MM')
           || ' às ' || to_char(e.start_at at time zone 'Africa/Luanda', 'HH24:MI')
           || coalesce(' · ' || nullif(btrim(e.location), ''), ''), 400),
         '/dashboard/planner',
         e.start_at - make_interval(mins => m.mins)
  from public.events e
  left join public.notification_prefs p on p.user_id = e.user_id
  cross join lateral (select coalesce(p.event_minutes, 15) as mins) m
  cross join lateral (select greatest(1, ceil(extract(epoch from e.start_at - now()) / 60))::int as mins) l
  where coalesce(p.events_enabled, true)
    and e.start_at > now()
    and e.start_at - make_interval(mins => m.mins) <= now()
  on conflict do nothing;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 2) Testes e exames: X dias antes (08:00) e no próprio dia (07:00), hora de Luanda.
  insert into public.notifications (user_id, kind, ref_id, dedupe_key, title, body, url, fire_at)
  select a.user_id, 'assessment', a.id,
         'assessment:' || a.id || ':' || a.assessment_date || case when d.days = 0 then ':day' else ':before' end,
         left(
           case a.assessment_date - v_today when 0 then 'Hoje: ' when 1 then 'Amanhã: '
                else 'Daqui a ' || (a.assessment_date - v_today) || ' dias: ' end
           || case lower(coalesce(a.assessment_type, '')) when 'test' then 'Teste' when 'exam' then 'Exame'
                when 'assignment' then 'Trabalho' when 'project' then 'Projeto' when 'oral' then 'Oral' else 'Avaliação' end
           || coalesce(' de ' || s.name, ''), 200),
         left(a.title || ' · ' || to_char(a.assessment_date, 'DD/MM')
           || case when a.assessment_date = v_today then ' · Boa sorte!' else ' · Ainda vais a tempo de rever.' end, 400),
         '/dashboard/subjects',
         t.fire_at
  from public.assessments a
  left join public.subjects s on s.id = a.subject_id
  left join public.notification_prefs p on p.user_id = a.user_id
  cross join lateral (select distinct x as days from unnest(array[coalesce(p.assessment_days, 1), 0]) x) d
  cross join lateral (
    select ((a.assessment_date - d.days)::timestamp + case when d.days = 0 then time '07:00' else time '08:00' end)
           at time zone 'Africa/Luanda' as fire_at
  ) t
  where coalesce(p.assessments_enabled, true)
    and a.assessment_date is not null
    and a.assessment_date >= v_today
    and (d.days = 0 or a.assessment_date > v_today)   -- no próprio dia só sai o aviso "Hoje"
    and t.fire_at <= now()
  on conflict do nothing;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 3) Prazos de tarefas por concluir. Sem hora marcada (23:59) → às 08:00, X dias antes.
  insert into public.notifications (user_id, kind, ref_id, dedupe_key, title, body, url, fire_at)
  select k.user_id, 'task', k.id, 'task:' || k.id || ':' || k.due_date,
         left('Prazo a terminar: ' || k.title, 200),
         left('Entrega '
           || case (k.due_date at time zone 'Africa/Luanda')::date - v_today
                when 0 then 'hoje' when 1 then 'amanhã'
                else 'a ' || to_char(k.due_date at time zone 'Africa/Luanda', 'DD/MM') end
           || case when f.end_of_day then ' (até ao fim do dia)'
                   else ' às ' || to_char(k.due_date at time zone 'Africa/Luanda', 'HH24:MI') end, 400),
         '/dashboard/tasks',
         f.fire_at
  from public.tasks k
  left join public.notification_prefs p on p.user_id = k.user_id
  cross join lateral (select coalesce(p.task_hours, 24) as hours,
                             to_char(k.due_date at time zone 'Africa/Luanda', 'HH24:MI') = '23:59' as end_of_day) h
  cross join lateral (
    select h.end_of_day,
           case when h.end_of_day
                then (((k.due_date at time zone 'Africa/Luanda')::date - (h.hours / 24))::timestamp + time '08:00') at time zone 'Africa/Luanda'
                else k.due_date - make_interval(hours => h.hours) end as fire_at
  ) f
  where coalesce(p.tasks_enabled, true)
    and coalesce(k.status, '') <> 'completed'
    and k.due_date is not null
    and k.due_date > now()
    and f.fire_at <= now()
  on conflict do nothing;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 4) Revisão (só depois de correr o 09_revisao.sql).
  if to_regprocedure('public.notifications_generate_reviews()') is not null then
    v_total := v_total + public.notifications_generate_reviews();
  end if;

  -- Limpeza: lembretes com mais de 60 dias.
  delete from public.notifications where fire_at < now() - interval '60 days';

  return v_total;
end $$;
revoke all on function public.notifications_generate() from public, anon, authenticated;

-- ---------------------------------------------------------------- ativar push (estudante)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.is_push_endpoint(p_endpoint) then raise exception 'invalid endpoint' using errcode = '22023'; end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();

  -- No máximo 10 dispositivos por conta (fica com os mais recentes).
  delete from public.push_subscriptions
  where user_id = v_uid
    and id not in (select id from public.push_subscriptions where user_id = v_uid order by created_at desc limit 10);
end $$;
revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- notificação de teste
create or replace function public.notification_test()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.notifications;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if exists (select 1 from public.notifications where user_id = v_uid and kind = 'test' and created_at > now() - interval '20 seconds') then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  insert into public.notifications (user_id, kind, dedupe_key, title, body, url, fire_at, push_status)
  values (v_uid, 'test', 'test:' || gen_random_uuid(), 'As notificações estão a funcionar', 'É assim que vais receber os lembretes da AULORA.', '/dashboard/notifications', now(), 'sent')
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'title', v_row.title, 'body', v_row.body, 'url', v_row.url);
end $$;
revoke all on function public.notification_test() from public, anon;
grant execute on function public.notification_test() to authenticated;

-- ---------------------------------------------------------------- envio (servidor da AULORA)
-- Gera os lembretes, reserva os que faltam enviar por push e devolve-os com os dispositivos.
create or replace function public.push_claim(p_secret text, p_limit integer default 200)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform aulora_private.check_dispatch_secret(p_secret);
  perform public.notifications_generate();

  -- Envios que ficaram presos (ex.: o servidor caiu a meio) não se repetem.
  update public.notifications set push_status = 'failed'
  where push_status = 'sending' and created_at < now() - interval '30 minutes';

  -- Sem dispositivos ou demasiado antigos: ficam só no sino da app.
  update public.notifications n set push_status = 'skipped'
  where n.push_status = 'pending'
    and (n.created_at < now() - interval '2 hours'
         or not exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id));

  with picked as (
    select id from public.notifications
    where push_status = 'pending' and fire_at <= now()
    order by fire_at
    limit greatest(1, least(coalesce(p_limit, 200), 500))
    for update skip locked
  ), claimed as (
    update public.notifications n set push_status = 'sending'
    from picked where n.id = picked.id
    returning n.id, n.user_id, n.kind, n.title, n.body, n.url
  )
  select jsonb_build_object(
    'notifications', coalesce((select jsonb_agg(to_jsonb(c)) from claimed c), '[]'::jsonb),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      where s.user_id in (select c.user_id from claimed c)
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end $$;

-- Regista o resultado do envio e apaga os dispositivos que deixaram de existir.
create or replace function public.push_report(p_secret text, p_sent uuid[], p_failed uuid[], p_gone text[], p_ok text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform aulora_private.check_dispatch_secret(p_secret);
  update public.notifications set push_status = 'sent'
    where id = any(coalesce(p_sent, '{}')) and push_status = 'sending';
  update public.notifications set push_status = 'failed'
    where id = any(coalesce(p_failed, '{}')) and push_status = 'sending';
  delete from public.push_subscriptions where endpoint = any(coalesce(p_gone, '{}'));
  update public.push_subscriptions set last_success_at = now() where endpoint = any(coalesce(p_ok, '{}'));
end $$;

revoke all on function public.push_claim(text, integer) from public;
revoke all on function public.push_report(text, uuid[], uuid[], text[], text[]) from public;
-- Chamadas pelo servidor sem sessão (papel anon); protegidas pelo segredo.
grant execute on function public.push_claim(text, integer) to anon;
grant execute on function public.push_report(text, uuid[], uuid[], text[], text[]) to anon;
