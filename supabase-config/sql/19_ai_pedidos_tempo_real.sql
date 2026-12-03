-- ============================================================================
-- AULORA — 19 · Saúde da AI por pedido + atualizações em tempo real
--
-- Requisitos: SQL 15 e 18.
--
-- 1. Registo por PEDIDO do estudante (não só por tentativa):
--    cada pedido tem um id e cada tentativa um número (1 = primeiro fornecedor, 2 = o seguinte…).
--    Assim a Saúde da AI distingue:
--      * pedidos respondidos (o estudante recebeu resposta) — incluindo os recuperados pelo fallback;
--      * pedidos sem resposta (todos os fornecedores falharam);
--      * tentativas falhadas (um fornecedor falhou mas o seguinte respondeu).
--
-- 2. Tempo real: as definições (manutenção, módulos, avisos) e os anúncios passam a ser emitidos
--    pelo Supabase Realtime; os painéis abertos atualizam-se sozinhos. A leitura continua a obedecer
--    ao RLS (app_settings: leitura pública; anúncios: só os ativos e do público certo).
--
-- Só acrescenta. Pode correr mais de uma vez.
-- ============================================================================

-- ---------------------------------------------------------------- registo por pedido
alter table public.ai_requests add column if not exists request_id uuid;
alter table public.ai_requests add column if not exists attempt smallint not null default 1 check (attempt between 1 and 20);
create index if not exists ai_requests_request_idx on public.ai_requests (request_id) where request_id is not null;

create or replace function public.log_ai_request2(
  p_route text, p_provider text, p_model text, p_ok boolean, p_ms integer, p_error text default null,
  p_request uuid default null, p_attempt integer default 1
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.ai_requests (user_id, route, provider, model, ok, ms, error, request_id, attempt)
  values (auth.uid(), p_route, p_provider, left(p_model, 120), p_ok, least(greatest(coalesce(p_ms, 0), 0), 600000), left(p_error, 300),
          p_request, least(greatest(coalesce(p_attempt, 1), 1), 20));
  -- Limpeza ocasional (≈1 em 200 pedidos): só 30 dias de histórico.
  if random() < 0.005 then
    delete from public.ai_requests where created_at < now() - interval '30 days';
  end if;
exception when check_violation then
  null; -- registo inválido: ignora (nunca deve partir a resposta ao estudante)
end $$;
revoke all on function public.log_ai_request2(text, text, text, boolean, integer, text, uuid, integer) from public, anon;
grant execute on function public.log_ai_request2(text, text, text, boolean, integer, text, uuid, integer) to authenticated;

-- Resultado por pedido do estudante no período.
create or replace function public.admin_ai_outcomes(p_hours integer default 24)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  h integer := least(greatest(coalesce(p_hours, 24), 1), 720);
begin
  perform public.assert_perm('ai');
  return (
    with w as (
      select coalesce(request_id::text, 'r' || id::text) as rid, ok, attempt, ms
      from public.ai_requests
      where created_at > now() - make_interval(hours => h)
    ),
    per as (
      select rid, bool_or(ok) as answered, max(attempt) filter (where ok) as ok_attempt, count(*) as attempts,
             min(ms) filter (where ok) as ok_ms
      from w group by rid
    )
    select jsonb_build_object(
      'requests', (select count(*) from per),
      'answered', (select count(*) from per where answered),
      'recovered', (select count(*) from per where answered and ok_attempt > 1),
      'unanswered', (select count(*) from per where not answered),
      'attempts', (select count(*) from w),
      'failed_attempts', (select count(*) from w where not ok),
      'avg_ms', (select avg(ok_ms)::int from per where answered),
      'p95_ms', (select (percentile_cont(0.95) within group (order by ok_ms))::int from per where answered),
      'tracked', (select count(*) from public.ai_requests where request_id is not null and created_at > now() - make_interval(hours => h)) > 0
    )
  );
end $$;
revoke all on function public.admin_ai_outcomes(integer) from public, anon;
grant execute on function public.admin_ai_outcomes(integer) to authenticated;

-- ---------------------------------------------------------------- tempo real
-- Só tabelas sem dados pessoais: nos eventos de remoção o Realtime envia a chave primária a todos
-- os subscritores (sem RLS), por isso a tabela de suspensões NÃO é publicada.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_settings') then
      alter publication supabase_realtime add table public.app_settings;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'announcements') then
      alter publication supabase_realtime add table public.announcements;
    end if;
  end if;
end $$;
