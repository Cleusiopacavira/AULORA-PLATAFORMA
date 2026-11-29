-- =====================================================================
-- AULORA — Painel de administração
-- Executar UMA vez no Supabase: Dashboard → SQL Editor → New query → colar → Run.
-- Pode ser executado de novo sem erro (cria/atualiza; não apaga dados existentes).
--
-- Segurança:
--  • O papel de admin fica numa tabela própria (admin_users) SEM políticas de acesso:
--    nenhum utilizador a consegue ler ou alterar diretamente. (Não fica em "profiles",
--    porque cada utilizador pode editar a sua própria linha de profiles.)
--  • Todas as operações de admin são funções SECURITY DEFINER que começam por confirmar
--    que quem chama é admin (ou super_admin nas ações críticas) e registam a ação na auditoria.
--  • Não é preciso a chave service_role na aplicação.
--
-- No FIM do ficheiro, troca o email para te tornares o primeiro super admin.
-- =====================================================================

-- ---------- Tabelas ----------

create table if not exists public.admin_users (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('admin', 'super_admin')),
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) on delete set null
);

create table if not exists public.user_suspensions (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  reason        text check (char_length(reason) <= 500),
  suspended_by  uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.admin_audit_log (
  id              bigint generated always as identity primary key,
  actor_id        uuid references auth.users (id) on delete set null,
  actor_email     text,
  action          text not null,
  target_user_id  uuid,
  target_email    text,
  details         jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 1000),
  level       text not null default 'info' check (level in ('info', 'warning', 'success')),
  active      boolean not null default true,
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.admin_users      enable row level security;
alter table public.user_suspensions enable row level security;
alter table public.admin_audit_log  enable row level security;
alter table public.announcements    enable row level security;

-- Sem políticas = sem acesso direto (só pelas funções abaixo).
revoke all on public.admin_users, public.user_suspensions, public.admin_audit_log from anon, authenticated;
revoke all on public.announcements from anon;

-- ---------- Funções auxiliares ----------

create or replace function public.admin_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.admin_users where user_id = auth.uid()
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
$$;

-- Lança 'forbidden' se quem chama não for admin (ou super_admin, se p_super).
create or replace function public.assert_admin(p_super boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  r text;
begin
  select role into r from public.admin_users where user_id = auth.uid();
  if r is null or (p_super and r <> 'super_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

create or replace function public._admin_log(p_action text, p_target uuid, p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admin_audit_log (actor_id, actor_email, action, target_user_id, target_email, details)
  values (
    auth.uid(),
    (select email from auth.users where id = auth.uid()),
    p_action,
    p_target,
    (select email from auth.users where id = p_target),
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

-- Estado de suspensão do próprio utilizador (null = não suspenso).
create or replace function public.my_suspension()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(reason, '') from public.user_suspensions where user_id = auth.uid()
$$;

-- ---------- Estatísticas ----------

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ai_conv bigint;
  ai_msg bigint;
begin
  perform public.assert_admin();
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

create or replace function public.admin_signups_by_day(p_days int default 30)
returns table (day date, signups bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
  n int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  perform public.assert_admin();
  return query
    select g.d::date, count(u.id)
    from generate_series((today - (n - 1))::timestamp, today::timestamp, interval '1 day') as g (d)
    left join auth.users u on (u.created_at at time zone 'Africa/Luanda')::date = g.d::date
    group by g.d
    order by g.d;
end;
$$;

-- ---------- Utilizadores ----------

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
  perform public.assert_admin();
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

create or replace function public.admin_get_user(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  ai_conv bigint;
begin
  perform public.assert_admin();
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

-- Suspender / reativar. Bloqueia também o login no Supabase Auth (banned_until).
create or replace function public.admin_set_suspension(p_user uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_role text;
begin
  perform public.assert_admin();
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

-- Atribuir / retirar papel de admin (só super admin).
create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
  if p_user = auth.uid() then
    raise exception 'cannot_target_self' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_role is null or p_role = 'none' then
    delete from public.admin_users where user_id = p_user;
  elsif p_role in ('admin', 'super_admin') then
    insert into public.admin_users (user_id, role, created_by)
    values (p_user, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role;
  else
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  perform public._admin_log('user.role', p_user, jsonb_build_object('role', coalesce(p_role, 'none')));
end;
$$;

-- Apagar conta e todos os dados do estudante (só super admin; irreversível).
create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin(true);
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

-- Prepara um email enviado pelo admin (reenviar confirmação / repor palavra-passe):
-- confirma a permissão, regista na auditoria e devolve o email do utilizador.
create or replace function public.admin_prepare_email(p_user uuid, p_action text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  target_email text;
begin
  perform public.assert_admin();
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

-- ---------- Auditoria ----------

create or replace function public.admin_audit_list(p_limit int default 50, p_offset int default 0)
returns table (
  id bigint, actor_email text, action text, target_email text,
  details jsonb, created_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_admin();
  return query
    select l.id, l.actor_email, l.action, l.target_email, l.details, l.created_at, count(*) over ()
    from public.admin_audit_log l
    order by l.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------- Anúncios ----------

drop policy if exists "announcements: ver ativos ou admin" on public.announcements;
create policy "announcements: ver ativos ou admin" on public.announcements
  for select to authenticated using (
    (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
    or public.is_admin()
  );

create or replace function public.admin_save_announcement(
  p_id uuid, p_title text, p_body text, p_level text, p_active boolean,
  p_starts timestamptz default null, p_ends timestamptz default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform public.assert_admin();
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

create or replace function public.admin_delete_announcement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  old_title text;
begin
  perform public.assert_admin();
  delete from public.announcements where id = p_id returning title into old_title;
  perform public._admin_log('announcement.delete', null, jsonb_build_object('id', p_id, 'title', old_title));
end;
$$;

-- ---------- Permissões das funções ----------
-- Visitantes sem sessão não chamam nenhuma; as internas não são chamáveis pela API.
revoke execute on function public.assert_admin(boolean)             from public, anon, authenticated;
revoke execute on function public._admin_log(text, uuid, jsonb)     from public, anon, authenticated;
revoke execute on function public.admin_role()                      from public, anon;
revoke execute on function public.is_admin()                        from public, anon;
revoke execute on function public.my_suspension()                   from public, anon;
revoke execute on function public.admin_stats()                     from public, anon;
revoke execute on function public.admin_signups_by_day(int)         from public, anon;
revoke execute on function public.admin_list_users(text, text, int, int) from public, anon;
revoke execute on function public.admin_get_user(uuid)              from public, anon;
revoke execute on function public.admin_set_suspension(uuid, boolean, text) from public, anon;
revoke execute on function public.admin_set_role(uuid, text)        from public, anon;
revoke execute on function public.admin_delete_user(uuid)           from public, anon;
revoke execute on function public.admin_audit_list(int, int)        from public, anon;
revoke execute on function public.admin_prepare_email(uuid, text)   from public, anon;
revoke execute on function public.admin_save_announcement(uuid, text, text, text, boolean, timestamptz, timestamptz) from public, anon;
revoke execute on function public.admin_delete_announcement(uuid)   from public, anon;

grant execute on function public.admin_role(), public.is_admin(), public.my_suspension(),
  public.admin_stats(), public.admin_signups_by_day(int), public.admin_list_users(text, text, int, int),
  public.admin_get_user(uuid), public.admin_set_suspension(uuid, boolean, text),
  public.admin_set_role(uuid, text), public.admin_delete_user(uuid), public.admin_audit_list(int, int),
  public.admin_prepare_email(uuid, text),
  public.admin_save_announcement(uuid, text, text, text, boolean, timestamptz, timestamptz),
  public.admin_delete_announcement(uuid)
  to authenticated;
grant select on public.announcements to authenticated;

-- ---------- Primeiro super admin ----------
-- Troca o email abaixo pelo da TUA conta AULORA (já registada e confirmada) e executa.
insert into public.admin_users (user_id, role)
select id, 'super_admin' from auth.users where email = 'o-teu-email@exemplo.com'
on conflict (user_id) do update set role = 'super_admin';
