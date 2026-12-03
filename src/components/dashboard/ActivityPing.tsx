"use client";

import { useEffect } from "react";
import { pingActivity } from "@/app/dashboard/actions";

const KEY = "aulora-active-day";
/** Dia de hoje em Luanda (AAAA-MM-DD), o mesmo critério da base de dados. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());

/**
 * Conta o dia como ativo mesmo quando o estudante não recarrega a página (separador ou app
 * aberta durante dias): ao abrir e sempre que a app volta a ficar visível, no máximo uma vez por dia.
 */
export function ActivityPing() {
  useEffect(() => {
    let busy = false;
    const ping = () => {
      if (busy || document.visibilityState !== "visible") return;
      const day = today();
      try {
        if (localStorage.getItem(KEY) === day) return;
      } catch {
        /* sem armazenamento: envia na mesma (repetir no mesmo dia não faz nada) */
      }
      busy = true;
      void pingActivity()
        .then((r) => {
          if (r.ok) {
            try {
              localStorage.setItem(KEY, day);
            } catch {
              /* ignora */
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    };
    ping();
    document.addEventListener("visibilitychange", ping);
    const timer = setInterval(ping, 30 * 60_000); // muda de dia com a app aberta
    return () => {
      document.removeEventListener("visibilitychange", ping);
      clearInterval(timer);
    };
  }, []);
  return null;
}
