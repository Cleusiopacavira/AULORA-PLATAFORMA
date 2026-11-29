import path from "node:path";
import type { NextConfig } from "next";
import { readS3Config } from "./src/lib/mochila/s3-config";

const isDev = process.env.NODE_ENV !== "production";

/** Origem do projeto Supabase (a única API externa que o browser chama). */
function supabaseOrigin(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
}

/*
 * Content-Security-Policy. Bloqueia scripts de outros sites, eval (em produção), iframes,
 * <object>, <base> e envios de formulários para fora. 'unsafe-inline' nos scripts é preciso
 * enquanto não houver nonces (exige páginas 100% dinâmicas); nos estilos, pelo KaTeX/Tailwind.
 */
const sb = supabaseOrigin();
/** Armazenamento da Mochila (Backblaze B2, Cloudflare R2…): envio direto e miniaturas, por links assinados. */
const s3 = readS3Config(process.env);
const s3Origin = s3 ? `https://${s3.host}` : "";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Supabase/armazenamento externo: miniaturas das imagens da Mochila (links temporários).
  `img-src 'self' data: blob:${sb ? ` ${sb}` : ""}${s3Origin ? ` ${s3Origin}` : ""}`,
  "font-src 'self' data:",
  `connect-src 'self'${sb ? ` ${sb} ${sb.replace(/^https:/, "wss:")}` : ""}${s3Origin ? ` ${s3Origin}` : ""}${isDev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    // Fixa a raiz no projeto (existe um package-lock.json perdido em C:\Users\HP).
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // "Notas" passou a "Disciplinas": o endereço antigo continua a funcionar.
  async redirects() {
    return [{ source: "/dashboard/grades", destination: "/dashboard/subjects", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Service worker das notificações: sempre a versão mais recente.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
