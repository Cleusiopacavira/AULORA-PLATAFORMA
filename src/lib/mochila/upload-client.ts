"use client";

import { createClient } from "@/lib/supabase/client";
import { MOCHILA } from "./files";

/*
 * Envio do ficheiro do browser para o armazenamento, só para o caminho reservado pelo servidor.
 *  - Com `upload` (Cloudflare R2): PUT direto para o link assinado.
 *  - Sem `upload` (Supabase Storage): SDK do Supabase com a sessão do estudante.
 */
export async function uploadToStorage(
  prep: { path: string; mime: string; upload: { url: string; headers: Record<string, string> } | null },
  file: File
): Promise<void> {
  if (prep.upload) {
    let res: Response;
    try {
      res = await fetch(prep.upload.url, { method: "PUT", headers: prep.upload.headers, body: file });
    } catch {
      throw new Error("Não foi possível enviar o ficheiro. Verifica a ligação e tenta novamente.");
    }
    if (!res.ok) throw new Error(res.status === 403 ? "O envio foi recusado. Tenta novamente." : "Não foi possível enviar o ficheiro. Tenta novamente.");
    return;
  }

  const supabase = createClient();
  const { error } = await supabase.storage.from(MOCHILA.bucket).upload(prep.path, file, { contentType: prep.mime, upsert: false, cacheControl: "3600" });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("size") || msg.includes("too large")) throw new Error("O ficheiro é maior do que 20 MB.");
    if (msg.includes("mime") || msg.includes("type")) throw new Error("Este tipo de ficheiro não é aceite.");
    throw new Error("Não foi possível enviar o ficheiro. Tenta novamente.");
  }
}
