-- ============================================================================
-- AULORA — 18 · Control Center: hierarquia administrativa, permissões e auditoria
--
-- Requisitos: SQL 04, 05, 14, 15 (e 07, 09, 10, 12, 16, 17 para as métricas dos módulos —
-- se faltarem, as contagens desses módulos ficam a 0 sem erro).
--
-- ⚠ ANTES DE EXECUTAR:
--   1. Supabase → Authentication → Multi-Factor → ativa "TOTP (App Authenticator)".
--   2. Garante que cada SUPER ADMIN já ativou a verificação em dois passos (Admin → /admin-2fa).
--      A partir deste ficheiro, o 2FA é OBRIGATÓRIO para super admins (o servidor recusa
--      as operações sem sessão aal2). Se ficares trancado, usa 18b_RECUPERAR_super_admin.sql.
--
-- O que muda:
--   * Três níveis: super_admin (tudo) · admin (áreas atribuídas pelo super admin) · support (só suporte).
--   * Permissões por área verificadas NA BASE DE DADOS em cada função (não só na interface):
--       analytics · users · modules · ai · support · announcements · audit · security
--     Só o super admin: papéis e permissões, apagar contas, definições, notificações para todos,
--     sessões e editar perfis.
--   * Nunca fica sem super admin (o último não pode ser removido nem rebaixado, nem a conta apagada).
--   * Operações de risco (papéis, permissões, apagar conta, terminar sessões) exigem 2FA confirmado
--     nos últimos 10 minutos (reautenticação).
--   * Auditoria só de acréscimo: não se edita nem apaga (nem pelas funções do painel).
--   * Registo de entrada no painel, sessões ativas e revogação, alertas administrativos.
--   * Suporte: prioridade, responsável, pesquisa e histórico de cada pedido.
--   * Utilizadores: filtros, ordenação, último dia ativo, histórico e edição de perfil.
--   * Visão geral com períodos e comparação, estado dos módulos, erros da AI.
--   * Anúncios por instituição (público-alvo) e módulos Lab/Research ligáveis nas Definições.
--
-- Só acrescenta (colunas, tabelas, funções). Pode correr mais de uma vez.
-- ============================================================================

-- ---------------------------------------------------------------- papéis e permissões
alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users add constraint admin_users_role_check check (role in ('admin', 'super_admin', 'support'));
alter table public.admin_users add column if not exists permissions text[];
alter table public.admin_users drop constraint if exists admin_users_permissions_check;
alter table public.admin_users add constraint admin_users_permissions_check check (
  permissions is null
  or permissions <@ array['analytics', 'users', 'modules', 'ai', 'support', 'announcements', 'audit', 'security']::text[]
);

/** Áreas que um papel "admin" pode receber. */
create or replace function public.admin_areas()
returns text[] language sql immutable set search_path = '' as $$
  select array['analytics', 'users', 'modules', 'ai', 'support', 'announcements', 'audit', 'security']::text[]
$$;

/* Nunca fica sem super admin: o último não pode ser removido, rebaixado nem apagado. */
create or replace function public._protect_last_super()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'super_admin'
     and (tg_op = 'DELETE' or new.role <> 'super_admin')
     and not exists (select 1 from public.admin_users where role = 'super_admin' and user_id <> old.user_id) then
    raise exception 'last_super_admin' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists admin_users_protect_last_super on public.admin_users;
create trigger admin_users_protect_last_super before update or delete on public.admin_users
  for each row execute function public._protect_last_super();

/* 2FA: obrigatório para super admins; para os outros, quando a definição admin_require_2fa está ligada. */
create or replace function public._assert_admin_mfa(p_role text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  need boolean;
begin
  select coalesce((value #>> '{}')::boolean, false) into need from public.app_settings where key = 'admin_require_2fa';
  if (p_role = 'super_admin' or coalesce(need, false)) and public._session_aal() <> 'aal2' then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
end $$;

/* Lança 'forbidden' se quem chama não for admin (o papel "support" não passa aqui). */
create or replace function public.assert_admin(p_super boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  r text;
begin
  select role into r from public.admin_users where user_id = auth.uid();
  if r is null or r not in ('admin', 'super_admin') or (p_super and r <> 'super_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public._assert_admin_mfa(r);
end $$;

/* Tem a permissão? super_admin: todas; admin: as atribuídas (null = todas as áreas); support: só "support". */
create or replace function public.admin_has_perm(p_perm text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case a.role
             when 'super_admin' then true
             when 'admin' then p_perm = any(public.admin_areas()) and (a.permissions is null or p_perm = any(a.permissions))
             when 'support' then p_perm = 'support'
             else false
           end
    from public.admin_users a where a.user_id = auth.uid()
  ), false)
$$;

create or replace function public.assert_perm(p_perm text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  r text;
begin
  if not public.admin_has_perm(p_perm) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select role into r from public.admin_users where user_id = auth.uid();
  perform public._assert_admin_mfa(r);
end $$;

/* O próprio: papel e áreas efetivas (para o painel decidir o que mostrar; o servidor volta a verificar). */
create or replace function public.admin_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when a.user_id is null then null else jsonb_build_object(
    'role', a.role,
    'permissions', to_jsonb(case a.role
      when 'super_admin' then public.admin_areas()
      when 'support' then array['support']::text[]
      else coalesce(a.permissions, public.admin_areas()) end),
    'mfa_required', a.role = 'super_admin' or coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'admin_require_2fa'), false)
  ) end
  from (select auth.uid() as uid) me
  left join public.admin_users a on a.user_id = me.uid
$$;

/* Reautenticação: 2FA confirmado nos últimos p_minutes minutos (claim "amr" do JWT). */
create or replace function public._recent_mfa(p_minutes integer default 10)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr') = 'array'
           then nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr' else '[]'::jsonb end
    ) e
    where e ->> 'method' = 'totp'
      and (e ->> 'timestamp') ~ '^\d+$'
      and (e ->> 'timestamp')::bigint > extract(epoch from now())::bigint - greatest(p_minutes, 1) * 60
  )
$$;

create or replace function public.assert_recent_mfa()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._recent_mfa(10) then
    raise exception 'reauth_required' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- auditoria só de acréscimo
alter table public.admin_audit_log add column if not exists resource text;
alter table public.admin_audit_log add column if not exists result text not null default 'success';
alter table public.admin_audit_log drop constraint if exists admin_audit_log_result_check;
alter table public.admin_audit_log add constraint admin_audit_log_result_check check (result in ('success', 'failure', 'denied'));
create index if not exists admin_audit_log_action_idx on public.admin_audit_log (action, created_at desc);
create index if not exists admin_audit_log_target_idx on public.admin_audit_log (target_user_id, created_at desc);

create or replace function public._audit_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- IFs separados: NEW/OLD não existem em todas as operações (DELETE, TRUNCATE).
  if tg_op = 'INSERT' then
    new.resource := coalesce(new.resource, split_part(new.action, '.', 1));
    return new;
  end if;
  -- Única alteração permitida: o "on delete set null" do autor quando a conta é apagada.
  if tg_op = 'UPDATE' then
    if new.id = old.id and new.action = old.action and new.details = old.details and new.created_at = old.created_at
       and new.actor_email is not distinct from old.actor_email and new.target_email is not distinct from old.target_email
       and new.target_user_id is not distinct from old.target_user_id and new.resource is not distinct from old.resource
       and new.result = old.result and (new.actor_id is null or new.actor_id = old.actor_id) then
      return new;
    end if;
  end if;
  raise exception 'audit_log_immutable' using errcode = '42501';
end $$;
drop trigger if exists admin_audit_log_guard on public.admin_audit_log;
create trigger admin_audit_log_guard before insert or update or delete on public.admin_audit_log
  for each row execute function public._audit_guard();
drop trigger if exists admin_audit_log_no_truncate on public.admin_audit_log;
create trigger admin_audit_log_no_truncate before truncate on public.admin_audit_log
  for each statement execute function public._audit_guard();

/** Ações consideradas críticas (alertas e destaque na auditoria). */
create or replace function public._critical_action(p_action text)
returns boolean language sql immutable set search_path = '' as $$
  select p_action in ('user.role', 'admin.permissions', 'user.delete', 'security.sessions_revoked', 'user.profile')
      or p_action like 'settings.%' or p_action = 'push.broadcast'
$$;

-- Lista com filtros (ação, autor, período, pesquisa).
create or replace function public.admin_audit_search(
  p_action text default null, p_actor text default null, p_search text default null,
  p_from timestamptz default null, p_to timestamptz default null, p_limit integer default 50, p_offset integer default 0
)
returns table (
  id bigint, actor_email text, action text, resource text, target_email text, details jsonb,
  result text, critical boolean, created_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
  pattern text;
begin
  perform public.assert_perm('audit');
  if q is not null then
    pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return query
    select l.id, l.actor_email, l.action, coalesce(l.resource, split_part(l.action, '.', 1)), l.target_email, l.details,
           l.result, public._critical_action(l.action), l.created_at, count(*) over ()
    from public.admin_audit_log l
    where (p_action is null or p_action = '' or l.action = p_action or l.action like p_action || '.%')
      and (p_actor is null or p_actor = '' or l.actor_email ilike p_actor)
      and (pattern is null or l.target_email ilike pattern or l.actor_email ilike pattern or l.details::text ilike pattern)
      and (p_from is null or l.created_at >= p_from)
      and (p_to is null or l.created_at < p_to)
    order by l.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Entrada no painel: uma linha de auditoria por sessão (claim session_id).
create table if not exists public.admin_session_log (
  session_id text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_session_log enable row level security;
revoke all on public.admin_session_log from anon, authenticated;

create or replace function public.admin_note_session()
returns void language plpgsql security definer set search_path = '' as $$
declare
  sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
begin
  if sid is null or not exists (select 1 from public.admin_users where user_id = auth.uid()) then
    return;
  end if;
  insert into public.admin_session_log (session_id, user_id) values (left(sid, 100), auth.uid()) on conflict do nothing;
  if found then
    perform public._admin_log('admin.login', auth.uid(), jsonb_build_object('aal', public._session_aal()));
    delete from public.admin_session_log where created_at < now() - interval '120 days';
  end if;
end $$;

-- ---------------------------------------------------------------- papéis, permissões e sessões (super admin)
create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  perform public.assert_recent_mfa();
  if p_user = auth.uid() then
    raise exception 'cannot_target_self' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_role is null or p_role = 'none' then
    delete from public.admin_users where user_id = p_user;
  elsif p_role in ('admin', 'super_admin', 'support') then
    insert into public.admin_users (user_id, role, created_by)
    values (p_user, p_role, auth.uid())
    on conflict (user_id) do update
      set role = excluded.role,
          -- as áreas só se aplicam ao papel "admin"
          permissions = case when excluded.role = 'admin' then public.admin_users.permissions else null end;
  else
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  perform public._admin_log('user.role', p_user, jsonb_build_object('role', coalesce(p_role, 'none')));
end $$;

create or replace function public.admin_set_permissions(p_user uuid, p_permissions text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  clean text[];
begin
  perform public.assert_admin(true);
  perform public.assert_recent_mfa();
  if not exists (select 1 from public.admin_users where user_id = p_user and role = 'admin') then
    raise exception 'not_admin' using errcode = '22023';
  end if;
  if p_permissions is not null then
    select coalesce(array_agg(distinct x order by x), '{}') into clean from unnest(p_permissions) x;
    if not clean <@ public.admin_areas() then
      raise exception 'invalid_permission' using errcode = '22023';
    end if;
  end if;
  update public.admin_users set permissions = clean where user_id = p_user;
  perform public._admin_log('admin.permissions', p_user, jsonb_build_object('permissions', coalesce(to_jsonb(clean), '"todas"'::jsonb)));
end $$;

create or replace function public.admin_list_staff()
returns table (user_id uuid, email text, full_name text, role text, permissions text[], last_sign_in_at timestamptz,
               has_2fa boolean, added_at timestamptz, sessions bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('security');
  return query
    select a.user_id, u.email::text, coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'), a.role, a.permissions, u.last_sign_in_at,
           public._admin_count(format('select count(*) from auth.mfa_factors where user_id = %L and status = ''verified''', a.user_id)) > 0,
           a.created_at,
           public._admin_count(format('select count(*) from auth.sessions where user_id = %L', a.user_id))
    from public.admin_users a
    join auth.users u on u.id = a.user_id
    left join public.profiles p on p.id = a.user_id
    order by case a.role when 'super_admin' then 0 when 'admin' then 1 else 2 end, a.created_at;
end $$;

create or replace function public.admin_list_sessions(p_user uuid)
returns table (id uuid, created_at timestamptz, updated_at timestamptz, aal text, user_agent text, is_current boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
begin
  perform public.assert_admin(true);
  return query
    select s.id, s.created_at, s.updated_at, s.aal::text, left(s.user_agent, 160), s.id::text = sid
    from auth.sessions s
    where s.user_id = p_user
    order by s.updated_at desc nulls last
    limit 50;
end $$;

-- Termina todas as sessões de uma conta (o acesso já emitido expira em ≤ 1 hora).
create or replace function public.admin_revoke_sessions(p_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform public.assert_admin(true);
  perform public.assert_recent_mfa();
  if p_user = auth.uid() then
    raise exception 'cannot_target_self' using errcode = '22023';
  end if;
  delete from auth.sessions where user_id = p_user;
  get diagnostics n = row_count;
  perform public._admin_log('security.sessions_revoked', p_user, jsonb_build_object('sessions', n));
  return n;
end $$;

-- ---------------------------------------------------------------- utilizadores
create or replace function public.admin_list_users2(
  p_search text default null, p_filter text default 'all', p_institution text default null,
  p_sort text default 'created_desc', p_limit integer default 25, p_offset integer default 0
)
returns table (
  id uuid, email text, full_name text, institution text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed_at timestamptz,
  role text, suspended boolean, last_active date, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
  inst text := nullif(lower(trim(coalesce(p_institution, ''))), '');
  pattern text;
begin
  perform public.assert_perm('users');
  if q is not null then
    pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return query
    with base as (
      select u.id, u.email::text as email,
             coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name') as full_name,
             nullif(btrim(p.institution), '') as institution,
             u.created_at, u.last_sign_in_at, u.email_confirmed_at,
             a.role, (s.user_id is not null) as suspended,
             (select max(d.day) from public.user_activity_days d where d.user_id = u.id) as last_active
      from auth.users u
      left join public.profiles p on p.id = u.id
      left join public.admin_users a on a.user_id = u.id
      left join public.user_suspensions s on s.user_id = u.id
      where (pattern is null or u.email ilike pattern or coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name', '') ilike pattern)
        and (inst is null or (inst = 'sem' and nullif(btrim(p.institution), '') is null) or lower(btrim(p.institution)) = inst)
        and (case coalesce(p_filter, 'all')
               when 'confirmed'   then u.email_confirmed_at is not null
               when 'unconfirmed' then u.email_confirmed_at is null
               when 'suspended'   then s.user_id is not null
               when 'admins'      then a.user_id is not null
               when 'active7'     then exists (select 1 from public.user_activity_days d where d.user_id = u.id and d.day > (now() at time zone 'Africa/Luanda')::date - 7)
               when 'inactive30'  then not exists (select 1 from public.user_activity_days d where d.user_id = u.id and d.day > (now() at time zone 'Africa/Luanda')::date - 30)
               else true
             end)
    )
    select b.id, b.email, b.full_name, b.institution, b.created_at, b.last_sign_in_at, b.email_confirmed_at,
           b.role, b.suspended, b.last_active, count(*) over ()
    from base b
    order by
      case when p_sort = 'created_asc' then b.created_at end asc,
      case when p_sort = 'last_active' then b.last_active end desc nulls last,
      case when p_sort = 'name' then lower(coalesce(b.full_name, b.email)) end asc,
      case when p_sort = 'email' then lower(b.email) end asc,
      b.created_at desc
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function public.admin_institutions()
returns table (name text, users bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (public.admin_has_perm('users') or public.admin_has_perm('analytics')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select coalesce(nullif(btrim(p.institution), ''), 'Sem instituição'), count(*)
    from auth.users u left join public.profiles p on p.id = u.id
    group by 1 order by 2 desc, 1 limit 200;
end $$;

-- Editar dados permitidos do perfil (só super admin).
create or replace function public.admin_update_profile(p_user uuid, p_full_name text, p_institution text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n text := nullif(left(btrim(coalesce(p_full_name, '')), 120), '');
  i text := nullif(left(btrim(coalesce(p_institution, '')), 150), '');
begin
  perform public.assert_admin(true);
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.profiles (id, full_name, institution) values (p_user, n, i)
  on conflict (id) do update set full_name = excluded.full_name, institution = excluded.institution;
  perform public._admin_log('user.profile', p_user, jsonb_build_object('full_name', n, 'institution', i));
end $$;

create or replace function public.admin_user_history(p_user uuid, p_limit integer default 30)
returns table (id bigint, actor_email text, action text, details jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('users');
  return query
    select l.id, l.actor_email, l.action, l.details, l.created_at
    from public.admin_audit_log l
    where l.target_user_id = p_user
    order by l.created_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100);
end $$;

-- ---------------------------------------------------------------- visão geral (períodos e comparação)
create or replace function public.admin_overview(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := case when p_days in (7, 30, 90) then p_days else 30 end;
  today date := (now() at time zone 'Africa/Luanda')::date;
  start_d date := today - (n - 1);
  prev_d date := today - (2 * n - 1);
  v_series jsonb;
  v_inst jsonb;
begin
  perform public.assert_perm('analytics');

  select coalesce(jsonb_agg(jsonb_build_object(
           'day', g.d::date,
           'signups', (select count(*) from auth.users u where (u.created_at at time zone 'Africa/Luanda')::date = g.d::date),
           'users', (select count(*) from auth.users u where (u.created_at at time zone 'Africa/Luanda')::date <= g.d::date),
           'active', (select count(*) from public.user_activity_days a where a.day = g.d::date),
           'ai_ok', (select count(*) from public.ai_requests r where r.ok and (r.created_at at time zone 'Africa/Luanda')::date = g.d::date),
           'ai_failed', (select count(*) from public.ai_requests r where not r.ok and (r.created_at at time zone 'Africa/Luanda')::date = g.d::date)
         ) order by g.d), '[]'::jsonb)
    into v_series
  from generate_series(start_d::timestamp, today::timestamp, interval '1 day') g (d);

  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'value', c) order by c desc), '[]'::jsonb) into v_inst
  from (
    select coalesce(nullif(btrim(p.institution), ''), 'Sem instituição') as name, count(*) as c
    from auth.users u left join public.profiles p on p.id = u.id
    group by 1 order by 2 desc limit 8
  ) t;

  return jsonb_build_object(
    'days', n,
    'today', today,
    'users_total', (select count(*) from auth.users),
    'users_confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'users_suspended', (select count(*) from public.user_suspensions),
    'signups', (select count(*) from auth.users where (created_at at time zone 'Africa/Luanda')::date >= start_d),
    'signups_prev', (select count(*) from auth.users where (created_at at time zone 'Africa/Luanda')::date between prev_d and start_d - 1),
    'active', (select count(distinct user_id) from public.user_activity_days where day >= start_d),
    'active_prev', (select count(distinct user_id) from public.user_activity_days where day between prev_d and start_d - 1),
    'dau', (select count(*) from public.user_activity_days where day = today),
    'wau', (select count(distinct user_id) from public.user_activity_days where day > today - 7),
    'mau', (select count(distinct user_id) from public.user_activity_days where day > today - 30),
    'tracked_since', (select min(day) from public.user_activity_days),
    'ai_ok', (select count(*) from public.ai_requests where ok and (created_at at time zone 'Africa/Luanda')::date >= start_d),
    'ai_ok_prev', (select count(*) from public.ai_requests where ok and (created_at at time zone 'Africa/Luanda')::date between prev_d and start_d - 1),
    'ai_failed', (select count(*) from public.ai_requests where not ok and (created_at at time zone 'Africa/Luanda')::date >= start_d),
    'ai_since', (select min(created_at) from public.ai_requests),
    'series', v_series,
    'institutions', v_inst
  );
end $$;

-- Frequência: em quantos dos últimos 30 dias cada estudante esteve ativo (distribuição).
create or replace function public.admin_activity_frequency()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
begin
  perform public.assert_perm('analytics');
  return (
    with per_user as (
      select user_id, count(*) as days from public.user_activity_days where day > today - 30 group by user_id
    )
    select jsonb_build_object(
      'registered', (select count(*) from auth.users),
      'active_30d', (select count(*) from per_user),
      'buckets', jsonb_build_array(
        jsonb_build_object('label', '1 dia', 'value', (select count(*) from per_user where days = 1)),
        jsonb_build_object('label', '2–3 dias', 'value', (select count(*) from per_user where days between 2 and 3)),
        jsonb_build_object('label', '4–7 dias', 'value', (select count(*) from per_user where days between 4 and 7)),
        jsonb_build_object('label', '8–14 dias', 'value', (select count(*) from per_user where days between 8 and 14)),
        jsonb_build_object('label', '15+ dias', 'value', (select count(*) from per_user where days >= 15))
      )
    )
  );
end $$;

-- ---------------------------------------------------------------- módulos (13)
create or replace function public.admin_module_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
  m record;
  out jsonb := '[]'::jsonb;
begin
  perform public.assert_perm('modules');
  for m in
    select * from (values
      ('inicio',        'select count(distinct user_id) from public.user_activity_days where day > (now() at time zone ''Africa/Luanda'')::date - 30', 'select count(*) from auth.users', null::text),
      ('planner',       'select count(distinct user_id) from public.events where created_at > now() - interval ''30 days''', 'select count(*) from public.events', null),
      ('tasks',         'select count(distinct user_id) from public.tasks where created_at > now() - interval ''30 days''', 'select count(*) from public.tasks', null),
      ('subjects',      'select count(distinct user_id) from public.subjects where created_at > now() - interval ''30 days''', 'select count(*) from public.subjects', null),
      ('review',        'select count(distinct user_id) from public.review_log where reviewed_at > now() - interval ''30 days''', 'select count(*) from public.review_cards', 'flashcards'),
      ('kamba',         'select count(distinct user_id) from public.kamba_notes where created_at > now() - interval ''30 days''', 'select count(*) from public.kamba_notes', 'kamba'),
      ('mochila',       'select count(distinct user_id) from public.materials where created_at > now() - interval ''30 days''', 'select count(*) from public.materials where uploaded', null),
      ('lab',           'select count(distinct user_id) from public.lab_progress where completed_at > now() - interval ''30 days''', 'select count(*) from public.lab_projects', 'lab'),
      ('research',      'select count(distinct user_id) from public.research_projects where updated_at > now() - interval ''30 days''', 'select count(*) from public.research_projects', 'research'),
      ('ai',            'select count(distinct user_id) from public.ai_requests where route in (''chat'', ''plan'') and created_at > now() - interval ''30 days''', 'select count(*) from public.ai_requests where route in (''chat'', ''plan'')', 'chat'),
      ('notifications', 'select count(distinct user_id) from public.push_subscriptions', 'select count(*) from public.notifications', null),
      ('profile',       'select count(*) from public.profiles where coalesce(btrim(institution), '''') <> ''''', 'select count(*) from public.profiles', null),
      ('support',       'select count(distinct user_id) from public.support_tickets where created_at > now() - interval ''30 days''', 'select count(*) from public.support_tickets', null)
    ) as t (key, users_sql, items_sql, ai_route)
  loop
    out := out || jsonb_build_array(jsonb_build_object(
      'key', m.key,
      'users_30d', public._admin_count(m.users_sql),
      'items', public._admin_count(m.items_sql),
      'ai_requests_7d', case when m.ai_route is null then null else
        (select count(*) from public.ai_requests r where r.created_at > now() - interval '7 days'
           and (r.route = m.ai_route or (m.ai_route = 'kamba' and r.route = 'kamba_chat') or (m.ai_route = 'chat' and r.route = 'plan'))) end,
      'ai_failed_7d', case when m.ai_route is null then null else
        (select count(*) from public.ai_requests r where not r.ok and r.created_at > now() - interval '7 days'
           and (r.route = m.ai_route or (m.ai_route = 'kamba' and r.route = 'kamba_chat') or (m.ai_route = 'chat' and r.route = 'plan'))) end
    ));
  end loop;
  return jsonb_build_object('today', today, 'modules', out);
end $$;

-- ---------------------------------------------------------------- saúde da AI: erros e funcionalidades
create or replace function public.admin_ai_errors(p_hours integer default 72, p_limit integer default 30)
returns table (created_at timestamptz, route text, provider text, model text, ms integer, error text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('ai');
  return query
    select r.created_at, r.route, r.provider, r.model, r.ms, r.error
    from public.ai_requests r
    where not r.ok and r.created_at > now() - make_interval(hours => least(greatest(coalesce(p_hours, 72), 1), 720))
    order by r.created_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100);
end $$;

create or replace function public.admin_ai_by_route(p_hours integer default 168)
returns table (route text, total bigint, failed bigint, avg_ms integer, p95_ms integer, users bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('ai');
  return query
    select r.route, count(*), count(*) filter (where not r.ok),
           (avg(r.ms) filter (where r.ok))::integer,
           (percentile_cont(0.95) within group (order by r.ms) filter (where r.ok))::integer,
           count(distinct r.user_id)
    from public.ai_requests r
    where r.created_at > now() - make_interval(hours => least(greatest(coalesce(p_hours, 168), 1), 720))
    group by r.route
    order by count(*) desc;
end $$;

-- ---------------------------------------------------------------- suporte: prioridade, responsável, histórico
alter table public.support_tickets add column if not exists priority text not null default 'normal';
alter table public.support_tickets drop constraint if exists support_tickets_priority_check;
alter table public.support_tickets add constraint support_tickets_priority_check check (priority in ('low', 'normal', 'high', 'urgent'));
alter table public.support_tickets add column if not exists assigned_to uuid references auth.users (id) on delete set null;
create index if not exists support_tickets_assigned_idx on public.support_tickets (assigned_to, status);

create table if not exists public.support_ticket_events (
  id         bigint generated always as identity primary key,
  ticket_id  uuid not null references public.support_tickets (id) on delete cascade,
  actor_id   uuid references auth.users (id) on delete set null,
  kind       text not null check (kind in ('reply', 'status', 'priority', 'assign', 'note')),
  body       text check (char_length(body) <= 4000),
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_events_ticket_idx on public.support_ticket_events (ticket_id, created_at);
alter table public.support_ticket_events enable row level security;
revoke all on public.support_ticket_events from anon, authenticated;

create or replace function public.admin_list_tickets2(
  p_status text default 'all', p_search text default null, p_priority text default null, p_assigned text default null,
  p_limit integer default 30, p_offset integer default 0
)
returns table (
  id uuid, user_id uuid, user_email text, user_name text, category text, subject text, message text, status text,
  priority text, assigned_to uuid, assignee_email text, admin_reply text, replied_at timestamptz,
  created_at timestamptz, updated_at timestamptz, events bigint, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
  pattern text;
begin
  perform public.assert_perm('support');
  if q is not null then
    pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return query
    select t.id, t.user_id, u.email::text, coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'),
           t.category, t.subject, t.message, t.status, t.priority, t.assigned_to, au.email::text,
           t.admin_reply, t.replied_at, t.created_at, t.updated_at,
           (select count(*) from public.support_ticket_events e where e.ticket_id = t.id),
           count(*) over ()
    from public.support_tickets t
    join auth.users u on u.id = t.user_id
    left join public.profiles p on p.id = t.user_id
    left join auth.users au on au.id = t.assigned_to
    where (p_status is null or p_status = 'all' or t.status = p_status)
      and (p_priority is null or p_priority = '' or t.priority = p_priority)
      and (p_assigned is null or p_assigned = '' or (p_assigned = 'me' and t.assigned_to = auth.uid()) or (p_assigned = 'none' and t.assigned_to is null))
      and (pattern is null or t.subject ilike pattern or t.message ilike pattern or u.email ilike pattern)
    order by (t.status = 'resolved'),
             case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
             t.created_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function public.admin_ticket_events(p_id uuid)
returns table (id bigint, actor_email text, kind text, body text, meta jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('support');
  return query
    select e.id, u.email::text, e.kind, e.body, e.meta, e.created_at
    from public.support_ticket_events e
    left join auth.users u on u.id = e.actor_id
    where e.ticket_id = p_id
    order by e.created_at;
end $$;

/* Uma ação sobre um pedido: responder, mudar estado/prioridade, atribuir. Cada mudança fica no histórico. */
create or replace function public.admin_ticket_action(
  p_id uuid, p_status text default null, p_reply text default null, p_priority text default null,
  p_assign uuid default null, p_unassign boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.support_tickets%rowtype;
  reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  perform public.assert_perm('support');
  select * into t from public.support_tickets where id = p_id for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_status is not null and p_status not in ('open', 'in_progress', 'resolved') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_priority is not null and p_priority not in ('low', 'normal', 'high', 'urgent') then
    raise exception 'invalid_priority' using errcode = '22023';
  end if;
  -- Só se atribui a quem pode tratar suporte (super admin, admin com a área ou suporte).
  if p_assign is not null and not exists (
    select 1 from public.admin_users a where a.user_id = p_assign
      and (a.role in ('super_admin', 'support') or (a.role = 'admin' and (a.permissions is null or 'support' = any(a.permissions))))
  ) then
    raise exception 'invalid_assignee' using errcode = '22023';
  end if;

  if reply is not null then
    insert into public.support_ticket_events (ticket_id, actor_id, kind, body) values (p_id, auth.uid(), 'reply', left(reply, 4000));
  end if;
  if p_status is not null and p_status <> t.status then
    insert into public.support_ticket_events (ticket_id, actor_id, kind, meta) values (p_id, auth.uid(), 'status', jsonb_build_object('from', t.status, 'to', p_status));
  end if;
  if p_priority is not null and p_priority <> t.priority then
    insert into public.support_ticket_events (ticket_id, actor_id, kind, meta) values (p_id, auth.uid(), 'priority', jsonb_build_object('from', t.priority, 'to', p_priority));
  end if;
  if (p_assign is not null and p_assign is distinct from t.assigned_to) or (p_unassign and t.assigned_to is not null) then
    insert into public.support_ticket_events (ticket_id, actor_id, kind, meta)
    values (p_id, auth.uid(), 'assign', jsonb_build_object('to', (select email from auth.users where id = case when p_unassign then null else p_assign end)));
  end if;

  update public.support_tickets
     set status = coalesce(p_status, status),
         priority = coalesce(p_priority, priority),
         assigned_to = case when p_unassign then null else coalesce(p_assign, assigned_to) end,
         admin_reply = coalesce(left(reply, 4000), admin_reply),
         replied_at = case when reply is not null then now() else replied_at end,
         updated_at = now()
   where id = p_id;

  perform public._admin_log('ticket.update', t.user_id, jsonb_build_object(
    'id', p_id, 'status', coalesce(p_status, t.status), 'priority', coalesce(p_priority, t.priority),
    'replied', reply is not null, 'assigned', p_assign is not null or p_unassign));
end $$;

-- Quem pode receber pedidos (para o menu "Atribuir").
create or replace function public.admin_support_agents()
returns table (user_id uuid, email text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('support');
  return query
    select a.user_id, u.email::text, a.role
    from public.admin_users a join auth.users u on u.id = a.user_id
    where a.role in ('super_admin', 'support') or (a.role = 'admin' and (a.permissions is null or 'support' = any(a.permissions)))
    order by u.email;
end $$;

-- ---------------------------------------------------------------- anúncios por instituição
alter table public.announcements add column if not exists audience_institution text check (char_length(audience_institution) <= 150);

drop policy if exists "announcements: ver ativos ou admin" on public.announcements;
create policy "announcements: ver ativos ou admin" on public.announcements
  for select to authenticated using (
    (
      active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
      and (
        audience_institution is null
        or exists (select 1 from public.profiles p where p.id = (select auth.uid())
                   and lower(btrim(p.institution)) = lower(btrim(audience_institution)))
      )
    )
    or public.is_admin()
  );

create or replace function public.admin_save_announcement2(
  p_id uuid, p_title text, p_body text, p_level text, p_active boolean,
  p_starts timestamptz default null, p_ends timestamptz default null, p_audience text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  aud text := nullif(left(btrim(coalesce(p_audience, '')), 150), '');
begin
  perform public.assert_perm('announcements');
  if p_ends is not null and p_starts is not null and p_ends <= p_starts then
    raise exception 'invalid_dates' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.announcements (title, body, level, active, starts_at, ends_at, audience_institution, created_by)
    values (trim(p_title), coalesce(trim(p_body), ''), coalesce(p_level, 'info'), coalesce(p_active, true), p_starts, p_ends, aud, auth.uid())
    returning id into new_id;
    perform public._admin_log('announcement.create', null, jsonb_build_object('id', new_id, 'title', p_title, 'audience', coalesce(aud, 'todos')));
  else
    update public.announcements
      set title = trim(p_title), body = coalesce(trim(p_body), ''), level = coalesce(p_level, 'info'),
          active = coalesce(p_active, true), starts_at = p_starts, ends_at = p_ends, audience_institution = aud, updated_at = now()
      where id = p_id
      returning id into new_id;
    if new_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    perform public._admin_log('announcement.update', null, jsonb_build_object('id', new_id, 'title', p_title, 'audience', coalesce(aud, 'todos')));
  end if;
  return new_id;
end $$;

-- ---------------------------------------------------------------- definições: avisos por módulo
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('maintenance', 'registrations_open', 'ai_messages_per_hour', 'modules', 'ai_chain', 'limits', 'catalog', 'admin_require_2fa', 'module_notices'));

-- ---------------------------------------------------------------- alertas do cabeçalho
create or replace function public.admin_alerts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  out jsonb := '{}'::jsonb;
begin
  if not exists (select 1 from public.admin_users where user_id = auth.uid()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if public.admin_has_perm('support') then
    out := out || jsonb_build_object(
      'tickets_open', (select count(*) from public.support_tickets where status = 'open'),
      'tickets_urgent', (select count(*) from public.support_tickets where status <> 'resolved' and priority in ('urgent', 'high')),
      'tickets_mine', (select count(*) from public.support_tickets where status <> 'resolved' and assigned_to = auth.uid()));
  end if;
  if public.admin_has_perm('ai') then
    out := out || jsonb_build_object(
      'ai_total_1h', (select count(*) from public.ai_requests where created_at > now() - interval '1 hour'),
      'ai_failed_1h', (select count(*) from public.ai_requests where not ok and created_at > now() - interval '1 hour'));
  end if;
  if public.admin_has_perm('audit') then
    out := out || jsonb_build_object(
      'critical_24h', (select count(*) from public.admin_audit_log where created_at > now() - interval '24 hours' and public._critical_action(action)),
      'critical_recent', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
          select jsonb_build_object('action', action, 'actor', actor_email, 'target', target_email, 'at', created_at) as x
          from public.admin_audit_log where created_at > now() - interval '24 hours' and public._critical_action(action)
          order by created_at desc limit 5) q));
  end if;
  return out;
end $$;


-- ---------------------------------------------------------------- permissões por área nas funções existentes
-- (corpo igual à definição mais recente; só muda a verificação de acesso)

-- admin_stats: área "analytics" (de 04_admin.sql)
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ai_conv bigint;
  ai_msg bigint;
begin
  perform public.assert_perm('analytics');
  if to_regclass('public.ai_conversations') is not null then
    execute 'select count(*) from public.ai_conversations' into ai_conv;
    execute 'select count(*) from public.ai_messages' into ai_msg;
  end if;
  return jsonb_build_object(
    'users_total',      (select count(*) from auth.users),
    'users_confirmed',  (select count(*) from auth.users where email_confirmed_at is not null),
    'users_new_7d',     (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'users_new_30d',    (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'users_active_7d',  (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'users_active_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'users_suspended',  (select count(*) from public.user_suspensions),
    'admins',           (select count(*) from public.admin_users),
    'subjects',         (select count(*) from public.subjects),
    'tasks',            (select count(*) from public.tasks),
    'tasks_completed',  (select count(*) from public.tasks where status = 'completed'),
    'events',           (select count(*) from public.events),
    'assessments',      (select count(*) from public.assessments),
    'grades',           (select count(*) from public.grades),
    'ai_conversations', ai_conv,
    'ai_messages',      ai_msg
  );
end;
$$;

-- admin_signups_by_day: área "analytics" (de 04_admin.sql)
create or replace function public.admin_signups_by_day(p_days int default 30)
returns table (day date, signups bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
  n int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  perform public.assert_perm('analytics');
  return query
    select g.d::date, count(u.id)
    from generate_series((today - (n - 1))::timestamp, today::timestamp, interval '1 day') as g (d)
    left join auth.users u on (u.created_at at time zone 'Africa/Luanda')::date = g.d::date
    group by g.d
    order by g.d;
end;
$$;

-- admin_activation_funnel: área "analytics" (de 05_admin_extra.sql)
create or replace function public.admin_activation_funnel()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  used_ai bigint;
begin
  perform public.assert_perm('analytics');
  if to_regclass('public.ai_conversations') is not null then
    execute 'select count(distinct user_id) from public.ai_conversations' into used_ai;
  end if;
  return jsonb_build_object(
    'registered',   (select count(*) from auth.users),
    'confirmed',    (select count(*) from auth.users where email_confirmed_at is not null),
    'with_subject', (select count(distinct user_id) from public.subjects),
    'with_task',    (select count(distinct user_id) from public.tasks),
    'with_event',   (select count(distinct user_id) from public.events),
    'used_ai',      used_ai
  );
end;
$$;

-- admin_top_institutions: área "analytics" (de 05_admin_extra.sql)
create or replace function public.admin_top_institutions(p_limit int default 8)
returns table (institution text, users bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('analytics');
  return query
    select trim(p.institution), count(*)
    from public.profiles p
    where nullif(trim(p.institution), '') is not null
    group by trim(p.institution)
    order by count(*) desc, trim(p.institution)
    limit least(greatest(coalesce(p_limit, 8), 1), 50);
end;
$$;

-- admin_ai_messages_by_day: área "analytics" (de 05_admin_extra.sql)
create or replace function public.admin_ai_messages_by_day(p_days int default 30)
returns table (day date, messages bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
  n int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  perform public.assert_perm('analytics');
  if to_regclass('public.ai_messages') is null then
    -- Histórico da AI ainda não ativado: devolve zeros.
    return query
      select g.d::date, 0::bigint
      from generate_series((today - (n - 1))::timestamp, today::timestamp, interval '1 day') as g (d);
    return;
  end if;
  return query execute
    'select g.d::date, count(m.id)
       from generate_series(($1 - ($2 - 1))::timestamp, $1::timestamp, interval ''1 day'') as g (d)
       left join public.ai_messages m
         on m.role = ''user'' and (m.created_at at time zone ''Africa/Luanda'')::date = g.d::date
      group by g.d order by g.d'
    using today, n;
end;
$$;

-- admin_retention: área "analytics" (de 15_admin_plus.sql)
create or replace function public.admin_retention()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_cohorts jsonb;
  v_daily jsonb;
  v_inst jsonb;
begin
  perform public.assert_perm('analytics');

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

-- admin_list_users: área "users" (de 04_admin.sql)
create or replace function public.admin_list_users(
  p_search text default null,
  p_filter text default 'all',
  p_limit  int  default 25,
  p_offset int  default 0
)
returns table (
  id uuid, email text, full_name text, institution text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed_at timestamptz,
  role text, suspended boolean, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
  pattern text;
begin
  perform public.assert_perm('users');
  if q is not null then
    -- Escapa os curingas do ILIKE escritos na pesquisa.
    pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return query
    select u.id, u.email::text,
           coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'),
           p.institution,
           u.created_at, u.last_sign_in_at, u.email_confirmed_at,
           a.role, (s.user_id is not null),
           count(*) over ()
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.admin_users a on a.user_id = u.id
    left join public.user_suspensions s on s.user_id = u.id
    where (pattern is null
           or u.email ilike pattern
           or coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name', '') ilike pattern)
      and (case coalesce(p_filter, 'all')
             when 'confirmed'   then u.email_confirmed_at is not null
             when 'unconfirmed' then u.email_confirmed_at is null
             when 'suspended'   then s.user_id is not null
             when 'admins'      then a.user_id is not null
             when 'active7'     then u.last_sign_in_at > now() - interval '7 days'
             else true
           end)
    order by u.created_at desc
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- admin_get_user: área "users" (de 04_admin.sql)
create or replace function public.admin_get_user(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  ai_conv bigint;
begin
  perform public.assert_perm('users');
  if to_regclass('public.ai_conversations') is not null then
    execute 'select count(*) from public.ai_conversations where user_id = $1' into ai_conv using p_user;
  end if;
  select jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'full_name', coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'),
    'institution', p.institution,
    'education_level', p.education_level,
    'country', p.country,
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'role', a.role,
    'suspended', s.user_id is not null,
    'suspension_reason', s.reason,
    'suspended_at', s.created_at,
    'counts', jsonb_build_object(
      'subjects',         (select count(*) from public.subjects where user_id = u.id),
      'tasks',            (select count(*) from public.tasks where user_id = u.id),
      'tasks_completed',  (select count(*) from public.tasks where user_id = u.id and status = 'completed'),
      'events',           (select count(*) from public.events where user_id = u.id),
      'assessments',      (select count(*) from public.assessments where user_id = u.id),
      'ai_conversations', ai_conv
    )
  )
  into result
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.admin_users a on a.user_id = u.id
  left join public.user_suspensions s on s.user_id = u.id
  where u.id = p_user;
  return result;
end;
$$;

-- admin_set_suspension: área "users" (de 04_admin.sql)
create or replace function public.admin_set_suspension(p_user uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_role text;
begin
  perform public.assert_perm('users');
  if p_user = auth.uid() then
    raise exception 'cannot_target_self' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- Só um super admin pode suspender outro admin.
  select role into target_role from public.admin_users where user_id = p_user;
  if target_role is not null and coalesce(public.admin_role(), '') <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_suspend then
    insert into public.user_suspensions (user_id, reason, suspended_by)
    values (p_user, left(nullif(trim(coalesce(p_reason, '')), ''), 500), auth.uid())
    on conflict (user_id) do update
      set reason = excluded.reason, suspended_by = excluded.suspended_by, created_at = now();
    update auth.users set banned_until = 'infinity' where id = p_user;
    perform public._admin_log('user.suspend', p_user, jsonb_build_object('reason', p_reason));
  else
    delete from public.user_suspensions where user_id = p_user;
    update auth.users set banned_until = null where id = p_user;
    perform public._admin_log('user.unsuspend', p_user, '{}'::jsonb);
  end if;
end;
$$;

-- admin_list_notes: área "users" (de 05_admin_extra.sql)
create or replace function public.admin_list_notes(p_user uuid)
returns table (id uuid, author_email text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('users');
  return query
    select n.id, n.author_email, n.body, n.created_at
    from public.admin_notes n
    where n.user_id = p_user
    order by n.created_at desc
    limit 100;
end;
$$;

-- admin_add_note: área "users" (de 05_admin_extra.sql)
create or replace function public.admin_add_note(p_user uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform public.assert_perm('users');
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.admin_notes (user_id, author_id, author_email, body)
  values (p_user, auth.uid(), (select email from auth.users where id = auth.uid()), left(trim(p_body), 2000))
  returning id into new_id;
  return new_id;
end;
$$;

-- admin_delete_note: área "users" (de 05_admin_extra.sql)
create or replace function public.admin_delete_note(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_perm('users');
  delete from public.admin_notes
   where id = p_id
     and (author_id = auth.uid() or coalesce(public.admin_role(), '') = 'super_admin');
end;
$$;

-- admin_prepare_email: área "users" (de 04_admin.sql)
create or replace function public.admin_prepare_email(p_user uuid, p_action text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  target_email text;
begin
  perform public.assert_perm('users');
  if p_action not in ('user.resend_confirmation', 'user.password_reset') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  select email into target_email from auth.users where id = p_user;
  if target_email is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public._admin_log(p_action, p_user, '{}'::jsonb);
  return target_email;
end;
$$;

-- admin_user_modules: área "users" (de 14_admin_modulos.sql)
create or replace function public.admin_user_modules(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u text := quote_literal(p_user::text);
begin
  perform public.assert_perm('users');
  return jsonb_build_object(
    'kamba_notes',    public._admin_count('select count(*) from public.kamba_notes where user_id = ' || u || '::uuid'),
    'kamba_shared',   public._admin_count('select count(*) from public.kamba_notes where share_code is not null and user_id = ' || u || '::uuid'),
    'review_cards',   public._admin_count('select count(*) from public.review_cards where user_id = ' || u || '::uuid'),
    'review_7d',      public._admin_count($q$select count(*) from public.review_log where reviewed_at > now() - interval '7 days' and user_id = $q$ || u || '::uuid'),
    'mochila_files',  public._admin_count('select count(*) from public.materials where uploaded and user_id = ' || u || '::uuid'),
    'mochila_bytes',  public._admin_count('select coalesce(sum(size_bytes), 0) from public.materials where uploaded and user_id = ' || u || '::uuid'),
    'push_devices',   public._admin_count('select count(*) from public.push_subscriptions where user_id = ' || u || '::uuid')
  );
end $$;

-- admin_export_users: área "users" (de 05_admin_extra.sql)
create or replace function public.admin_export_users()
returns table (
  email text, full_name text, institution text, country text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed boolean,
  role text, suspended boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('users');
  perform public._admin_log('users.export', null, '{}'::jsonb);
  return query
    select u.email::text,
           coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'),
           p.institution, p.country,
           u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null),
           a.role, (s.user_id is not null)
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.admin_users a on a.user_id = u.id
    left join public.user_suspensions s on s.user_id = u.id
    order by u.created_at desc
    limit 20000;
end;
$$;

-- admin_module_stats: área "modules" (de 14_admin_modulos.sql)
create or replace function public.admin_module_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('modules');
  return jsonb_build_object(
    'kamba_total',      public._admin_count('select count(*) from public.kamba_notes'),
    'kamba_7d',         public._admin_count($q$select count(*) from public.kamba_notes where created_at > now() - interval '7 days'$q$),
    'kamba_today',      public._admin_count($q$select count(*) from public.kamba_notes where created_at > date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda'$q$),
    'kamba_users_7d',   public._admin_count($q$select count(distinct user_id) from public.kamba_notes where created_at > now() - interval '7 days'$q$),
    'kamba_shared',     public._admin_count('select count(*) from public.kamba_notes where share_code is not null'),
    'kamba_views',      public._admin_count('select coalesce(sum(views), 0) from public.kamba_notes'),
    'kamba_messages',   public._admin_count('select count(*) from public.kamba_messages'),
    'review_decks',     public._admin_count('select count(*) from public.review_decks'),
    'review_cards',     public._admin_count('select count(*) from public.review_cards'),
    'review_7d',        public._admin_count($q$select count(*) from public.review_log where reviewed_at > now() - interval '7 days'$q$),
    'review_users_7d',  public._admin_count($q$select count(distinct user_id) from public.review_log where reviewed_at > now() - interval '7 days'$q$),
    'mochila_files',    public._admin_count('select count(*) from public.materials where uploaded'),
    'mochila_bytes',    public._admin_count('select coalesce(sum(size_bytes), 0) from public.materials where uploaded'),
    'mochila_users',    public._admin_count('select count(distinct user_id) from public.materials where uploaded'),
    'push_devices',     public._admin_count('select count(*) from public.push_subscriptions'),
    'push_users',       public._admin_count('select count(distinct user_id) from public.push_subscriptions'),
    'notif_sent_7d',    public._admin_count($q$select count(*) from public.notifications where push_status = 'sent' and created_at > now() - interval '7 days'$q$),
    'notif_7d',         public._admin_count($q$select count(*) from public.notifications where created_at > now() - interval '7 days'$q$),
    'notif_failed_7d',  public._admin_count($q$select count(*) from public.notifications where push_status = 'failed' and created_at > now() - interval '7 days'$q$)
  );
end $$;

-- admin_kamba_by_day: área "modules" (de 14_admin_modulos.sql)
create or replace function public.admin_kamba_by_day(p_days integer default 30)
returns table (day date, count bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('modules');
  if to_regclass('public.kamba_notes') is null then return; end if;
  return query
    select d::date, coalesce(k.n, 0)
    from generate_series((now() at time zone 'Africa/Luanda')::date - (least(greatest(p_days, 1), 90) - 1), (now() at time zone 'Africa/Luanda')::date, interval '1 day') d
    left join (
      select (created_at at time zone 'Africa/Luanda')::date as dia, count(*) as n
      from public.kamba_notes group by 1
    ) k on k.dia = d::date
    order by 1;
end $$;

-- admin_list_shared: área "modules" (de 14_admin_modulos.sql)
create or replace function public.admin_list_shared(p_search text default null, p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, title text, subject text, views integer, shared_at timestamptz, share_code text, user_id uuid, user_email text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.assert_perm('modules');
  if to_regclass('public.kamba_notes') is null then return; end if;
  return query
    select n.id, n.title, s.name, n.views, n.shared_at, n.share_code, n.user_id, u.email::text
    from public.kamba_notes n
    left join public.subjects s on s.id = n.subject_id
    left join auth.users u on u.id = n.user_id
    where n.share_code is not null
      and (v_q is null
           or n.title ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or u.email ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    order by n.views desc, n.shared_at desc
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- admin_unshare_kamba: área "modules" (de 14_admin_modulos.sql)
create or replace function public.admin_unshare_kamba(p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_title text;
begin
  perform public.assert_perm('modules');
  update public.kamba_notes set share_code = null, shared_at = null
   where id = p_id and share_code is not null
  returning user_id, title into v_user, v_title;
  if v_user is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._admin_log('kamba.unshare', v_user, jsonb_build_object('note', p_id, 'title', v_title, 'reason', left(coalesce(p_reason, ''), 300)));
end $$;

-- admin_ai_health: área "ai" (de 15_admin_plus.sql)
create or replace function public.admin_ai_health(p_hours integer default 24)
returns table (provider text, model text, total bigint, ok bigint, failed bigint, avg_ms integer, p95_ms integer,
               last_ok_at timestamptz, last_error_at timestamptz, last_error text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('ai');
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

-- admin_ai_by_day: área "ai" (de 15_admin_plus.sql)
create or replace function public.admin_ai_by_day(p_days integer default 14)
returns table (day date, ok bigint, failed bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('ai');
  return query
    select d::date,
           count(r.id) filter (where r.ok),
           count(r.id) filter (where r.ok = false)
    from generate_series((now() at time zone 'Africa/Luanda')::date - (least(greatest(p_days, 1), 30) - 1), (now() at time zone 'Africa/Luanda')::date, interval '1 day') d
    left join public.ai_requests r on (r.created_at at time zone 'Africa/Luanda')::date = d::date
    group by d
    order by d;
end $$;

-- admin_list_tickets: área "support" (de 05_admin_extra.sql)
create or replace function public.admin_list_tickets(p_status text default null, p_limit int default 30, p_offset int default 0)
returns table (
  id uuid, user_id uuid, user_email text, user_name text, category text, subject text, message text,
  status text, admin_reply text, replied_at timestamptz, created_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('support');
  return query
    select t.id, t.user_id, u.email::text, coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name'),
           t.category, t.subject, t.message, t.status, t.admin_reply, t.replied_at, t.created_at,
           count(*) over ()
    from public.support_tickets t
    join auth.users u on u.id = t.user_id
    left join public.profiles p on p.id = t.user_id
    where p_status is null or p_status = 'all' or t.status = p_status
    order by (t.status = 'resolved'), t.created_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- admin_ticket_counts: área "support" (de 05_admin_extra.sql)
create or replace function public.admin_ticket_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('support');
  return jsonb_build_object(
    'open',        (select count(*) from public.support_tickets where status = 'open'),
    'in_progress', (select count(*) from public.support_tickets where status = 'in_progress'),
    'resolved',    (select count(*) from public.support_tickets where status = 'resolved')
  );
end;
$$;

-- admin_update_ticket: área "support" (de 05_admin_extra.sql)
create or replace function public.admin_update_ticket(p_id uuid, p_status text, p_reply text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ticket_owner uuid;
  reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  perform public.assert_perm('support');
  if p_status not in ('open', 'in_progress', 'resolved') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.support_tickets
     set status = p_status,
         admin_reply = coalesce(left(reply, 4000), admin_reply),
         replied_at = case when reply is not null then now() else replied_at end,
         updated_at = now()
   where id = p_id
   returning user_id into ticket_owner;
  if ticket_owner is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public._admin_log('ticket.update', ticket_owner, jsonb_build_object('id', p_id, 'status', p_status, 'replied', reply is not null));
end;
$$;

-- admin_save_announcement: área "announcements" (de 04_admin.sql)
create or replace function public.admin_save_announcement(
  p_id uuid, p_title text, p_body text, p_level text, p_active boolean,
  p_starts timestamptz default null, p_ends timestamptz default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform public.assert_perm('announcements');
  if p_ends is not null and p_starts is not null and p_ends <= p_starts then
    raise exception 'invalid_dates' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.announcements (title, body, level, active, starts_at, ends_at, created_by)
    values (trim(p_title), coalesce(trim(p_body), ''), coalesce(p_level, 'info'), coalesce(p_active, true), p_starts, p_ends, auth.uid())
    returning id into new_id;
    perform public._admin_log('announcement.create', null, jsonb_build_object('id', new_id, 'title', p_title));
  else
    update public.announcements
      set title = trim(p_title), body = coalesce(trim(p_body), ''), level = coalesce(p_level, 'info'),
          active = coalesce(p_active, true), starts_at = p_starts, ends_at = p_ends, updated_at = now()
      where id = p_id
      returning id into new_id;
    if new_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    perform public._admin_log('announcement.update', null, jsonb_build_object('id', new_id, 'title', p_title));
  end if;
  return new_id;
end;
$$;

-- admin_delete_announcement: área "announcements" (de 04_admin.sql)
create or replace function public.admin_delete_announcement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  old_title text;
begin
  perform public.assert_perm('announcements');
  delete from public.announcements where id = p_id returning title into old_title;
  perform public._admin_log('announcement.delete', null, jsonb_build_object('id', p_id, 'title', old_title));
end;
$$;

-- admin_audit_list: área "audit" (de 04_admin.sql)
create or replace function public.admin_audit_list(p_limit int default 50, p_offset int default 0)
returns table (
  id bigint, actor_email text, action text, target_email text,
  details jsonb, created_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_perm('audit');
  return query
    select l.id, l.actor_email, l.action, l.target_email, l.details, l.created_at, count(*) over ()
    from public.admin_audit_log l
    order by l.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- admin_list_admins: área "security" (de 15_admin_plus.sql)
create or replace function public.admin_list_admins()
returns table (user_id uuid, email text, role text, last_sign_in_at timestamptz, has_2fa boolean, added_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_perm('security');
  return query
    select a.user_id, u.email::text, a.role, u.last_sign_in_at,
           public._admin_count(format('select count(*) from auth.mfa_factors where user_id = %L and status = ''verified''', a.user_id)) > 0,
           a.created_at
    from public.admin_users a
    join auth.users u on u.id = a.user_id
    order by a.created_at;
end $$;

-- admin_delete_user: + reautenticação (de 04_admin.sql)
create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  perform public.assert_recent_mfa();
  if p_user = auth.uid() then
    raise exception 'cannot_target_self' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- Regista antes de apagar (guarda o email do alvo).
  perform public._admin_log('user.delete', p_user, '{}'::jsonb);
  delete from public.grades      where user_id = p_user;
  delete from public.assessments where user_id = p_user;
  delete from public.tasks       where user_id = p_user;
  delete from public.events      where user_id = p_user;
  delete from public.subjects    where user_id = p_user;
  delete from public.profiles    where id = p_user;
  delete from auth.users         where id = p_user; -- conversas da AI e restantes ligações apagam em cascata
end;
$$;

-- admin_set_setting: módulos lab/research, manutenção com tipo/previsão e avisos por módulo (de 15_admin_plus.sql)
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  if p_key = 'maintenance' then
    if jsonb_typeof(p_value -> 'enabled') <> 'boolean' then raise exception 'invalid_value' using errcode = '22023'; end if;
    if coalesce(p_value ->> 'kind', 'maintenance') not in ('maintenance', 'update')
       or (p_value ? 'until' and jsonb_typeof(p_value -> 'until') not in ('string', 'null'))
       or (jsonb_typeof(p_value -> 'until') = 'string' and (p_value ->> 'until') !~ '^\d{4}-\d{2}-\d{2}T') then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
    p_value := jsonb_build_object('enabled', p_value -> 'enabled', 'message', left(coalesce(p_value ->> 'message', ''), 500),
                                  'kind', coalesce(p_value ->> 'kind', 'maintenance'), 'until', p_value -> 'until');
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
       or exists (select 1 from jsonb_each(p_value) e where e.key not in ('kamba', 'review', 'mochila', 'ai', 'lab', 'research') or jsonb_typeof(e.value) <> 'boolean') then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  elsif p_key = 'module_notices' then
    -- { "kamba": { "kind": "maintenance"|"update", "message": "...", "until": "AAAA-MM-DDTHH:MM..."|null }, ... }
    if jsonb_typeof(p_value) <> 'object'
       or exists (
         select 1 from jsonb_each(p_value) e
         where e.key not in ('kamba', 'review', 'mochila', 'ai', 'lab', 'research')
            or jsonb_typeof(e.value) <> 'object'
            or coalesce(e.value ->> 'kind', '') not in ('maintenance', 'update')
            or char_length(coalesce(e.value ->> 'message', '')) > 300
            or (e.value ? 'until' and jsonb_typeof(e.value -> 'until') not in ('string', 'null'))
            or (jsonb_typeof(e.value -> 'until') = 'string' and (e.value ->> 'until') !~ '^\d{4}-\d{2}-\d{2}T')
       ) then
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


-- ---------------------------------------------------------------- execução das funções
-- Internas: não chamáveis pela API.
revoke all on function public._protect_last_super() from public, anon, authenticated;
revoke all on function public._assert_admin_mfa(text) from public, anon, authenticated;
revoke all on function public.assert_admin(boolean) from public, anon, authenticated;
revoke all on function public.assert_perm(text) from public, anon, authenticated;
revoke all on function public.assert_recent_mfa() from public, anon, authenticated;
revoke all on function public._recent_mfa(integer) from public, anon, authenticated;
revoke all on function public._audit_guard() from public, anon, authenticated;
revoke all on function public._critical_action(text) from public, anon, authenticated;
revoke all on function public.admin_has_perm(text) from public, anon, authenticated;

-- Do painel (cada uma verifica o papel/área por dentro).
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_areas()', 'public.admin_me()', 'public.admin_note_session()', 'public.admin_alerts()',
    'public.admin_audit_search(text, text, text, timestamptz, timestamptz, integer, integer)',
    'public.admin_set_role(uuid, text)', 'public.admin_set_permissions(uuid, text[])', 'public.admin_list_staff()',
    'public.admin_list_sessions(uuid)', 'public.admin_revoke_sessions(uuid)',
    'public.admin_list_users2(text, text, text, text, integer, integer)', 'public.admin_institutions()',
    'public.admin_update_profile(uuid, text, text)', 'public.admin_user_history(uuid, integer)',
    'public.admin_overview(integer)', 'public.admin_module_overview()', 'public.admin_activity_frequency()',
    'public.admin_ai_errors(integer, integer)', 'public.admin_ai_by_route(integer)',
    'public.admin_list_tickets2(text, text, text, text, integer, integer)', 'public.admin_ticket_events(uuid)',
    'public.admin_ticket_action(uuid, text, text, text, uuid, boolean)', 'public.admin_support_agents()',
    'public.admin_save_announcement2(uuid, text, text, text, boolean, timestamptz, timestamptz, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
