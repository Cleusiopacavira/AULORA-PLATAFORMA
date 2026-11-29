-- =====================================================================
-- AULORA — Reforço de segurança da base de dados (PROPOSTA)
-- ⚠️ Altera políticas de acesso: só executar depois de aprovado.
-- SQL Editor → New query → colar → Run. Pode ser executado de novo sem erro.
-- Testado localmente (PostgreSQL 17 / PGlite) com as políticas atuais do projeto.
-- =====================================================================

-- ---------- Ponto 2: referências entre tabelas têm de ser do próprio utilizador ----------
-- Hoje o RLS confirma o user_id de cada linha, mas não as referências: um utilizador
-- consegue criar uma nota (grades) a apontar para a avaliação de OUTRO utilizador,
-- ou uma tarefa/evento/avaliação a apontar para a disciplina de outro.

drop policy if exists "Users manage own grades" on public.grades;
create policy "Users manage own grades" on public.grades
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.assessments a where a.id = assessment_id and a.user_id = auth.uid())
  );

drop policy if exists "Users manage own assessments" on public.assessments;
create policy "Users manage own assessments" on public.assessments
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = auth.uid()))
  );

drop policy if exists "Users manage own tasks" on public.tasks;
create policy "Users manage own tasks" on public.tasks
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = auth.uid()))
  );

drop policy if exists "Users manage own events" on public.events;
create policy "Users manage own events" on public.events
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = auth.uid()))
  );

-- ---------- Ponto 7: limites de uso garantidos pela base de dados (atómicos) ----------

-- Limite de mensagens à AULORA AI: contador por utilizador e por hora, partilhado por todas as
-- instâncias do servidor. Um único INSERT ... ON CONFLICT ... WHERE é atómico: pedidos em
-- paralelo nunca passam do limite.
create table if not exists public.ai_usage (
  user_id       uuid not null references auth.users (id) on delete cascade,
  window_start  timestamptz not null,
  count         int not null default 0 check (count >= 0),
  primary key (user_id, window_start)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Devolve true se o utilizador ainda pode enviar uma mensagem nesta hora (e conta-a).
create or replace function public.ai_consume(p_limit int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz := date_trunc('hour', now());
  lim int := least(coalesce(p_limit, 0), 500);
  n int;
begin
  if auth.uid() is null or lim <= 0 then
    return false;
  end if;
  insert into public.ai_usage as u (user_id, window_start, count)
  values (auth.uid(), w, 1)
  on conflict (user_id, window_start) do update
    set count = u.count + 1
    where u.count < lim
  returning u.count into n;
  -- Limpa janelas antigas do próprio utilizador.
  delete from public.ai_usage where user_id = auth.uid() and window_start < w - interval '3 hours';
  return n is not null;
end;
$$;
revoke execute on function public.ai_consume(int) from public, anon;
grant execute on function public.ai_consume(int) to authenticated;

-- Suporte: no máximo 5 pedidos por hora por estudante. O bloqueio por utilizador
-- (advisory lock) impede que pedidos em paralelo passem todos na contagem.
create or replace function public.support_ticket_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('aulora-support:' || new.user_id::text));
  if (select count(*) from public.support_tickets
       where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.support_ticket_rate_limit() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.support_tickets') is not null then
    drop trigger if exists support_ticket_rate_limit on public.support_tickets;
    create trigger support_ticket_rate_limit
      before insert on public.support_tickets
      for each row execute function public.support_ticket_rate_limit();
  end if;
end;
$$;
