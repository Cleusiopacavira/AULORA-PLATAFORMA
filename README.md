# AULORA

**Own your time. Shape your future.**
Plataforma de produtividade e gestão académica para estudantes universitários.

- Frontend: Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4
- Backend/Auth: Supabase (Auth + `@supabase/ssr`, PostgreSQL)
- Emails: Resend (via SMTP personalizado do Supabase)
- Deploy: Vercel

## Começar

```bash
npm install
cp .env.example .env.local   # preencher com URL e publishable key do Supabase
npm run dev
```

Scripts: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`.

> `next/font/google` precisa de acesso à internet durante o build (na Vercel já tem).

## Estrutura

```
src/
  proxy.ts                      protege /dashboard/** e encaminha visitantes
  app/
    login, register, verify-email, forgot-password, reset-password
    auth/callback/route.ts      code (PKCE) e token_hash (links de email)
    dashboard/                  layout protegido no servidor + visão geral, perfil e módulos
  components/auth, dashboard    UI partilhada
  lib/supabase/                 clientes browser/server e getCurrentUser()
  lib/auth/                     validação, tradução de erros, sanitizeNext (+ testes)
supabase-config/
  README-CONFIGURACAO.md        passo a passo Supabase, Resend e DNS
  email-templates/*.html        templates da AULORA para colar no Supabase
  sql/                          inspeção (só leitura) e proposta de esquema (NÃO executada)
RELATORIO.md                    relatório das fases 2 a 5
```

## Segurança — regras do projeto

- Não alterar a base de dados sem autorização explícita; propostas ficam em `supabase-config/sql/`.
- Nunca colocar `SUPABASE_SERVICE_ROLE_KEY` nem credenciais SMTP no repositório ou em variáveis `NEXT_PUBLIC_*`.
- RLS ativo em todas as tabelas; o `proxy.ts` só encaminha, a autorização real é feita no servidor
  (`getCurrentUser()` usa `getUser()`) e na base de dados (RLS).
