"use client";

import { createClient } from "@/lib/supabase/client";
import { MOCHILA } from "./files";

/* Envio do ficheiro do browser para o armazenamento (só para o caminho reservado pelo servidor). */
export async function uploadToStorage(path: string, file: File, contentType: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.storage.from(MOCHILA.bucket).upload(path, file, { contentType, upsert: false, cacheControl: "3600" });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("size") || msg.includes("too large")) throw new Error("O ficheiro é maior do que 20 MB.");
    if (msg.includes("mime") || msg.includes("type")) throw new Error("Este tipo de ficheiro não é aceite.");
    throw new Error("Não foi possível enviar o ficheiro. Tenta novamente.");
  }
}
