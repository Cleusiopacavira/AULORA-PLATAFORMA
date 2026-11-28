const MISSING_ENV_MESSAGE =
  "Faltam as variáveis NEXT_PUBLIC_SUPABASE_URL e/ou NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
  "Copia .env.example para .env.local, preenche-as (Supabase > Project Settings > API) e reinicia o `npm run dev`.";

/** Devolve as credenciais públicas do Supabase, ou null se não estiverem definidas. */
export function readSupabaseEnv(): { url: string; key: string } | null {
  // Acesso explícito (não dinâmico) para o Next.js conseguir embutir os valores no browser.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  // Valores de exemplo do .env.example (ex.: "<publishable-key>") contam como em falta.
  const isFilled = (v: string | undefined): v is string => !!v && !v.includes("<");
  if (!isFilled(url) || !isFilled(key)) return null;
  if (!/^https?:\/\/[^\s/]+/.test(url)) return null;
  return { url, key };
}

/** Como readSupabaseEnv, mas lança um erro claro quando faltam as variáveis. */
export function getSupabaseEnv(): { url: string; key: string } {
  const env = readSupabaseEnv();
  if (!env) throw new Error(MISSING_ENV_MESSAGE);
  return env;
}

export { MISSING_ENV_MESSAGE };
