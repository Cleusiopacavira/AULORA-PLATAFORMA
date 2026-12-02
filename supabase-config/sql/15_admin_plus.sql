-- ============================================================================
-- AULORA — Painel de admin: saúde da AI, retenção, 2FA e configuração sem código
--
-- Corre DEPOIS do 14_admin_modulos.sql.
--   * ai_requests          — registo técnico de cada pedido à AI (fornecedor, modelo, ok/erro,
--                            tempo). Sem o conteúdo das mensagens. Guardado 30 dias.
--   * user_activity_days   — um registo por estudante por dia de uso (para ativos e retenção).
--   * admin_ai_health / admin_ai_by_day / admin_retention / admin_list_admins
--   * Definições novas: "ai_chain" (modelos e ordem), "limits" (Mochila, Kamba),
--     "catalog" (universidades e disciplinas do onboarding), "admin_require_2fa".
--   * 2FA: com "admin_require_2fa" ligado, as funções de admin só aceitam sessões
--     verificadas com a app autenticadora (aal2).
-- ============================================================================

-- ---------------------------------------------------------------- registo da AI
create table if not exists public.ai_requests (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid default auth.uid() references auth.users(id) on delete set null,
  route       text not null check (route in ('chat', 'plan', 'flashcards', 'kamba', 'kamba_chat')),
  provider    text not null check (provider in ('groq', 'gemini', 'openrouter', 'openai', 'deploy')),
  model       text not null check (char_length(model) <= 120),
  ok          boolean not null,
  ms          integer not null check (ms between 0 and 600000),
  error       text check (char_length(error) <= 300)
);
create index if not exists ai_requests_time_idx on public.ai_requests (created_at desc);

alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from anon, authenticated;

-- Os servidores da AULORA registam os pedidos com a sessão do estudante (só inserir).
create or replace function public.log_ai_request(p_route text, p_provider text, p_model text, p_ok boolean, p_ms integer, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.ai_requests (user_id, route, provider, model, ok, ms, error)
  values (auth.uid(), p_route, p_provider, left(p_model, 120), p_ok, least(greatest(coalesce(p_ms, 0), 0), 600000), left(p_error, 300));
  -- Limpeza ocasional (≈1 em 200 pedidos): só 30 dias de histórico.
  if random() < 0.005 then
    delete from public.ai_requests where created_at < now() - interval '30 days';
  end if;
exception when check_violation then
  null; -- registo inválido: ignora (nunca deve partir a resposta ao estudante)
end $$;
revoke all on function public.log_ai_request(text, text, text, boolean, integer, text) from public, anon;
grant execute on function public.log_ai_request(text, text, text, boolean, integer, text) to authenticated;

-- ---------------------------------------------------------------- atividade diária
create table if not exists public.user_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.user_activity_days enable row level security;
revoke all on public.user_activity_days from anon, authenticated;

-- Chamado ao abrir o painel: marca o dia de hoje (Luanda). Repetir no mesmo dia não faz nada.
create or replace function public.touch_activity()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.user_activity_days (user_id, day)
  values (auth.uid(), (now() at time zone 'Africa/Luanda')::date)
  on conflict do nothing;
end $$;
revoke all on function public.touch_activity() from public, anon;
grant execute on function public.touch_activity() to authenticated;

-- ---------------------------------------------------------------- 2FA dos admins
-- Nível de garantia da sessão (aal1 = palavra-passe; aal2 = também app autenticadora).
create or replace function public._session_aal()
returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1')
$$;

create or replace function public.assert_admin(p_super boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  r text;
  need_2fa boolean;
begin
  select role into r from public.admin_users where user_id = auth.uid();
  if r is null or (p_super and r <> 'super_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select coalesce((value #>> '{}')::boolean, false) into need_2fa from public.app_settings where key = 'admin_require_2fa';
  if coalesce(need_2fa, false) and public._session_aal() <> 'aal2' then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
end;
$$;

-- Lista de admins com o último acesso e se já têm 2FA.
create or replace function public.admin_list_admins()
returns table (user_id uuid, email text, role text, last_sign_in_at timestamptz, has_2fa boolean, added_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select a.user_id, u.email::text, a.role, u.last_sign_in_at,
           public._admin_count(format('select count(*) from auth.mfa_factors where user_id = %L and status = ''verified''', a.user_id)) > 0,
           a.created_at
    from public.admin_users a
    join auth.users u on u.id = a.user_id
    order by a.created_at;
end $$;

-- ---------------------------------------------------------------- saúde da AI
create or replace function public.admin_ai_health(p_hours integer default 24)
returns table (provider text, model text, total bigint, ok bigint, failed bigint, avg_ms integer, p95_ms integer,
               last_ok_at timestamptz, last_error_at timestamptz, last_error text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    with w as (
      select * from public.ai_requests
      where created_at > now() - make_interval(hours => least(greatest(p_hours, 1), 720))
    )
    select w.provider, w.model, count(*), count(*) filter (where w.ok), count(*) filter (where not w.ok),
           (avg(w.ms) filter (where w.ok))::int,
           (percentile_cont(0.95) within group (order by w.ms) filter (where w.ok))::int,
           max(w.created_at) filter (where w.ok),
           max(w.created_at) filter (where not w.ok),
           (select x.error from w x where x.provider = w.provider and x.model = w.model and not x.ok order by x.created_at desc limit 1)
    from w
    group by w.provider, w.model
    order by count(*) desc;
end $$;

create or replace function public.admin_ai_by_day(p_days integer default 14)
returns table (day date, ok bigint, failed bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select d::date,
           count(r.id) filter (where r.ok),
           count(r.id) filter (where r.ok = false)
    from generate_series((now() at time zone 'Africa/Luanda')::date - (least(greatest(p_days, 1), 30) - 1), (now() at time zone 'Africa/Luanda')::date, interval '1 day') d
    left join public.ai_requests r on (r.created_at at time zone 'Africa/Luanda')::date = d::date
    group by d
    order by d;
end $$;

-- ---------------------------------------------------------------- retenção e uso
create or replace function public.admin_retention()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_cohorts jsonb;
  v_daily jsonb;
  v_inst jsonb;
begin
  perform public.assert_admin();

  -- Ativos por dia (30 dias)
  select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'value', coalesce(a.n, 0)) order by d), '[]'::jsonb) into v_daily
  from generate_series(v_today - 29, v_today, interval '1 day') d
  left join (select day, count(*) as n from public.user_activity_days where day > v_today - 30 group by day) a on a.day = d::date;

  -- Coortes semanais (8 semanas): dos registados nessa semana, % ativos 1, 2, 3 e 4 semanas depois.
  select coalesce(jsonb_agg(c order by c ->> 'week' desc), '[]'::jsonb) into v_cohorts
  from (
    select jsonb_build_object(
      'week', w.week_start,
      'users', count(u.id),
      'w1', count(u.id) filter (where exists (select 1 from public.user_activity_days x where x.user_id = u.id and x.day between w.week_start + 7 and w.week_start + 13)),
      'w2', count(u.id) filter (where exists (select 1 from public.user_activity_days x where x.user_id = u.id and x.day between w.week_start + 14 and w.week_start + 20)),
      'w3', count(u.id) filter (where exists (select 1 from public.user_activity_days x where x.user_id = u.id and x.day between w.week_start + 21 and w.week_start + 27)),
      'w4', count(u.id) filter (where exists (select 1 from public.user_activity_days x where x.user_id = u.id and x.day between w.week_start + 28 and w.week_start + 34))
    ) as c
    from (
      select generate_series(date_trunc('week', v_today::timestamp)::date - 49, date_trunc('week', v_today::timestamp)::date, interval '7 days')::date as week_start
    ) w
    left join auth.users u on (u.created_at at time zone 'Africa/Luanda')::date between w.week_start and w.week_start + 6
    group by w.week_start
  ) q;

  -- Ativos nos últimos 30 dias por instituição (top 8)
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'value', n) order by n desc), '[]'::jsonb) into v_inst
  from (
    select coalesce(nullif(btrim(p.institution), ''), 'Sem instituição') as name, count(distinct a.user_id) as n
    from public.user_activity_days a
    left join public.profiles p on p.id = a.user_id
    where a.day > v_today - 30
    group by 1 order by 2 desc limit 8
  ) t;

  return jsonb_build_object(
    'dau', (select count(*) from public.user_activity_days where day = v_today),
    'wau', (select count(distinct user_id) from public.user_activity_days where day > v_today - 7),
    'mau', (select count(distinct user_id) from public.user_activity_days where day > v_today - 30),
    'tracked_since', (select min(day) from public.user_activity_days),
    'daily', v_daily,
    'cohorts', v_cohorts,
    'institutions', v_inst,
    'modules_30d', jsonb_build_object(
      'kamba',   public._admin_count($q$select count(distinct user_id) from public.kamba_notes where created_at > now() - interval '30 days'$q$),
      'review',  public._admin_count($q$select count(distinct user_id) from public.review_log where reviewed_at > now() - interval '30 days'$q$),
      'ai',      public._admin_count($q$select count(distinct user_id) from public.ai_requests where created_at > now() - interval '30 days' and route in ('chat', 'plan')$q$),
      'mochila', public._admin_count($q$select count(distinct user_id) from public.materials where created_at > now() - interval '30 days'$q$),
      'tasks',   public._admin_count($q$select count(distinct user_id) from public.tasks where created_at > now() - interval '30 days'$q$)
    )
  );
end $$;

-- ---------------------------------------------------------------- definições novas
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('maintenance', 'registrations_open', 'ai_messages_per_hour', 'modules', 'ai_chain', 'limits', 'catalog', 'admin_require_2fa'));

-- Valida uma lista de modelos: [{provider, model, enabled}], máx. 8.
create or replace function public._valid_ai_list(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) between 1 and 8
     and not exists (
       select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(e ->> 'provider', '') not in ('groq', 'gemini', 'openrouter', 'openai', 'deploy')
          or coalesce(e ->> 'model', '') !~ '^[A-Za-z0-9._:/-]{2,100}$'
          or coalesce(jsonb_typeof(e -> 'enabled'), '') <> 'boolean'
     )
$$;

-- Lista de textos curtos, sem repetidos: máx. p_max itens de até p_len caracteres.
create or replace function public._valid_text_list(p jsonb, p_max integer, p_len integer)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= p_max
     and not exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'string' or char_length(btrim(e #>> '{}')) not between 2 and p_len)
$$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  if p_key = 'maintenance' then
    if jsonb_typeof(p_value -> 'enabled') <> 'boolean' then raise exception 'invalid_value' using errcode = '22023'; end if;
    p_value := jsonb_build_object('enabled', p_value -> 'enabled', 'message', left(coalesce(p_value ->> 'message', ''), 500));
  elsif p_key = 'registrations_open' or p_key = 'admin_require_2fa' then
    if jsonb_typeof(p_value) <> 'boolean' then raise exception 'invalid_value' using errcode = '22023'; end if;
    -- Para ligar o 2FA obrigatório, quem liga tem de estar numa sessão com 2FA (para não ficar trancado de fora).
    if p_key = 'admin_require_2fa' and p_value = 'true'::jsonb and public._session_aal() <> 'aal2' then
      raise exception 'mfa_required' using errcode = '42501';
    end if;
  elsif p_key = 'ai_messages_per_hour' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 500 then raise exception 'invalid_value' using errcode = '22023'; end if;
    p_value := to_jsonb(round((p_value #>> '{}')::numeric)::int);
  elsif p_key = 'modules' then
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_each(p_value) e where e.key not in ('kamba', 'review', 'mochila', 'ai') or jsonb_typeof(e.value) <> 'boolean') then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  elsif p_key = 'ai_chain' then
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('text', 'vision'))
       or (p_value ? 'text' and not public._valid_ai_list(p_value -> 'text'))
       or (p_value ? 'vision' and not public._valid_ai_list(p_value -> 'vision')) then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  elsif p_key = 'limits' then
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_each(p_value) e where e.key not in ('mochila_quota_mb', 'kamba_per_day') or jsonb_typeof(e.value) <> 'number')
       or coalesce((p_value ->> 'mochila_quota_mb')::numeric, 100) not between 10 and 2000
       or coalesce((p_value ->> 'kamba_per_day')::numeric, 0) not between 0 and 500 then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  elsif p_key = 'catalog' then
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('institutions', 'subjects'))
       or (p_value ? 'institutions' and not public._valid_text_list(p_value -> 'institutions', 150, 120))
       or (p_value ? 'subjects' and not public._valid_text_list(p_value -> 'subjects', 80, 80)) then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  else
    raise exception 'invalid_key' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public._admin_log('settings.update', null, jsonb_build_object('key', p_key, 'value', p_value));
end;
$$;

-- ---------------------------------------------------------------- permissões
revoke all on function public._session_aal() from public, anon;
grant execute on function public._session_aal() to authenticated;
revoke all on function public._valid_ai_list(jsonb) from public, anon, authenticated;
revoke all on function public._valid_text_list(jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_list_admins() from public, anon;
revoke all on function public.admin_ai_health(integer) from public, anon;
revoke all on function public.admin_ai_by_day(integer) from public, anon;
revoke all on function public.admin_retention() from public, anon;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_list_admins(), public.admin_ai_health(integer), public.admin_ai_by_day(integer),
  public.admin_retention(), public.admin_set_setting(text, jsonb) to authenticated;
