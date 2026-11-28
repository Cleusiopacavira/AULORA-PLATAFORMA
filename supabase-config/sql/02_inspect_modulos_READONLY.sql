-- AULORA — Inspeção das tabelas dos módulos (SOMENTE LEITURA).
-- Cola no Supabase > SQL Editor, carrega em "Run" e copia o valor da célula "resultado".
-- Não altera dados nem estrutura.

with alvo(tabela) as (
  values ('subjects'), ('assessments'), ('grades'), ('tasks'), ('events'), ('profiles')
)
select jsonb_pretty(jsonb_build_object(
  'colunas', (
    select jsonb_agg(jsonb_build_object(
      't', c.table_name, 'c', c.column_name, 'tipo', c.udt_name,
      'null', c.is_nullable, 'default', c.column_default) order by c.table_name, c.ordinal_position)
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name in (select tabela from alvo)
  ),
  'restricoes', (
    select jsonb_agg(jsonb_build_object(
      't', cl.relname, 'nome', co.conname, 'def', pg_get_constraintdef(co.oid)) order by cl.relname)
    from pg_constraint co
    join pg_class cl on cl.oid = co.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public' and cl.relname in (select tabela from alvo)
  ),
  'enums', (
    select jsonb_object_agg(t.typname, (
      select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid))
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype = 'e'
  ),
  'rls', (
    select jsonb_object_agg(cl.relname, cl.relrowsecurity)
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public' and cl.relname in (select tabela from alvo)
  ),
  'politicas', (
    select jsonb_agg(jsonb_build_object(
      't', p.tablename, 'nome', p.policyname, 'cmd', p.cmd, 'roles', p.roles,
      'using', p.qual, 'check', p.with_check) order by p.tablename)
    from pg_policies p
    where p.schemaname = 'public' and p.tablename in (select tabela from alvo)
  ),
  'triggers', (
    select jsonb_agg(jsonb_build_object(
      't', tg.event_object_schema || '.' || tg.event_object_table, 'nome', tg.trigger_name,
      'quando', tg.action_timing || ' ' || tg.event_manipulation, 'acao', tg.action_statement))
    from information_schema.triggers tg
    where (tg.event_object_schema = 'public' and tg.event_object_table in (select tabela from alvo))
       or (tg.event_object_schema = 'auth' and tg.event_object_table = 'users')
  )
)) as resultado;
