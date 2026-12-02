import type { ReactNode } from "react";
import { ModuleGate } from "@/components/dashboard/ModuleGate";

/* Fica bloqueado quando o admin desliga o módulo (Painel admin → Definições). */
export default function Layout({ children }: { children: ReactNode }) {
  return <ModuleGate module="research">{children}</ModuleGate>;
}
