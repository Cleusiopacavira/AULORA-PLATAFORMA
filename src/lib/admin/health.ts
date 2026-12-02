import "server-only";
import { createClient } from "@/lib/supabase/server";
import { readSupabaseEnv } from "@/lib/supabase/env";
import { getAiProviders, providerKeys } from "@/lib/ai/config";
import { activeBackend } from "@/lib/mochila/storage";
import { getAppSettings } from "@/lib/settings";
import type { Health } from "@/components/admin/ui";

/*
 * Estado dos serviços — verificações REAIS, feitas agora, a partir do servidor:
 * pedidos às APIs do Supabase com tempo medido, e o registo de pedidos da AI da última hora.
 * Nada aqui é um indicador fixo. Sem chaves secretas na resposta.
 */

export type ServiceCheck = { key: string; name: string; status: Health; detail: string; ms?: number };

const TIMEOUT = 4000;
const SLOW = 1500;

async function timed<T>(fn: () => Promise<T>): Promise<{ ms: number; value?: T; error?: unknown }> {
  const t0 = performance.now();
  try {
    const value = await fn();
    return { ms: Math.round(performance.now() - t0), value };
  } catch (error) {
    return { ms: Math.round(performance.now() - t0), error };
  }
}

export async function checkServices(): Promise<ServiceCheck[]> {
  const env = readSupabaseEnv();
  const supabase = await createClient();
  const settings = await getAppSettings();

  const [db, auth, storage, ai] = await Promise.all([
    // Base de dados: leitura simples com o cliente do admin (passa pelo RLS).
    timed(async () => {
      const { error } = await supabase.from("app_settings").select("key").limit(1);
      if (error) throw error;
    }),
    // Autenticação: endpoint de saúde do Supabase Auth.
    timed(async () => {
      if (!env) throw new Error("sem configuração");
      const r = await fetch(`${env.url}/auth/v1/health`, { headers: { apikey: env.key }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    }),
    // Armazenamento: a API do Storage responde (a lista pode vir vazia por causa das permissões).
    timed(async () => {
      const { error } = await supabase.storage.listBuckets();
      if (error && /5\d\d|fetch|network|timeout/i.test(`${(error as { status?: number }).status ?? ""} ${error.message}`)) throw error;
    }),
    // AI: pedidos reais da última hora (registo do SQL 15).
    timed(async () => {
      const { data, error } = await supabase.rpc("admin_ai_health", { p_hours: 1 });
      if (error) throw error;
      return (data ?? []) as { total: number; failed: number }[];
    }),
  ]);

  const net = (r: { ms: number; error?: unknown }): Health => (r.error ? "down" : r.ms > SLOW ? "degraded" : "ok");
  const checks: ServiceCheck[] = [
    { key: "db", name: "Base de dados", status: net(db), ms: db.ms, detail: db.error ? "Sem resposta à leitura de teste." : `Leitura de teste em ${db.ms} ms.` },
    { key: "auth", name: "Autenticação", status: net(auth), ms: auth.ms, detail: auth.error ? `O Supabase Auth não respondeu (${String((auth.error as Error).message ?? auth.error)}).` : `Supabase Auth respondeu em ${auth.ms} ms.` },
    {
      key: "storage",
      name: "Armazenamento",
      status: net(storage),
      ms: storage.ms,
      detail: storage.error ? "A API do Storage não respondeu." : `Supabase Storage respondeu em ${storage.ms} ms${activeBackend() === "s3" ? " · ficheiros novos vão para o armazenamento externo (S3)" : ""}.`,
    },
  ];

  // Motor de AI: fornecedores com chave + taxa de falhas da última hora.
  const configured = getAiProviders(settings.aiChain.text).length;
  const keys = Object.values(providerKeys()).filter(Boolean).length;
  if (!configured) {
    checks.push({ key: "ai", name: "Motor AULORA AI", status: "down", detail: "Nenhum fornecedor de AI tem chave configurada." });
  } else if (ai.error) {
    checks.push({ key: "ai", name: "Motor AULORA AI", status: "off", detail: `${keys} fornecedor(es) com chave. Sem registo de pedidos (SQL 15).` });
  } else {
    const rows = ai.value ?? [];
    const total = rows.reduce((n, r) => n + Number(r.total), 0);
    const failed = rows.reduce((n, r) => n + Number(r.failed), 0);
    const rate = total ? failed / total : 0;
    checks.push({
      key: "ai",
      name: "Motor AULORA AI",
      status: !settings.modules.ai ? "off" : total === 0 ? "ok" : rate >= 0.5 ? "down" : rate >= 0.2 ? "degraded" : "ok",
      detail: !settings.modules.ai
        ? "Desligado nas Definições."
        : total === 0
          ? `${configured} modelo(s) na cadeia · sem pedidos na última hora.`
          : `${total} pedido(s) na última hora, ${failed} falha(s) · ${configured} modelo(s) na cadeia.`,
    });
  }

  // Notificações push: só se verifica a configuração (enviar um push de teste teria efeitos).
  const vapid = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
  checks.push({ key: "push", name: "Notificações push (configuração)", status: vapid ? "ok" : "off", detail: vapid ? "Chaves VAPID configuradas no servidor." : "Chaves VAPID em falta." });

  return checks;
}
