-- ============================================================================
-- AULORA — Notificações e lembretes (parte 2: agendamento)
--
-- Corre DEPOIS do 07_notificacoes.sql.
-- A cada minuto, o Supabase:
--   1) cria os lembretes que chegaram à hora (aparecem no sino da app);
--   2) avisa o servidor da AULORA para enviar as notificações push.
--
-- Antes de correr: em Database > Extensions ativa "pg_cron" e "pg_net"
-- (ou deixa que as linhas abaixo as ativem).
-- Se o site mudar de endereço, altera o URL abaixo e corre este ficheiro outra vez.
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

insert into aulora_private.config (key, value)
values ('dispatch_url', 'https://aulora-plataforma-vpkf.vercel.app/api/push/dispatch')
on conflict (key) do update set value = excluded.value;

-- Recria a tarefa (corre de novo sem duplicar).
select cron.unschedule(jobid) from cron.job where jobname = 'aulora-lembretes';

select cron.schedule(
  'aulora-lembretes',
  '* * * * *',
  $job$
    select public.notifications_generate();
    select net.http_post(
      url := (select value from aulora_private.config where key = 'dispatch_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select value from aulora_private.config where key = 'dispatch_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 25000
    );
  $job$
);

-- Para verificar (opcional):
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select status_code, created from net._http_response order by created desc limit 5;
-- Para parar os lembretes:
--   select cron.unschedule('aulora-lembretes');
