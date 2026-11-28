# AULORA — Relatório das Fases 2 a 5 (código)

## O que foi analisado
Código completo do zip (rotas, proxy, clientes Supabase, páginas de autenticação, dashboard, configuração Next/TS/ESLint, Git, variáveis de ambiente). Documentação do Next 16.4.6 incluída no `node_modules` (proxy e Cache Components).

## O que já estava implementado (preservado)
Homepage e identidade visual (não alteradas), registo, login, verificação por OTP, callback, proxy de `/dashboard`, logout, shell visual do dashboard.

## O que foi corrigido
| # | Problema | Correção | Estado |
|---|---|---|---|
| 1 | Open redirect em `/auth/callback?next=` | `sanitizeNext()` aceita só caminhos internos (com testes) | Concluído |
| 2 | Callback só tratava `code` | Suporta `code` (PKCE) e `token_hash` + `type` (links de email), erros do provedor e expiração | Concluído |
| 3 | Login ignorava `?next=`, não tratava email por confirmar nem erros do callback | Implementado | Concluído |
| 4 | Registo: só mínimo de 8 caracteres, erros em inglês | Validação de nome/email/força, mensagens PT, mostrar/esconder palavra-passe, indicador de força | Concluído |
| 5 | Registo com email existente deixava o utilizador num beco | Fluxo neutro (anti-enumeração) + explicação e atalho de recuperação em `/verify-email` | Concluído |
| 6 | Reenvio sem limite no cliente | Espera de 60 s | Concluído |
| 7 | Proxy: cookies renovados perdidos em redirecionamentos; só `/dashboard` exato | Cookies copiados; prefixos protegidos; `/forgot-password` só para visitantes | Concluído |
| 8 | Dashboard validava só no cliente | Layout no servidor com `getUser()` dentro de `<Suspense>` (padrão Cache Components) | Concluído |
| 9 | Dashboard sem navegação móvel e com módulos só em estado local | Rotas reais, navegação móvel, item ativo | Concluído |
| 10 | `layout.tsx`: título "Create Next App", `lang="en"` | Metadata AULORA, `lang="pt"`, viewport | Concluído |
| 11 | Sem páginas de erro | `error.tsx`, `not-found.tsx` | Concluído |
| 12 | Sem cabeçalhos de segurança | `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS | Concluído |
| 13 | `.gitignore` duplicado, sem `.env.example` | Corrigido; `.env.example` adicionado | Concluído |

## Ficheiros criados
- `src/lib/auth/` : `safe-redirect.ts`, `validation.ts`, `errors.ts`, e dois ficheiros `*.test.ts`
- `src/lib/supabase/user.ts`
- `src/components/auth/` : `AuthCard`, `Alert`, `PasswordField`, `useCooldown`
- `src/components/dashboard/` : `DashboardShell`, `ModulePlaceholder`, `nav.ts`
- `src/app/forgot-password/`, `src/app/reset-password/` (página + formulário)
- `src/app/login/LoginForm.tsx`, `src/app/register/RegisterForm.tsx`, `src/app/verify-email/VerifyEmailForm.tsx`
- `src/app/dashboard/layout.tsx`, `profile/` (página + formulários), `planner/`, `tasks/`, `grades/`, `ai/`
- `src/app/error.tsx`, `src/app/not-found.tsx`
- `supabase-config/` : guia, 4 templates de email, SQL de inspeção (só leitura) e proposta de esquema (não executada)
- `.env.example`, `RELATORIO.md`

## Ficheiros modificados
`src/proxy.ts`, `src/app/auth/callback/route.ts`, `src/app/layout.tsx`, `src/app/dashboard/page.tsx`, páginas `login`, `register`, `verify-email`, `next.config.ts`, `package.json` (scripts `typecheck` e `test`), `tsconfig.json` (`allowImportingTsExtensions`), `.gitignore`, `README.md`.
Nenhuma dependência nova foi instalada. A homepage (`src/app/page.tsx`) e os clientes `src/lib/supabase/client.ts` e `server.ts` ficaram byte a byte iguais aos do zip recebido (o Git já os mostrava como modificados e por commitar antes do meu trabalho).

## Testes executados e resultado
| Teste | Resultado |
|---|---|
| `npm test` (6 testes: open redirect, email, nome, palavra-passe) | 6/6 passam |
| `npm run typecheck` (`next typegen` + `tsc --noEmit`) | Sem erros |
| `eslint .` | Sem erros nem avisos |
| `next build` (cópia de validação, com Google Fonts retiradas por falta de internet no meu ambiente) | Compila; 14 rotas geradas |
| Servidor de produção com Supabase fictício: `/dashboard` e `/dashboard/profile` sem sessão | 307 → `/login?next=...` |
| Páginas públicas (`/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`) | 200 |
| Rota inexistente | 404 |
| Callback com `next=//evil.com`, tipo inválido, sem parâmetros e erro `otp_expired` | Redireciona sempre para dentro do site, com o erro correto |
| Cabeçalhos de segurança | Presentes |

## O que NÃO foi testado (não consigo daqui)
Qualquer fluxo que fale com o Supabase real: envio e receção de emails, confirmação por código/link, login, recuperação de palavra-passe, alteração de nome/palavra-passe, logout com sessão. A checklist está em `supabase-config/README-CONFIGURACAO.md`. Também não validei Resend, DNS, Vercel nem RLS.

## O que falta
| Item | Estado | Depende de |
|---|---|---|
| Configurar URL Configuration, templates e SMTP no Supabase | Pendente | Proprietário (guia incluído) |
| Verificar domínio no Resend / DNS na ACLClouds | Pendente | Proprietário |
| Teste real do percurso completo | Pendente | Passos acima |
| Módulos Planner, Tarefas, Notas, Performance, Learning, Finance com dados reais | Bloqueado | Autorização do esquema (`sql/01_PROPOSTA...`, não executada) e resultado de `sql/00_inspect...` |
| AULORA AI real | Bloqueado | Escolha do fornecedor de IA, chave no servidor, limites de custo |
| Páginas de termos e política de privacidade (a caixa do registo não tem link) | Pendente | Texto legal do proprietário |
| Rate limiting próprio | Pendente | Hoje só há os limites do Supabase e a espera de 60 s no cliente |
| Content-Security-Policy | Pendente | Requer afinação com Next/Supabase |

## Notas importantes
- O nome editado em `/dashboard/profile` altera só os metadados do utilizador no Supabase Auth. Se já existir uma tabela de perfis, o nome pode ficar dessincronizado; confirmar com o esquema real.
- A confirmação de email aceita código e link, mas depende dos templates colados no Supabase (passo 3 do guia).
- O `.git` incluído mantém o histórico original; as alterações estão por commitar. Não fiz commit nem push.

## Próxima fase
Teste real da autenticação com os templates e o SMTP configurados; depois, com o esquema aprovado, módulos com dados reais.
