/*
 * AULORA Lab — execução segura do código do estudante NO BROWSER (nunca no servidor).
 *
 * O código corre num <iframe sandbox="allow-scripts"> SEM allow-same-origin: origem opaca,
 * sem acesso a cookies, sessão, localStorage ou à página da AULORA. A única saída é
 * postMessage (consola, erros e resultados dos testes), que a página valida pela origem do iframe.
 * Os ciclos ganham uma proteção de tempo para um "while (true)" não bloquear o separador.
 */

export const LOOP_LIMIT_MS = 2000;
export const MSG_TAG = "aulora-lab";

export type LabTest = { label: string; expr: string; expected: unknown };

export type SandboxMessage =
  | { tag: typeof MSG_TAG; run: string; type: "log" | "warn" | "error" | "info"; text: string }
  | { tag: typeof MSG_TAG; run: string; type: "test"; index: number; pass: boolean; got: string }
  | { tag: typeof MSG_TAG; run: string; type: "done" };

/** Salta uma string/template/comentário a partir de `i`; devolve o índice seguinte, ou -1 se não for nenhum. */
function skipLiteral(code: string, i: number): number {
  const c = code[i];
  if (c === "/" && code[i + 1] === "/") {
    const end = code.indexOf("\n", i);
    return end === -1 ? code.length : end;
  }
  if (c === "/" && code[i + 1] === "*") {
    const end = code.indexOf("*/", i + 2);
    return end === -1 ? code.length : end + 2;
  }
  if (c === '"' || c === "'" || c === "`") {
    let j = i + 1;
    while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
    return j + 1;
  }
  return -1;
}

/**
 * Insere `__lp();` no início do corpo de cada for/while/do com chavetas.
 * Não é um parser completo: ciclos sem chavetas ficam sem proteção (o tempo limite do iframe cobre-os).
 */
export function loopProtect(code: string): string {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const lit = skipLiteral(code, i);
    if (lit !== -1) {
      out += code.slice(i, lit);
      i = lit;
      continue;
    }
    const m = /^(for|while|do)\b/.exec(code.slice(i, i + 6));
    const prev = i > 0 ? code[i - 1] : " ";
    if (m && !/[\w$.]/.test(prev)) {
      let j = i + m[1].length;
      if (m[1] !== "do") {
        while (j < code.length && /\s/.test(code[j])) j++;
        if (code[j] !== "(") {
          out += code.slice(i, j);
          i = j;
          continue;
        }
        let depth = 0;
        for (; j < code.length; j++) {
          const l = skipLiteral(code, j);
          if (l !== -1) {
            j = l - 1;
            continue;
          }
          if (code[j] === "(") depth++;
          else if (code[j] === ")" && --depth === 0) {
            j++;
            break;
          }
        }
      }
      let k = j;
      while (k < code.length && /\s/.test(code[k])) k++;
      if (code[k] === "{") {
        out += code.slice(i, k + 1) + "__lp();";
        i = k + 1;
        continue;
      }
      out += code.slice(i, j);
      i = j;
      continue;
    }
    out += code[i];
    i++;
  }
  return out;
}

/** Evita que o código do estudante feche o <script> que o contém. */
const USER_JS_MARK = "/*__aulora_user_js__*/";
const scriptSafe = (s: string) => s.replace(/<\/script/gi, "<\\/script");
const styleSafe = (s: string) => s.replace(/<\/style/gi, "<\\/style");

/** Documento completo para o iframe: consola capturada + HTML + CSS + JS + testes. */
export function buildSrcdoc(opts: { run: string; html: string; css: string; js: string; tests?: LabTest[] }): string {
  const { run, html, css, js, tests = [] } = opts;
  const runJson = JSON.stringify(run);
  const bootstrap = `
(function(){
  var RUN=${runJson}, TAG=${JSON.stringify(MSG_TAG)};
  function fmt(v){ try { if (typeof v === "string") return v; if (v instanceof Error) return v.name + ": " + v.message; return JSON.stringify(v, null, 1) ?? String(v); } catch (e) { return String(v); } }
  function post(type, args){ parent.postMessage({ tag: TAG, run: RUN, type: type, text: Array.prototype.map.call(args, fmt).join(" ").slice(0, 2000) }, "*"); }
  ["log","info","warn","error"].forEach(function(k){ console[k] = function(){ post(k, arguments); }; });
  window.alert = function(m){ post("info", ["alert: " + fmt(m)]); };
  window.prompt = function(){ post("warn", ["prompt() não está disponível no Lab."]); return null; };
  window.confirm = function(){ post("info", ["confirm() responde sempre OK no Lab."]); return true; };
  window.onerror = function(msg, src, line){ var l = line - __OFF__; post("error", [String(msg) + (l > 0 ? " (linha " + l + " do JavaScript)" : "")]); return true; };
  window.onunhandledrejection = function(e){ post("error", ["Promise rejeitada: " + fmt(e.reason)]); };
  var t0 = Date.now();
  window.__lp = function(){ if (Date.now() - t0 > ${LOOP_LIMIT_MS}) throw new Error("O ciclo demorou mais de ${LOOP_LIMIT_MS / 1000} s — talvez seja um ciclo infinito."); };
  window.__aulora_post = function(m){ m.tag = TAG; m.run = RUN; parent.postMessage(m, "*"); };
})();`;

  const testScript = tests.length
    ? `
(function(){
  var cases = ${scriptSafe(JSON.stringify(tests.map((t) => t.expected)))};
  var fns = [${tests.map((t) => `function(){ return (${t.expr}); }`).join(",")}];
  function same(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
  fns.forEach(function(fn, i){
    var got, pass = false;
    try { got = fn(); pass = same(got, cases[i]); } catch (e) { got = e && e.message ? "Erro: " + e.message : String(e); }
    var shown; try { shown = JSON.stringify(got); } catch (e) { shown = String(got); }
    window.__aulora_post({ type: "test", index: i, pass: pass, got: String(shown).slice(0, 300) });
  });
})();`
    : "";

  const doc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script>${bootstrap}</script>
<style>body{font-family:system-ui,sans-serif;margin:12px;color:#0B1B3F}${styleSafe(css)}</style></head>
<body>${html}
<script>${USER_JS_MARK}
${scriptSafe(loopProtect(js))}
</script>
<script>${testScript}
window.__aulora_post({ type: "done" });
</script>
</body></html>`;
  // Linha onde começa o JavaScript do estudante (para os erros apontarem a linha do editor).
  const marker = doc.indexOf(USER_JS_MARK);
  const offset = doc.slice(0, marker).split("\n").length;
  return doc.replace("__OFF__", String(offset)).replace(USER_JS_MARK, "");
}
