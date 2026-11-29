-- ============================================================================
-- AULORA — Mochila (materiais de estudo: PDFs, slides, fotos, documentos)
--
-- Os ficheiros ficam no Supabase Storage (bucket privado "mochila"), cada estudante na sua pasta
-- (<user_id>/...). Esta tabela guarda só a ficha de cada ficheiro.
--
-- Segurança:
--   * Só se envia um ficheiro para um caminho reservado antes pelo servidor (linha em "materials"
--     ainda por enviar). O servidor confirma o limite de espaço e o tipo antes de reservar.
--   * Cada estudante só lê e apaga ficheiros da sua pasta.
--   * O bucket limita o tamanho (20 MB) e os tipos de ficheiro.
--
-- Só cria coisas novas.
-- ============================================================================

create table if not exists public.materials (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id   uuid references public.subjects(id) on delete set null,
  name         text not null check (char_length(name) between 1 and 200),
  storage_path text not null unique check (char_length(storage_path) <= 400),
  mime_type    text not null check (char_length(mime_type) <= 120),
  size_bytes   bigint not null check (size_bytes between 1 and 20971520),
  notes        text check (char_length(notes) <= 500),
  uploaded     boolean not null default false,
  created_at   timestamptz not null default now(),
  -- O caminho tem de estar na pasta do próprio estudante.
  constraint materials_path_owner check (split_part(storage_path, '/', 1) = user_id::text)
);
create index if not exists materials_user_idx on public.materials (user_id, created_at desc);

alter table public.materials enable row level security;
revoke all on public.materials from anon;

drop policy if exists "materials_select_own" on public.materials;
create policy "materials_select_own" on public.materials
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "materials_insert_own" on public.materials;
create policy "materials_insert_own" on public.materials
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and uploaded = false
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "materials_update_own" on public.materials;
create policy "materials_update_own" on public.materials
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = (select auth.uid())))
  );
drop policy if exists "materials_delete_own" on public.materials;
create policy "materials_delete_own" on public.materials
  for delete to authenticated using ((select auth.uid()) = user_id);
-- O estudante pode mudar o nome, a disciplina e as notas. O resto (caminho, tamanho, "enviado")
-- só muda pela função mochila_confirm(), que lê o tamanho real do ficheiro.
revoke update on public.materials from authenticated;
grant update (name, subject_id, notes) on public.materials to authenticated;

-- ---------------------------------------------------------------- bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mochila', 'mochila', false, 20971520,
  array[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif',
    'text/plain', 'text/markdown', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.presentation',
    'application/vnd.oasis.opendocument.spreadsheet'
  ]
)
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------- políticas do Storage
drop policy if exists "mochila_select_own" on storage.objects;
create policy "mochila_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'mochila' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Enviar: só para um caminho reservado (ficha por enviar) do próprio estudante.
drop policy if exists "mochila_insert_reserved" on storage.objects;
create policy "mochila_insert_reserved" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'mochila'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.materials m
      where m.storage_path = objects.name and m.user_id = (select auth.uid()) and m.uploaded = false
    )
  );

drop policy if exists "mochila_delete_own" on storage.objects;
create policy "mochila_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'mochila' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Sem política de update: um ficheiro enviado não pode ser substituído por outro.

-- ---------------------------------------------------------------- confirmar envio
-- Marca a ficha como enviada com o tamanho e o tipo REAIS do ficheiro guardado.
create or replace function public.mochila_confirm(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_path text;
  v_size bigint;
  v_mime text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select storage_path into v_path from public.materials where id = p_id and user_id = v_uid and uploaded = false;
  if v_path is null then raise exception 'not found' using errcode = 'P0002'; end if;

  select (o.metadata->>'size')::bigint, o.metadata->>'mimetype' into v_size, v_mime
  from storage.objects o where o.bucket_id = 'mochila' and o.name = v_path;
  if v_size is null then raise exception 'file missing' using errcode = 'P0002'; end if;

  update public.materials
     set uploaded = true, size_bytes = greatest(1, least(v_size, 20971520)), mime_type = coalesce(left(v_mime, 120), mime_type)
   where id = p_id;
  return jsonb_build_object('size', v_size, 'mime', v_mime);
end $$;
revoke all on function public.mochila_confirm(uuid) from public, anon;
grant execute on function public.mochila_confirm(uuid) to authenticated;
