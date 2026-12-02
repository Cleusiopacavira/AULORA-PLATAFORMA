import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { listAdmins, type AdminListRow } from "@/lib/admin/modules";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { Badge, Card, ErrorState, formatDateTime } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { Require2faToggle } from "./Require2faToggle";

export const metadata = { title: "Segurança" };

const DEMO: AdminListRow[] = [
  { user_id: "1", email: "super@aulora.ao", role: "super_admin", last_sign_in_at: "2026-11-29T20:10:00Z", has_2fa: true, added_at: "2026-11-01T10:00:00Z" },
  { user_id: "2", email: "ana@aulora.ao", role: "admin", last_sign_in_at: "2026-11-27T09:30:00Z", has_2fa: false, added_at: "2026-11-10T10:00:00Z" },
];

export default async function AdminSecurityPage() {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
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

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Segurança</h1>
        <p className="mt-1.5 text-sm text-slate-500">Quem tem acesso ao painel e como está protegido.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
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

      <Card title="Administradores">
        <div className="overflow-x-auto px-5 pb-5">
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
    </>
  );
}
