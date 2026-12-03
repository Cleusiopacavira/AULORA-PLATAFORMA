import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { can, requireArea } from "@/lib/admin/access";
import { getUserHistory, listSessions } from "@/lib/admin/control";
import { AUDIT_LABEL } from "@/lib/admin/types";
import { SuperPanel } from "./SuperPanel";
import { getUserDetail, listNotes } from "@/lib/admin/queries";
import { demoNotes, demoUserDetail } from "@/lib/admin/demo";
import { Card, ErrorState, UserBadges, formatDateTime, initials, number, percent, relativeTime } from "@/components/admin/ui";
import { Icon, type IconName } from "@/components/ui/Icon";
import { UserActions } from "./UserActions";
import { NotesPanel } from "./NotesPanel";
import { getUserModules } from "@/lib/admin/modules";
import { formatBytes } from "@/lib/mochila/files";

export const metadata = { title: "Utilizador" };

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const access = await requireArea("users");
  const { id } = await params;
  await connection();
  const now = new Date();

  const [result, notesRes, modulesRes] = access.preview
    ? [
        { data: demoUserDetail(now, id), error: null },
        { data: demoNotes(now), error: null },
        { data: { kamba_notes: 12, kamba_shared: 2, review_cards: 140, review_7d: 96, mochila_files: 8, mochila_bytes: 24_000_000, push_devices: 1 }, error: null },
      ]
    : await Promise.all([getUserDetail(id), listNotes(id), getUserModules(id)]);
  const isSuper = can(access, "super");
  const [historyRes, sessionsRes] =
    access.preview || !access.controlCenter || !/^[0-9a-f-]{36}$/i.test(id)
      ? [{ data: null }, { data: null }]
      : await Promise.all([getUserHistory(id), isSuper ? listSessions(id) : Promise.resolve({ data: null })]);
  const history = historyRes.data ?? [];
  const mods = modulesRes.data;
  if (result.error) return <ErrorState message="Não foi possível carregar este utilizador." />;
  const u = result.data;
  if (!u) notFound();

  const isSelf = !access.preview && u.email.toLowerCase() === access.email.toLowerCase();
  const info: [string, string][] = [
    ["Email", u.email],
    ["Instituição", u.institution || "—"],
    ["Nível de ensino", u.education_level || "—"],
    ["País", u.country || "—"],
    ["Registo", formatDateTime(u.created_at)],
    ["Email confirmado", u.email_confirmed_at ? formatDateTime(u.email_confirmed_at) : "Ainda não"],
    ["Último acesso", u.last_sign_in_at ? `${relativeTime(u.last_sign_in_at, now)} · ${formatDateTime(u.last_sign_in_at)}` : "Nunca entrou"],
  ];
  const activity: { icon: IconName; label: string; value: number | null; detail?: string }[] = [
    { icon: "book", label: "Disciplinas", value: u.counts.subjects },
    { icon: "tasks", label: "Tarefas", value: u.counts.tasks, detail: `${percent(u.counts.tasks_completed, u.counts.tasks)}% concluídas` },
    { icon: "calendar", label: "Eventos", value: u.counts.events },
    { icon: "chart", label: "Avaliações", value: u.counts.assessments },
    { icon: "sparkles", label: "Conversas AI", value: u.counts.ai_conversations },
  ];

  return (
    <>
      <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-noite">
        <Icon name="chevronLeft" size={16} /> Utilizadores
      </Link>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-noite font-display text-xl font-semibold text-white">
          {initials(u.full_name, u.email)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{u.full_name || "Sem nome"}</h1>
          <p className="truncate text-sm text-slate-500">{u.email}</p>
          <div className="mt-2">
            <UserBadges role={u.role} suspended={u.suspended} confirmed={Boolean(u.email_confirmed_at)} />
          </div>
        </div>
      </div>

      {u.suspended && (
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-800 ring-1 ring-red-100">
          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Conta suspensa {u.suspended_at && `desde ${formatDateTime(u.suspended_at)}`}</p>
            <p className="mt-0.5">{u.suspension_reason ? `Motivo: ${u.suspension_reason}` : "Sem motivo indicado."}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Dados da conta">
            <dl className="grid gap-x-6 gap-y-4 px-5 pb-5 pt-2 sm:grid-cols-2">
              {info.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">{k}</dt>
                  <dd className="mt-0.5 break-words text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card title="Atividade na plataforma">
            <p className="px-5 text-xs text-slate-500">Só contagens: o conteúdo das tarefas, notas e conversas do estudante é privado.</p>
            <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-5">
              {activity.map((a) => (
                <div key={a.label} className="rounded-xl bg-nevoa p-3">
                  <Icon name={a.icon} size={16} className="text-eletrico" />
                  <p className="mt-2 font-display text-xl font-semibold tabular-nums">{number(a.value)}</p>
                  <p className="text-xs text-slate-600">{a.label}</p>
                  {a.detail && <p className="text-[11px] text-slate-400">{a.detail}</p>}
                </div>
              ))}
            </div>
          </Card>

          {access.controlCenter && (
            <Card title="Histórico administrativo">
              <p className="px-5 text-xs text-slate-500">Ações da equipa sobre esta conta (auditoria, só leitura).</p>
              {history.length === 0 ? (
                <p className="px-5 pb-5 pt-3 text-sm text-slate-500">Sem ações registadas.</p>
              ) : (
                <ol className="space-y-2.5 px-5 pb-5 pt-3">
                  {history.map((h) => (
                    <li key={h.id} className="flex gap-3 text-sm">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" aria-hidden />
                      <span className="min-w-0">
                        <span className="block">{AUDIT_LABEL[h.action] ?? h.action}</span>
                        <span className="block text-xs text-slate-500">
                          {h.actor_email ?? "Sistema"} · {formatDateTime(h.created_at)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}

          {mods && (
            <Card title="Módulos">
              <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-5">
                {(
                  [
                    { icon: "camera", label: "Fotos no Kamba", value: number(mods.kamba_notes), detail: mods.kamba_shared ? `${mods.kamba_shared} partilhadas` : undefined },
                    { icon: "cards", label: "Cartões", value: number(mods.review_cards), detail: `${number(mods.review_7d)} revisões em 7 dias` },
                    { icon: "folder", label: "Mochila", value: formatBytes(mods.mochila_bytes), detail: `${number(mods.mochila_files)} ficheiros` },
                    { icon: "bell", label: "Dispositivos", value: number(mods.push_devices), detail: mods.push_devices ? "com notificações" : "sem notificações" },
                  ] as const
                ).map((a) => (
                  <div key={a.label} className="rounded-xl bg-nevoa p-3">
                    <Icon name={a.icon} size={16} className="text-eletrico" />
                    <p className="mt-2 font-display text-xl font-semibold tabular-nums">{a.value}</p>
                    <p className="text-xs text-slate-600">{a.label}</p>
                    {a.detail && <p className="text-[11px] text-slate-400">{a.detail}</p>}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <UserActions
            user={{ id: u.id, email: u.email, role: u.role, suspended: u.suspended, confirmed: Boolean(u.email_confirmed_at) }}
            viewerRole={access.role}
            isSelf={isSelf}
          />
          <NotesPanel userId={u.id} notes={notesRes.data ?? []} available={notesRes.error !== "setup"} />
          {isSuper && access.controlCenter && (
            <SuperPanel userId={u.id} fullName={u.full_name ?? ""} institution={u.institution ?? ""} sessions={sessionsRes.data} isSelf={isSelf} />
          )}
        </div>
      </div>
    </>
  );
}
