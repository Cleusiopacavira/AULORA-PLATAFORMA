/**
 * Remove blocos <think>…</think> de um texto que chega aos bocados (streaming).
 * Alguns modelos (ex.: famílias Qwen/DeepSeek) podem enviar o raciocínio interno no texto;
 * o estudante só deve ver a resposta. Funciona mesmo com as tags partidas entre pedaços.
 */
export function createThinkFilter(): { push: (chunk: string) => string; flush: () => string } {
  const OPEN = "<think>";
  const CLOSE = "</think>";
  let buffer = "";
  let inThink = false;

  /** Quantos caracteres no fim de `s` podem ser o início de `tag` (para esperar pelo resto). */
  const partialTail = (s: string, tag: string) => {
    for (let n = Math.min(tag.length - 1, s.length); n > 0; n--) {
      if (tag.startsWith(s.slice(-n))) return n;
    }
    return 0;
  };

  function push(chunk: string): string {
    buffer += chunk;
    let out = "";
    for (;;) {
      if (inThink) {
        const end = buffer.indexOf(CLOSE);
        if (end === -1) {
          // Guarda só o necessário para detetar um "</think>" partido.
          buffer = buffer.slice(buffer.length - partialTail(buffer, CLOSE));
          return out;
        }
        buffer = buffer.slice(end + CLOSE.length).replace(/^\s+/, "");
        inThink = false;
        continue;
      }
      const start = buffer.indexOf(OPEN);
      if (start === -1) {
        const keep = partialTail(buffer, OPEN);
        out += buffer.slice(0, buffer.length - keep);
        buffer = buffer.slice(buffer.length - keep);
        return out;
      }
      out += buffer.slice(0, start);
      buffer = buffer.slice(start + OPEN.length);
      inThink = true;
    }
  }

  function flush(): string {
    const rest = inThink ? "" : buffer;
    buffer = "";
    return rest;
  }

  return { push, flush };
}
