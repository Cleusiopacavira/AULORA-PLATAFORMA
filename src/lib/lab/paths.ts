import { EXERCISES, type Level } from "./exercises";
import { LOGIC_CHALLENGES } from "./logic";
import { ALGORITHMS, type AlgorithmId } from "./algorithms";

/*
 * Percursos de aprendizagem: cada passo é uma prática REAL do Lab (exercício com testes,
 * desafio de circuito verificado ou algoritmo visto até ao fim). O progresso vem do lab_progress.
 */

export type PathStep = { item: string; title: string; kind: "Exercício" | "Desafio" | "Visualização"; href: string };
export type PathLevel = { level: Level; title: string; text: string; steps: PathStep[] };

const prog = (id: string): PathStep => {
  const ex = EXERCISES.find((e) => e.id === id)!;
  return { item: `prog:${id}`, title: ex.title, kind: "Exercício", href: `/dashboard/lab/programming?ex=${id}` };
};
const logic = (id: string): PathStep => {
  const ch = LOGIC_CHALLENGES.find((c) => c.id === id)!;
  return { item: `logic:${id}`, title: ch.title, kind: "Desafio", href: "/dashboard/lab/logic" };
};
const algo = (id: AlgorithmId): PathStep => ({ item: `algo:${id}`, title: ALGORITHMS[id].name, kind: "Visualização", href: "/dashboard/lab/algorithms" });

export const PATHS: PathLevel[] = [
  {
    level: "iniciante",
    title: "Iniciante — primeiros passos",
    text: "Estrutura de uma página, estilos, funções simples e as portas lógicas básicas.",
    steps: [prog("html-titulo"), prog("css-cartao"), prog("js-soma"), prog("js-media"), logic("nand-not"), algo("linear")],
  },
  {
    level: "intermedio",
    title: "Intermédio — decisões e interação",
    text: "Condições, ciclos sobre texto, eventos no DOM, circuitos combinados e ordenação.",
    steps: [prog("js-aprovado"), prog("js-contar-vogais"), prog("js-dom-contador"), logic("nand-and"), logic("xor-basicas"), algo("bubble"), algo("binary")],
  },
  {
    level: "avancado",
    title: "Avançado — eficiência e estruturas",
    text: "Complexidade, pilhas, circuitos de 3 entradas e algoritmos de ordenação comparados.",
    steps: [prog("js-fibonacci"), prog("js-pilha"), logic("maioria"), algo("selection"), algo("insertion")],
  },
];

export const ALL_PATH_ITEMS = PATHS.flatMap((p) => p.steps.map((s) => s.item));
