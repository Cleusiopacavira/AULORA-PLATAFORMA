import Link from "next/link";
import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { listAdmins, type AdminListRow } from "@/lib/admin/modules";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { Badge, Card, ErrorState, PageHeader, formatDateTime, relativeTime } from "@/components/admin/ui";
import { listStaff, searchAudit } from "@/lib/admin/control";
import { AUDIT_LABEL, ROLE_LABEL, ROLE_TEXT } from "@/lib/admin/types";
import { StaffManager, type StaffMember } from "./StaffManager";
import { Icon } from "@/components/ui/Icon";
import { Require2faToggle } from "./Require2faToggle";

export const metadata = { title: "Segurança" };

const DEMO: AdminListRow[] = [
  { user_id: "1", email: "super@aulora.ao", role: "super_admin", last_sign_in_at: "2026-11-29T20:10:00Z", has_2fa: true, added_at: "2026-11-01T10:00:00Z" },
  { user_id: "2", email: "ana@aulora.ao", role: "admin", last_sign_in_at: "2026-11-27T09:30:00Z", has_2fa: false, added_at: "2026-11-10T10:00:00Z" },
];

export default async function AdminSecurityPage() {
  const access = await requireArea("security");
  await connection();
  const settings = await getAppSettings();

  let mine = { enrolled: false, verifiedNow: false };
  if (!access.preview) {
    const supabase = await createClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    mine = { enrolled: data?.nextLevel === "aal2", verifiedNow: data?.currentLevel === "aal2" };
  }
  const res = access.preview ? { data: DEMO, error: null } : await listAdmins();
  if (res.error === "setup") return <ErrorState message="Falta correr o SQL 15 (supabase-config/sql/15_admin_plus.sql) no Supabase." />;
  const admins = res.data ?? [];
  const without = admins.filter((a) => !a.has_2fa);
  const isSuper = access.role === "super_admin";
  const staff: StaffMember[] | null = access.preview
    ? [
        { user_id: "1", email: "super@aulora.ao", full_name: "Direção AULORA", role: "super_admin", permissions: null, last_sign_in_at: "2026-11-29T20:10:00Z", has_2fa: true, sessions: 2 },
        { user_id: "2", email: "ana@aulora.ao", full_name: "Ana", role: "admin", permissions: ["users", "announcements", "support"], last_sign_in_at: "2026-11-27T09:30:00Z", has_2fa: false, sessions: 1 },
        { user_id: "3", email: "apoio@aulora.ao", full_name: "Apoio", role: "support", permissions: null, last_sign_in_at: null, has_2fa: false, sessions: 0 },
      ]
    : access.controlCenter
      ? ((await listStaff()).data as StaffMember[] | null)
      : null;
  const supers = (staff ?? []).filter((x) => x.role === "super_admin").length;
  const now = new Date();
  const events = access.controlCenter && !access.preview && access.areas.includes("audit")
    ? ((await searchAudit({ limit: 80, offset: 0 })).data ?? []).filter((e) => e.critical || e.action === "admin.login").slice(0, 8)
    : [];

  return (
    <>
      <PageHeader
        title="Segurança"
        description="Quem tem acesso ao painel, com que papel e áreas, e como está protegido. Cada permissão é verificada na base de dados, não só nesta interface."
      />

      {staff && (
        <section aria-label="Hierarquia" className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(["super_admin", "admin", "support"] as const).map((r) => (
            <div key={r} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
              <div className="flex items-center justify-between">
                <Badge tone={r === "super_admin" ? "dark" : r === "admin" ? "blue" : "neutral"}>{ROLE_LABEL[r]}</Badge>
                <span className="text-sm font-semibold tabular-nums">{staff.filter((x) => x.role === r).length}</span>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-600">{ROLE_TEXT[r]}</p>
              {r === "super_admin" && <p className="mt-2 text-xs text-slate-500">2FA obrigatório. Ações de risco pedem o código outra vez.</p>}
            </div>
          ))}
        </section>
      )}

      {staff && supers === 1 && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          Só há um super admin. Recomenda-se um segundo (de confiança) para recuperação de acesso. O último super admin nunca pode ser removido.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="A tua verificação em dois passos">
          <div className="space-y-4 px-5 pb-5 text-sm leading-6 text-slate-600">
            {mine.enrolled ? (
              <p className="flex items-center gap-2 text-emerald-700">
                <Icon name="check" size={16} /> Ativa{mine.verifiedNow ? " e confirmada nesta sessão." : "."}
              </p>
            ) : (
              <>
                <p>Com o 2FA, mesmo que alguém descubra a tua palavra-passe, não entra no painel sem o código da app autenticadora do teu telemóvel.</p>
                <Link href="/admin-2fa" className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 font-semibold text-white hover:bg-eletrico-escuro">
                  <Icon name="shield" size={16} /> Ativar o 2FA
                </Link>
              </>
            )}
            <p className="text-xs text-slate-500">
              Perdeste o telemóvel? Um super admin remove o fator em Supabase → Authentication → Users → (utilizador) → MFA, e voltas a ativar.
            </p>
          </div>
        </Card>

        <Card title="Obrigar o 2FA a todos os admins">
          <div className="space-y-4 px-5 pb-5 text-sm leading-6 text-slate-600">
            <p>
              Ligado, nenhum admin entra no painel sem confirmar o código — e a base de dados também recusa os pedidos de admin sem 2FA.
              {without.length > 0 && ` Ainda sem 2FA: ${without.map((a) => a.email).join(", ")} (vão ter de o ativar no próximo acesso).`}
            </p>
            <Require2faToggle
              initial={settings.adminRequire2fa}
              canEdit={access.role === "super_admin" && !access.preview && mine.verifiedNow}
              reason={
                access.role !== "super_admin"
                  ? "Só um super admin pode mudar isto."
                  : !mine.verifiedNow
                    ? "Para ligar, ativa primeiro o teu 2FA e entra com ele (para não ficares trancado de fora)."
                    : ""
              }
            />
          </div>
        </Card>
      </div>

      {staff && (
        <Card title="Equipa de administração">
          <StaffManager staff={staff} canEdit={isSuper && !access.preview} myEmail={access.email} />
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            Para dar, mudar ou retirar um papel, abre a pessoa em{" "}
            <Link href="/admin/users" className="font-medium text-eletrico hover:underline">
              Utilizadores
            </Link>{" "}
            (só super admin, com 2FA recente). Sessões ativas e «terminar sessões» estão na página de cada pessoa.
          </p>
        </Card>
      )}

      {events.length > 0 && (
        <Card title="Eventos de segurança recentes" action={<Link href="/admin/audit" className="text-sm font-medium text-eletrico hover:underline">Auditoria</Link>}>
          <ul className="divide-y divide-slate-100 px-5 pb-3">
            {events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block">{AUDIT_LABEL[e.action] ?? e.action}{e.target_email && e.action !== "admin.login" ? ` — ${e.target_email}` : ""}</span>
                  <span className="block text-xs text-slate-500">{e.actor_email ?? "Sistema"}</span>
                </span>
                <span className="shrink-0 text-xs text-slate-400">{relativeTime(e.created_at, now)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Recuperação de acesso">
        <div className="space-y-2 px-5 pb-5 text-sm leading-6 text-slate-600">
          <p>
            Se um super admin perder o telemóvel do 2FA ou se ninguém conseguir entrar, a recuperação faz-se fora do site, por quem gere o projeto Supabase: SQL Editor →{" "}
            <code className="rounded bg-slate-100 px-1 text-xs">supabase-config/sql/18b_RECUPERAR_super_admin.sql</code> (repõe o papel, remove os fatores 2FA antigos, termina as sessões e regista na auditoria).
          </p>
          <p className="text-xs text-slate-500">Não existe nenhum botão no painel que permita isto — de propósito: o papel de super admin nunca se obtém a partir do próprio site.</p>
        </div>
      </Card>

      {!staff && (
      <Card title="Administradores">
        <div className="relative overflow-x-auto px-5 pb-5">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-4 font-semibold">Admin</th>
                <th className="py-2 pr-4 font-semibold">Papel</th>
                <th className="py-2 pr-4 font-semibold">2FA</th>
                <th className="py-2 font-semibold">Último acesso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {admins.map((a) => (
                <tr key={a.user_id}>
                  <td className="py-3 pr-4 font-medium">{a.email}</td>
                  <td className="py-3 pr-4">
                    <Badge tone="dark">{a.role === "super_admin" ? "Super admin" : "Admin"}</Badge>
                  </td>
                  <td className="py-3 pr-4">{a.has_2fa ? <Badge tone="green">Ativo</Badge> : <Badge tone="amber">Sem 2FA</Badge>}</td>
                  <td className="py-3 text-slate-500">{formatDateTime(a.last_sign_in_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">
            Para dar ou tirar acesso de admin, abre o utilizador em{" "}
            <Link href="/admin/users" className="font-medium text-eletrico hover:underline">
              Utilizadores
            </Link>
            . Todas as ações ficam na Auditoria.
          </p>
        </div>
      </Card>
      )}
    </>
  );
}
