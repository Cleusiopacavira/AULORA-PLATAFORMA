import type { LabTest } from "./sandbox";

/*
 * Exercícios do Programming Lab. Os testes correm DENTRO do iframe isolado, depois do código
 * do estudante. As expressões dos testes são escritas aqui (código nosso, nunca do utilizador).
 */

export type Level = "iniciante" | "intermedio" | "avancado";
export const LEVEL_LABEL: Record<Level, string> = { iniciante: "Iniciante", intermedio: "Intermédio", avancado: "Avançado" };

export type Files = { html: string; css: string; js: string; python: string };
export type Lang = keyof Files;
export const LANG_LABEL: Record<Lang, string> = { html: "HTML", css: "CSS", js: "JavaScript", python: "Python" };

export type Exercise = {
  id: string;
  level: Level;
  track: "web" | "js";
  title: string;
  task: string;
  hint: string;
  /** Separador aberto ao começar. */
  focus: Lang;
  starter: Partial<Files>;
  tests: LabTest[];
};

export const EXERCISES: Exercise[] = [
  {
    id: "html-titulo",
    level: "iniciante",
    track: "web",
    title: "O teu primeiro título",
    task: "Cria um título <h1> com o texto «Olá, AULORA» e um parágrafo <p> por baixo com o teu curso.",
    hint: "As etiquetas abrem e fecham: <h1>…</h1>.",
    focus: "html",
    starter: { html: "<!-- Escreve aqui o teu HTML -->\n" },
    tests: [
      { label: "Existe um <h1>", expr: `!!document.querySelector("h1")`, expected: true },
      { label: "O <h1> diz «Olá, AULORA»", expr: `(document.querySelector("h1")||{}).textContent && document.querySelector("h1").textContent.trim()`, expected: "Olá, AULORA" },
      { label: "Existe um parágrafo com texto", expr: `!!(document.querySelector("p") && document.querySelector("p").textContent.trim().length > 0)`, expected: true },
    ],
  },
  {
    id: "css-cartao",
    level: "iniciante",
    track: "web",
    title: "Um cartão com estilo",
    task: "Dá ao elemento .cartao um fundo azul (#2F6BFF), texto branco e cantos arredondados (border-radius de pelo menos 8px).",
    hint: "background-color, color e border-radius.",
    focus: "css",
    starter: { html: '<div class="cartao">Disciplina: Programação I</div>\n', css: ".cartao {\n  padding: 16px;\n}\n" },
    tests: [
      { label: "Fundo #2F6BFF", expr: `getComputedStyle(document.querySelector(".cartao")).backgroundColor`, expected: "rgb(47, 107, 255)" },
      { label: "Texto branco", expr: `getComputedStyle(document.querySelector(".cartao")).color`, expected: "rgb(255, 255, 255)" },
      { label: "Cantos arredondados ≥ 8px", expr: `parseFloat(getComputedStyle(document.querySelector(".cartao")).borderTopLeftRadius) >= 8`, expected: true },
    ],
  },
  {
    id: "js-soma",
    level: "iniciante",
    track: "js",
    title: "Função soma",
    task: "Escreve uma função soma(a, b) que devolve a soma dos dois números.",
    hint: "function soma(a, b) { return … }",
    focus: "js",
    starter: { js: "function soma(a, b) {\n  // o teu código\n}\n\nconsole.log(soma(2, 3));\n" },
    tests: [
      { label: "soma(2, 3) = 5", expr: "soma(2, 3)", expected: 5 },
      { label: "soma(-4, 10) = 6", expr: "soma(-4, 10)", expected: 6 },
      { label: "soma(0.5, 0.25) = 0.75", expr: "soma(0.5, 0.25)", expected: 0.75 },
    ],
  },
  {
    id: "js-media",
    level: "iniciante",
    track: "js",
    title: "Média das notas",
    task: "Escreve media(notas) que recebe uma lista de notas (0 a 20) e devolve a média. Lista vazia devolve 0.",
    hint: "Soma tudo com um ciclo (ou reduce) e divide pelo número de notas.",
    focus: "js",
    starter: { js: "function media(notas) {\n  // o teu código\n}\n\nconsole.log(media([12, 15, 18]));\n" },
    tests: [
      { label: "media([12, 15, 18]) = 15", expr: "media([12, 15, 18])", expected: 15 },
      { label: "media([10]) = 10", expr: "media([10])", expected: 10 },
      { label: "media([]) = 0", expr: "media([])", expected: 0 },
    ],
  },
  {
    id: "js-aprovado",
    level: "intermedio",
    track: "js",
    title: "Aprovado, exame ou reprovado",
    task: "Escreve situacao(nota): «aprovado» se nota ≥ 10, «exame» se 7 ≤ nota < 10 e «reprovado» abaixo de 7.",
    hint: "if / else if / else — atenção às fronteiras 10 e 7.",
    focus: "js",
    starter: { js: "function situacao(nota) {\n  // o teu código\n}\n" },
    tests: [
      { label: "situacao(14) = aprovado", expr: "situacao(14)", expected: "aprovado" },
      { label: "situacao(10) = aprovado", expr: "situacao(10)", expected: "aprovado" },
      { label: "situacao(7) = exame", expr: "situacao(7)", expected: "exame" },
      { label: "situacao(6.9) = reprovado", expr: "situacao(6.9)", expected: "reprovado" },
    ],
  },
  {
    id: "js-contar-vogais",
    level: "intermedio",
    track: "js",
    title: "Contar vogais",
    task: "Escreve vogais(texto) que conta as vogais (a, e, i, o, u, maiúsculas ou minúsculas, sem acentos).",
    hint: "Percorre o texto letra a letra e usa toLowerCase() e includes().",
    focus: "js",
    starter: { js: "function vogais(texto) {\n  // o teu código\n}\n" },
    tests: [
      { label: "vogais(\"Luanda\") = 3", expr: `vogais("Luanda")`, expected: 3 },
      { label: "vogais(\"AULORA\") = 4", expr: `vogais("AULORA")`, expected: 4 },
      { label: "vogais(\"xyz\") = 0", expr: `vogais("xyz")`, expected: 0 },
    ],
  },
  {
    id: "js-dom-contador",
    level: "intermedio",
    track: "web",
    title: "Botão contador",
    task: "Quando se clica no botão #mais, o número dentro de #valor aumenta 1 (começa em 0).",
    hint: "addEventListener('click', …) e textContent.",
    focus: "js",
    starter: { html: '<button id="mais">+1</button>\n<span id="valor">0</span>\n', js: "const botao = document.getElementById('mais');\n// o teu código\n" },
    tests: [
      { label: "Começa em 0", expr: `document.getElementById("valor").textContent.trim()`, expected: "0" },
      {
        label: "3 cliques → 3",
        expr: `(function(){ var b=document.getElementById("mais"); b.click(); b.click(); b.click(); return document.getElementById("valor").textContent.trim(); })()`,
        expected: "3",
      },
    ],
  },
  {
    id: "js-fibonacci",
    level: "avancado",
    track: "js",
    title: "Fibonacci sem repetir contas",
    task: "Escreve fib(n) que devolve o n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Tem de ser rápido para n = 70.",
    hint: "A versão recursiva simples é exponencial. Usa um ciclo com duas variáveis.",
    focus: "js",
    starter: { js: "function fib(n) {\n  // o teu código\n}\n" },
    tests: [
      { label: "fib(0) = 0", expr: "fib(0)", expected: 0 },
      { label: "fib(10) = 55", expr: "fib(10)", expected: 55 },
      { label: "fib(70) = 190392490709135", expr: "fib(70)", expected: 190392490709135 },
    ],
  },
  {
    id: "js-pilha",
    level: "avancado",
    track: "js",
    title: "Parênteses equilibrados",
    task: "Escreve equilibrado(texto) que devolve true se todos os (), [] e {} abrem e fecham pela ordem certa.",
    hint: "Usa uma pilha: empilha quando abre, desempilha e compara quando fecha.",
    focus: "js",
    starter: { js: "function equilibrado(texto) {\n  // o teu código\n}\n" },
    tests: [
      { label: "\"([]{})\" → true", expr: `equilibrado("([]{})")`, expected: true },
      { label: "\"([)]\" → false", expr: `equilibrado("([)]")`, expected: false },
      { label: "\"((\" → false", expr: `equilibrado("((")`, expected: false },
      { label: "\"\" → true", expr: `equilibrado("")`, expected: true },
    ],
  },
];

export const exerciseById = (id: string | null | undefined) => EXERCISES.find((e) => e.id === id) ?? null;

export const EMPTY_FILES: Files = {
  html: "<h1>Olá, AULORA</h1>\n<p>Edita o HTML, o CSS e o JavaScript e carrega em Executar.</p>\n",
  css: "h1 {\n  color: #2F6BFF;\n}\n",
  js: "console.log('Olá do JavaScript!');\n",
  python: '# A execução de Python ainda não está disponível no AULORA Lab.\n# Podes escrever e pedir à AULORA AI para explicar o código.\n\nnome = "AULORA"\nprint(f"Olá, {nome}!")\n',
};

export function startFiles(ex: Exercise | null): Files {
  if (!ex) return { ...EMPTY_FILES };
  return { html: "", css: "", js: "", python: EMPTY_FILES.python, ...ex.starter };
}
