"use client";

import { Icon } from "@/components/ui/Icon";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
      <Icon name="download" size={15} /> Imprimir / guardar PDF
    </button>
  );
}
