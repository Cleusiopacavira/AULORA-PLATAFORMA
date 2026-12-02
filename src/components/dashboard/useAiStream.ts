"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Pedido em streaming a uma rota da AULORA AI (texto simples). Atualiza no máximo ~20 vezes
 * por segundo para não bloquear o browser. `stop()` cancela; desmontar o componente também.
 */
export function useAiStream(url: string) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => () => ctrlRef.current?.abort(), []);

  const stop = useCallback(() => ctrlRef.current?.abort(), []);

  const run = useCallback(
    async (body: unknown) => {
      ctrlRef.current?.abort();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      setText("");
      setError(null);
      setBusy(true);
      try {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "A AULORA AI não conseguiu responder.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";
        let last = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          const now = performance.now();
          if (now - last > 50) {
            last = now;
            setText(acc);
          }
        }
        acc += decoder.decode();
        setText(acc);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message || "Sem ligação ao servidor.");
      } finally {
        if (ctrlRef.current === ctrl) {
          ctrlRef.current = null;
          setBusy(false);
        }
      }
    },
    [url]
  );

  const reset = useCallback(() => {
    ctrlRef.current?.abort();
    setText("");
    setError(null);
  }, []);

  return { text, busy, error, run, stop, reset };
}
