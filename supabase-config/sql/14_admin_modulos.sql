-- ============================================================================
-- AULORA — Painel de admin: módulos novos
--
-- Corre DEPOIS do 05_admin_extra.sql e dos módulos (07, 09, 10, 12, 13).
-- Funciona mesmo que algum módulo ainda não exista (essas contagens ficam a 0).
--   * admin_module_stats()        — números do Kamba, Revisão, Mochila e Notificações
--   * admin_kamba_by_day(dias)    — fotos explicadas por dia
--   * admin_user_modules(user)    — uso de cada módulo por um estudante
--   * admin_list_shared(...)      — explicações do Kamba partilhadas publicamente
--   * admin_unshare_kamba(...)    — desligar um link público (moderação)
--   * admin_broadcast_push(...)   — notificação para todos (sino + push)  [super admin]
--   * definição "modules"         — ligar/desligar Kamba, Revisão, Mochila e AI [super admin]
-- Tudo fica na auditoria.
-- ============================================================================

-- Contagem segura: 0 se a tabela ainda não existir.
create or replace function public._admin_count(p_sql text)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v bigint;
begin
  execute p_sql into v;
  return coalesce(v, 0);
exception when undefined_table or undefined_column then
  return 0;
end $$;
revoke all on function public._admin_count(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- estatísticas
create or replace function public.admin_module_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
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

create or replace function public.admin_kamba_by_day(p_days integer default 30)
returns table (day date, count bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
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

create or replace function public.admin_user_modules(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u text := quote_literal(p_user::text);
begin
  perform public.assert_admin();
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

-- ---------------------------------------------------------------- moderação do Kamba
create or replace function public.admin_list_shared(p_search text default null, p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, title text, subject text, views integer, shared_at timestamptz, share_code text, user_id uuid, user_email text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.assert_admin();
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

create or replace function public.admin_unshare_kamba(p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_title text;
begin
  perform public.assert_admin();
  update public.kamba_notes set share_code = null, shared_at = null
   where id = p_id and share_code is not null
  returning user_id, title into v_user, v_title;
  if v_user is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._admin_log('kamba.unshare', v_user, jsonb_build_object('note', p_id, 'title', v_title, 'reason', left(coalesce(p_reason, ''), 300)));
end $$;

-- ---------------------------------------------------------------- notificação para todos
-- O tipo "announcement" passa a ser aceite nas notificações.
do $$
begin
  if to_regclass('public.notifications') is not null then
    alter table public.notifications drop constraint if exists notifications_kind_check;
    alter table public.notifications add constraint notifications_kind_check
      check (kind in ('event', 'assessment', 'task', 'test', 'review', 'announcement'));
  end if;
end $$;

-- Cria a notificação para todos os utilizadores confirmados (fica no sino de cada um);
-- quem tem dispositivos recebe-a também por push no minuto seguinte. Máx. 1 envio a cada 10 min.
create or replace function public.admin_broadcast_push(p_title text, p_body text, p_url text default '/dashboard')
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_title text := left(btrim(coalesce(p_title, '')), 120);
  v_body text := left(btrim(coalesce(p_body, '')), 300);
  v_url text := case when coalesce(p_url, '') ~ '^/dashboard(/[a-z0-9/_-]*)?$' then p_url else '/dashboard' end;
  v_batch text := gen_random_uuid()::text;
  v_n integer;
begin
  perform public.assert_admin(true);
  if to_regclass('public.notifications') is null then raise exception 'notifications_missing' using errcode = 'P0002'; end if;
  if char_length(v_title) < 3 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if exists (select 1 from public.notifications where kind = 'announcement' and created_at > now() - interval '10 minutes') then
    raise exception 'too_soon' using errcode = 'P0001';
  end if;

  insert into public.notifications (user_id, kind, dedupe_key, title, body, url, fire_at, push_status)
  select u.id, 'announcement', 'announcement:' || v_batch, v_title, v_body, v_url, now(),
         case when exists (select 1 from public.push_subscriptions s where s.user_id = u.id) then 'pending' else 'skipped' end
  from auth.users u
  where u.email_confirmed_at is not null
    and not exists (select 1 from public.user_suspensions x where x.user_id = u.id);
  get diagnostics v_n = row_count;

  perform public._admin_log('push.broadcast', null, jsonb_build_object('title', v_title, 'body', v_body, 'url', v_url, 'recipients', v_n));
  return v_n;
end $$;

-- ---------------------------------------------------------------- definições: módulos
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('maintenance', 'registrations_open', 'ai_messages_per_hour', 'modules'));

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  if p_key = 'maintenance' then
    if jsonb_typeof(p_value -> 'enabled') <> 'boolean' then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
    p_value := jsonb_build_object('enabled', p_value -> 'enabled', 'message', left(coalesce(p_value ->> 'message', ''), 500));
  elsif p_key = 'registrations_open' then
    if jsonb_typeof(p_value) <> 'boolean' then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
  elsif p_key = 'ai_messages_per_hour' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 500 then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
    p_value := to_jsonb(round((p_value #>> '{}')::numeric)::int);
  elsif p_key = 'modules' then
    -- Só estas chaves, todas booleanas.
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_each(p_value) e where e.key not in ('kamba', 'review', 'mochila', 'ai') or jsonb_typeof(e.value) <> 'boolean') then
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
revoke all on function public.admin_module_stats() from public, anon;
revoke all on function public.admin_kamba_by_day(integer) from public, anon;
revoke all on function public.admin_user_modules(uuid) from public, anon;
revoke all on function public.admin_list_shared(text, integer, integer) from public, anon;
revoke all on function public.admin_unshare_kamba(uuid, text) from public, anon;
revoke all on function public.admin_broadcast_push(text, text, text) from public, anon;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_module_stats(), public.admin_kamba_by_day(integer), public.admin_user_modules(uuid),
  public.admin_list_shared(text, integer, integer), public.admin_unshare_kamba(uuid, text),
  public.admin_broadcast_push(text, text, text), public.admin_set_setting(text, jsonb) to authenticated;
