"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setPermissions } from "@/app/admin/actions";
import { useAdminFeedback } from "@/components/admin/feedback";
import { Badge } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { ADMIN_AREAS, AREA_LABEL, ROLE_LABEL, type AdminArea, type AdminRole } from "@/lib/admin/types";

export type StaffMember = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: AdminRole;
  permissions: AdminArea[] | null;
  last_sign_in_at: string | null;
  has_2fa: boolean;
  sessions: number;
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-PT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Nunca");

export function StaffManager({ staff, canEdit, myEmail }: { staff: StaffMember[]; canEdit: boolean; myEmail: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-400">
          <tr>
            <th scope="col" className="px-5 py-3 font-semibold">Pessoa</th>
            <th scope="col" className="px-3 py-3 font-semibold">Papel</th>
            <th scope="col" className="px-3 py-3 font-semibold">Áreas</th>
            <th scope="col" className="px-3 py-3 font-semibold">2FA</th>
            <th scope="col" className="px-3 py-3 font-semibold">Sessões</th>
            <th scope="col" className="px-3 py-3 font-semibold">Último acesso</th>
            <th scope="col" className="px-5 py-3"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {staff.map((s) => (
            <Row key={s.user_id} s={s} canEdit={canEdit && s.role === "admin"} editing={editing === s.user_id} onEdit={(v) => setEditing(v ? s.user_id : null)} self={s.email === myEmail} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ s, canEdit, editing, onEdit, self }: { s: StaffMember; canEdit: boolean; editing: boolean; onEdit: (v: boolean) => void; self: boolean }) {
  const { critical, toast } = useAdminFeedback();
  const [all, setAll] = useState(s.permissions === null);
  const [areas, setAreas] = useState<AdminArea[]>(s.permissions ?? ADMIN_AREAS);
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const r = await critical(() => setPermissions(s.user_id, all ? null : areas));
      if (r.ok) {
        toast("Áreas atualizadas (registado na auditoria).");
        onEdit(false);
      } else toast(r.error, "error");
    });
  }

  const effective = s.role === "super_admin" ? "Todas (autoridade máxima)" : s.role === "support" ? AREA_LABEL.support : s.permissions === null ? "Todas as áreas de admin" : s.permissions.length ? s.permissions.map((a) => AREA_LABEL[a]).join(", ") : "Nenhuma";

  return (
    <>
      <tr className="align-top">
        <td className="px-5 py-3">
          <Link href={`/admin/users/${s.user_id}`} className="font-medium hover:text-eletrico">
            {s.full_name || s.email}
          </Link>
          <span className="block text-xs text-slate-500">
            {s.email}
            {self && " · tu"}
          </span>
        </td>
        <td className="px-3 py-3">
          <Badge tone={s.role === "super_admin" ? "dark" : s.role === "admin" ? "blue" : "neutral"}>{ROLE_LABEL[s.role]}</Badge>
        </td>
        <td className="max-w-[260px] px-3 py-3 text-xs text-slate-600">{effective}</td>
        <td className="px-3 py-3">{s.has_2fa ? <Badge tone="green">Ativo</Badge> : <Badge tone={s.role === "super_admin" ? "red" : "amber"}>Sem 2FA</Badge>}</td>
        <td className="px-3 py-3 tabular-nums text-slate-600">{s.sessions}</td>
        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{fmt(s.last_sign_in_at)}</td>
        <td className="px-5 py-3 text-right">
          {canEdit && (
            <button onClick={() => onEdit(!editing)} className="inline-flex items-center gap-1 text-xs font-semibold text-eletrico hover:underline">
              <Icon name="pencil" size={13} /> Áreas
            </button>
          )}
        </td>
      </tr>
      {editing && (
        <tr>
          <td colSpan={7} className="bg-nevoa/60 px-5 py-4">
            <fieldset>
              <legend className="text-sm font-semibold">Áreas de {s.email}</legend>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-eletrico" />
                Todas as áreas de admin (as futuras também)
              </label>
              {!all && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {ADMIN_AREAS.map((a) => (
                    <label key={a} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-slate-200">
                      <input
                        type="checkbox"
                        checked={areas.includes(a)}
                        onChange={(e) => setAreas((cur) => (e.target.checked ? [...cur, a] : cur.filter((x) => x !== a)))}
                        className="h-4 w-4 accent-eletrico"
                      />
                      {AREA_LABEL[a]}
                    </label>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-slate-500">Papéis, definições, apagar contas e sessões são sempre só do super admin. A base de dados verifica cada área em cada pedido.</p>
              <div className="mt-3 flex gap-2">
                <button onClick={save} disabled={pending} className="h-9 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-50">
                  {pending ? "A guardar…" : "Guardar áreas"}
                </button>
                <button onClick={() => onEdit(false)} className="h-9 rounded-xl px-3 text-sm text-slate-600 hover:bg-white">
                  Cancelar
                </button>
              </div>
            </fieldset>
          </td>
        </tr>
      )}
    </>
  );
}
