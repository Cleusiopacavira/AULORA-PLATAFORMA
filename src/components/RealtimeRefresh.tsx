"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Atualização em tempo real: quando a equipa muda as definições (manutenção, módulos, avisos),
 * ou publica um anúncio, a página volta a carregar os dados do servidor
 * sozinha — sem o estudante recarregar. Usa o Supabase Realtime (SQL 19) e obedece ao RLS:
 * cada pessoa só recebe o que já podia ler.
 */
export function RealtimeRefresh({ tables = ["app_settings", "announcements"] }: { tables?: string[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = tables.join(",");

  useEffect(() => {
    const refresh = () => {
      // Junta várias alterações seguidas (ex.: "Guardar" grava várias definições) num só refresh.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 400);
    };
    let channel = supabase.channel(`aulora-live-${Math.random().toString(36).slice(2)}`);
    for (const table of key.split(",")) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe();
    // Ao voltar à app depois de algum tempo, apanha o que mudou enquanto estava em segundo plano.
    let hiddenAt = 0;
    const onVisible = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, router, key]);

  return null;
}
