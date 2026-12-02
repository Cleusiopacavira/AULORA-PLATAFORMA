-- ============================================================================
-- AULORA — Recuperação de acesso de SUPER ADMIN (usar só em emergência)
--
-- Quando usar: perdeste o telemóvel com a app de autenticação (2FA) ou ficaste sem
-- nenhum super admin com acesso. Corre no Supabase → SQL Editor (que tem acesso total
-- à base de dados — só quem gere o projeto Supabase o consegue fazer; não existe forma
-- de o fazer a partir do site).
--
-- 1. Troca o email abaixo pelo da conta a recuperar.
-- 2. Executa. A conta fica super admin e os fatores 2FA antigos são removidos.
-- 3. Entra no site → /admin → ativa de novo a verificação em dois passos.
-- A operação fica registada na auditoria.
-- ============================================================================

do $$
declare
  v_email text := 'o-teu-email@exemplo.com';   -- ← troca aqui
  v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if v_id is null then
    raise exception 'Conta não encontrada: %', v_email;
  end if;

  insert into public.admin_users (user_id, role) values (v_id, 'super_admin')
  on conflict (user_id) do update set role = 'super_admin', permissions = null;

  -- Remove os fatores 2FA (para voltar a ativar com um telemóvel novo) e termina as sessões.
  delete from auth.mfa_factors where user_id = v_id;
  delete from auth.sessions where user_id = v_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, target_user_id, target_email, details)
  values (null, 'SQL Editor (recuperação)', 'security.recovery', v_id, v_email, jsonb_build_object('role', 'super_admin', 'mfa_reset', true));
end $$;
