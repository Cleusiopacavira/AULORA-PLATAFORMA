-- =====================================================================
-- AULORA — Painel de administração: funcionalidades extra
-- Executar DEPOIS de 04_admin.sql. SQL Editor → New query → colar → Run.
-- Pode ser executado de novo sem erro.
--
--  • Suporte: os estudantes enviam pedidos; o admin responde e muda o estado.
--  • Notas internas da equipa sobre cada utilizador (só admins as veem).
--  • Definições da plataforma: manutenção, registos abertos, limite da AI.
--  • Estatísticas: funil de ativação, instituições, uso da AI por dia, exportação.
-- =====================================================================

-- ---------- Suporte ----------

create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category    text not null default 'outro' check (category in ('ajuda', 'erro', 'sugestao', 'conta', 'outro')),
  subject     text not null check (char_length(subject) between 3 and 120),
  message     text not null check (char_length(message) between 10 and 4000),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  admin_reply text check (char_length(admin_reply) <= 4000),
  replied_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
alter table public.support_tickets enable row level security;

-- O estudante vê e cria só os seus pedidos (sempre "aberto" e sem resposta); não edita nem apaga.
drop policy if exists "support: ver os meus" on public.support_tickets;
create policy "support: ver os meus" on public.support_tickets
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "support: criar os meus" on public.support_tickets;
create policy "support: criar os meus" on public.support_tickets
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and admin_reply is null and replied_at is null);
revoke all on public.support_tickets from anon;
revoke update, delete on public.support_tickets from authenticated;

-- ---------- Notas internas ----------

create table if not exists public.admin_notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  author_id     uuid references auth.users (id) on delete set null,
  author_email  text,
  body          text not null check (char_length(body) between 1 and 2000),
  created_at    timestamptz not null default now()
);
create index if not exists admin_notes_user_idx on public.admin_notes (user_id, created_at desc);
alter table public.admin_notes enable row level security;
revoke all on public.admin_notes from anon, authenticated;

-- ---------- Definições da plataforma ----------

create table if not exists public.app_settings (
  key         text primary key check (key in ('maintenance', 'registrations_open', 'ai_messages_per_hour')),
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null
);
alter table public.app_settings enable row level security;
-- Leitura pública (a página de registo e o modo de manutenção precisam de as ler); escrita só por função.
drop policy if exists "app_settings: leitura" on public.app_settings;
create policy "app_settings: leitura" on public.app_settings for select to anon, authenticated using (true);
revoke insert, update, delete on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;

insert into public.app_settings (key, value) values
  ('maintenance', '{"enabled": false, "message": ""}'),
  ('registrations_open', 'true'),
  ('ai_messages_per_hour', '30')
on conflict (key) do nothing;

-- ---------- Funções: estatísticas ----------

create or replace function public.admin_activation_funnel()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  used_ai bigint;
begin
  perform public.assert_admin();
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

create or replace function public.admin_top_institutions(p_limit int default 8)
returns table (institution text, users bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_admin();
  return query
    select trim(p.institution), count(*)
    from public.profiles p
    where nullif(trim(p.institution), '') is not null
    group by trim(p.institution)
    order by count(*) desc, trim(p.institution)
    limit least(greatest(coalesce(p_limit, 8), 1), 50);
end;
$$;

create or replace function public.admin_ai_messages_by_day(p_days int default 30)
returns table (day date, messages bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Africa/Luanda')::date;
  n int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  perform public.assert_admin();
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

-- Exportação (CSV) de todos os utilizadores; fica registada na auditoria.
create or replace function public.admin_export_users()
returns table (
  email text, full_name text, institution text, country text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed boolean,
  role text, suspended boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_admin();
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

-- ---------- Funções: suporte ----------

create or replace function public.admin_list_tickets(p_status text default null, p_limit int default 30, p_offset int default 0)
returns table (
  id uuid, user_id uuid, user_email text, user_name text, category text, subject text, message text,
  status text, admin_reply text, replied_at timestamptz, created_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_admin();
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

create or replace function public.admin_ticket_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'open',        (select count(*) from public.support_tickets where status = 'open'),
    'in_progress', (select count(*) from public.support_tickets where status = 'in_progress'),
    'resolved',    (select count(*) from public.support_tickets where status = 'resolved')
  );
end;
$$;

create or replace function public.admin_update_ticket(p_id uuid, p_status text, p_reply text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ticket_owner uuid;
  reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  perform public.assert_admin();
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

-- ---------- Funções: notas internas ----------

create or replace function public.admin_list_notes(p_user uuid)
returns table (id uuid, author_email text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.assert_admin();
  return query
    select n.id, n.author_email, n.body, n.created_at
    from public.admin_notes n
    where n.user_id = p_user
    order by n.created_at desc
    limit 100;
end;
$$;

create or replace function public.admin_add_note(p_user uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform public.assert_admin();
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.admin_notes (user_id, author_id, author_email, body)
  values (p_user, auth.uid(), (select email from auth.users where id = auth.uid()), left(trim(p_body), 2000))
  returning id into new_id;
  return new_id;
end;
$$;

-- Apaga uma nota: o autor ou um super admin.
create or replace function public.admin_delete_note(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  delete from public.admin_notes
   where id = p_id
     and (author_id = auth.uid() or coalesce(public.admin_role(), '') = 'super_admin');
end;
$$;

-- ---------- Funções: definições (só super admin) ----------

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
  else
    raise exception 'invalid_key' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public._admin_log('settings.update', null, jsonb_build_object('key', p_key, 'value', p_value));
end;
$$;

-- ---------- Permissões ----------

revoke execute on function public.admin_activation_funnel()          from public, anon;
revoke execute on function public.admin_top_institutions(int)        from public, anon;
revoke execute on function public.admin_ai_messages_by_day(int)      from public, anon;
revoke execute on function public.admin_export_users()               from public, anon;
revoke execute on function public.admin_list_tickets(text, int, int) from public, anon;
revoke execute on function public.admin_ticket_counts()              from public, anon;
revoke execute on function public.admin_update_ticket(uuid, text, text) from public, anon;
revoke execute on function public.admin_list_notes(uuid)             from public, anon;
revoke execute on function public.admin_add_note(uuid, text)         from public, anon;
revoke execute on function public.admin_delete_note(uuid)            from public, anon;
revoke execute on function public.admin_set_setting(text, jsonb)     from public, anon;

grant execute on function public.admin_activation_funnel(), public.admin_top_institutions(int),
  public.admin_ai_messages_by_day(int), public.admin_export_users(),
  public.admin_list_tickets(text, int, int), public.admin_ticket_counts(),
  public.admin_update_ticket(uuid, text, text), public.admin_list_notes(uuid),
  public.admin_add_note(uuid, text), public.admin_delete_note(uuid),
  public.admin_set_setting(text, jsonb)
  to authenticated;
grant select, insert on public.support_tickets to authenticated;
