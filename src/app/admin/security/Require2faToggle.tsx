"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setRequire2fa } from "../actions";

export function Require2faToggle({ initial, canEdit, reason }: { initial: boolean; canEdit: boolean; reason: string }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (!canEdit || busy) return;
    setBusy(true);
    setError("");
    const r = await setRequire2fa(!on);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOn(!on);
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Obrigar 2FA"
          disabled={!canEdit || busy}
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${on ? "bg-eletrico" : "bg-slate-300"}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
        <span className="font-medium text-noite">{on ? "Obrigatório para todos os admins" : "Opcional"}</span>
      </div>
      {reason && <p className="mt-2 text-xs text-amber-700">{reason}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
