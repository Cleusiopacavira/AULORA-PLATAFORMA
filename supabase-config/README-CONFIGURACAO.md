# Configuração Supabase + Resend (passo a passo)

Tudo aqui é configuração em painéis (Supabase, Resend, ACLClouds). Nada disto altera a
estrutura da base de dados.

## 1. Supabase — URL Configuration (Authentication → URL Configuration)

| Campo | Valor |
|---|---|
| Site URL | `https://aulora-plataforma.vercel.app` |
| Redirect URLs | `https://aulora-plataforma.vercel.app/auth/callback` |
| | `http://localhost:3000/auth/callback` (desenvolvimento) |

Os templates usam `{{ .SiteURL }}`, por isso o Site URL tem de estar correto.

## 2. Supabase — Providers → Email

- **Confirm email**: ligado (o registo passa por `/verify-email`).
- Palavra-passe mínima: 8 caracteres (a app exige também letras e números).
- Opcional: **Secure password change**. Se ligado, a alteração de palavra-passe no perfil pode pedir
  reautenticação (a app mostra uma mensagem a explicar).

## 3. Supabase — Email Templates (Authentication → Email Templates)

Cola o HTML de `email-templates/` em cada template e define o assunto:

| Template do Supabase | Ficheiro | Assunto sugerido |
|---|---|---|
| Confirm signup | `confirm-signup.html` | `O teu código de confirmação AULORA` |
| Reset password | `reset-password.html` | `Redefinir a tua palavra-passe AULORA` |
| Change email address | `change-email.html` | `Confirma o novo email da tua conta AULORA` |
| Reauthentication | `reauthentication.html` | `O teu código de segurança AULORA` |

**Se o email de registo chega com um link em vez de um código**, é porque o template "Confirm signup"
ainda é o de origem do Supabase (usa `{{ .ConfirmationURL }}`). Substitui-o por `confirm-signup.html`,
que envia o **código** (`{{ .Token }}`) para escrever em `/verify-email`, e grava ("Save changes").

Em **Authentication → Providers → Email** confirma também:

- **Email OTP Expiration**: 3600 segundos (1 hora) ou menos.
- **Email OTP Length**: 6 (a app aceita de 6 a 10 dígitos, mas 6 é o mais fácil de escrever).

## 4. Resend — domínio e DNS

Domínio de envio: `auloranomaclcloudsonline.aclclouds.online`.

1. No painel do Resend (Domains), abre o domínio e **copia os registos tal como aparecem lá** (tipo, nome, valor).
   Não uses valores de memória: o DKIM é longo e qualquer erro invalida a verificação.
2. No ACLClouds, cria os registos (DKIM TXT, os dois CNAME e o DMARC TXT). O painel costuma pedir
   o nome **relativo à zona** (sem repetir `aclclouds.online`).
3. **Atenção ao DMARC:** o nome `_dmarc` aponta para a zona inteira (`aclclouds.online`), não para o subdomínio de envio.
   Confirma no Resend/ACLClouds se o correto é `_dmarc` ou `_dmarc.auloranomaclcloudsonline` antes de gravar,
   para não alterares a política de um domínio partilhado.
4. Espera a propagação e carrega em *Verify* no Resend. Só avanças quando o estado for **Verified**.

## 5. Supabase — SMTP personalizado (Authentication → SMTP Settings)

Preenche **diretamente no painel do Supabase** (não partilhes a chave em chats nem no código):

- Host / Port / Username / Password: os valores da documentação SMTP do Resend para a tua conta
  (a password é uma API key do Resend com permissão de envio).
- Sender email: um endereço do domínio verificado, p. ex. `noreply@auloranomaclcloudsonline.aclclouds.online`
- Sender name: `AULORA`

Sem SMTP personalizado o Supabase usa o serviço embutido, muito limitado e só para a equipa do projeto.

## 6. Teste real (marca cada ponto)

- [ ] Registo com email novo → chega o email com link e código
- [ ] Confirmar por código em `/verify-email` → entra no dashboard
- [ ] Confirmar por link (noutra conta de teste) → entra no dashboard
- [ ] Reenviar email (botão com espera de 60 s)
- [ ] Login com credenciais corretas e incorretas
- [ ] Login com email por confirmar → vai para `/verify-email`
- [ ] `/forgot-password` → email → link → `/reset-password` → nova palavra-passe → login com a nova
- [ ] Link de recuperação usado duas vezes / expirado → mensagem clara
- [ ] `/dashboard` sem sessão → redireciona para `/login?next=/dashboard`
- [ ] Logout (e abrir `/dashboard` a seguir)
- [ ] Perfil: alterar nome e palavra-passe
- [ ] Testar em telemóvel (navegação móvel do dashboard)

## 7. Painel de administração (`/admin`)

1. Abre `sql/04_admin.sql` e, na última instrução, troca `o-teu-email@exemplo.com` pelo email da tua conta
   AULORA (já registada e confirmada).
2. SQL Editor → New query → cola o ficheiro → **Run**. Pode ser executado de novo sem problemas.
3. Entra na AULORA com essa conta: aparece **Painel admin** na barra lateral (grupo Conta).

Papéis:

- **Admin**: vê estatísticas, gere utilizadores (suspender/reativar, reenviar código, repor palavra-passe)
  e anúncios.
- **Super admin**: tudo o que o admin faz, mais gerir outros admins e apagar contas.

Segurança: o papel fica numa tabela própria sem acesso direto. Todas as ações passam por funções que
confirmam o papel na base de dados e ficam registadas em **Auditoria**. A chave `service_role` não é usada.
Quem não é admin recebe "página não encontrada" em `/admin`.

### Funcionalidades extra do painel (`sql/05_admin_extra.sql`)

Executa **depois** do 04 (SQL Editor → colar → Run). Ativa:

- **Suporte**: os estudantes enviam pedidos em "Ajuda e suporte"; o admin responde em `/admin/support`.
- **Notas internas** na ficha de cada utilizador (só a equipa vê).
- **Definições** (`/admin/settings`, só super admin): modo de manutenção, abrir/fechar registos e limite
  de mensagens da AULORA AI por hora.
- **Estatísticas**: funil de ativação, instituições e perguntas à AI por dia; **exportação CSV** dos utilizadores.

Fechar os registos no painel esconde o formulário. Para bloquear também pela API, desliga
"Allow new users to sign up" em Authentication → Sign In / Providers.
