-- ============================================================================
-- AULORA — Mochila num armazenamento externo compatível com S3 (Backblaze B2, Cloudflare R2…)
--
-- Corre DEPOIS do 10_mochila.sql.
-- Cada ficheiro passa a dizer onde está guardado ("supabase" ou "s3"), para os ficheiros
-- antigos continuarem a abrir depois da mudança.
--
-- O tamanho do ficheiro faz parte da assinatura do link de envio (o serviço recusa um
-- ficheiro com outro tamanho), por isso o tamanho reservado é o tamanho real.
-- ============================================================================

alter table public.materials add column if not exists storage_backend text not null default 'supabase';
alter table public.materials drop constraint if exists materials_storage_backend_check;
alter table public.materials add constraint materials_storage_backend_check check (storage_backend in ('supabase', 's3'));

-- Marca como enviado um ficheiro externo (o servidor confirma antes que o ficheiro existe).
create or replace function public.mochila_mark_uploaded(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  update public.materials set uploaded = true
   where id = p_id and user_id = auth.uid() and storage_backend = 's3' and uploaded = false;
  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;
revoke all on function public.mochila_mark_uploaded(uuid) from public, anon;
grant execute on function public.mochila_mark_uploaded(uuid) to authenticated;
