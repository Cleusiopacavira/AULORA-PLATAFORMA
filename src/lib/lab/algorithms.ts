/*
 * AULORA Lab — algoritmos passo a passo. Cada algoritmo gera a lista de passos (instantâneos)
 * que o visualizador mostra; os contadores são reais (comparações e trocas feitas).
 */

export type Step = {
  array: number[];
  /** Posições em destaque neste passo (comparadas / a verificar). */
  active: number[];
  /** Posições já na posição final (ordenação) ou descartadas (pesquisa). */
  done: number[];
  /** Encontrado (pesquisa). */
  found?: number;
  /** Intervalo ainda em jogo (pesquisa binária). */
  range?: [number, number];
  comparisons: number;
  swaps: number;
  note: string;
};

export type AlgorithmId = "linear" | "binary" | "bubble" | "selection" | "insertion";

export const ALGORITHMS: Record<AlgorithmId, { name: string; kind: "search" | "sort"; best: string; worst: string; text: string; needsSorted?: boolean }> = {
  linear: { name: "Pesquisa linear", kind: "search", best: "O(1)", worst: "O(n)", text: "Percorre a lista do início ao fim e compara cada elemento com o valor procurado." },
  binary: { name: "Pesquisa binária", kind: "search", best: "O(1)", worst: "O(log n)", needsSorted: true, text: "Numa lista ordenada, compara com o elemento do meio e descarta metade de cada vez." },
  bubble: { name: "Bubble Sort", kind: "sort", best: "O(n)", worst: "O(n²)", text: "Compara pares vizinhos e troca-os se estiverem fora de ordem; o maior “sobe” para o fim em cada passagem." },
  selection: { name: "Selection Sort", kind: "sort", best: "O(n²)", worst: "O(n²)", text: "Procura o menor elemento da parte por ordenar e coloca-o no início dessa parte." },
  insertion: { name: "Insertion Sort", kind: "sort", best: "O(n)", worst: "O(n²)", text: "Pega em cada elemento e insere-o na posição certa da parte já ordenada à esquerda." },
};

export function runAlgorithm(id: AlgorithmId, input: number[], target?: number): Step[] {
  const a = [...input];
  const steps: Step[] = [];
  let comparisons = 0;
  let swaps = 0;
  const push = (s: Omit<Step, "array" | "comparisons" | "swaps">) => steps.push({ array: [...a], comparisons, swaps, ...s });

  if (id === "linear") {
    push({ active: [], done: [], note: `Procurar ${target} do início ao fim.` });
    for (let i = 0; i < a.length; i++) {
      comparisons++;
      if (a[i] === target) {
        push({ active: [i], done: Array.from({ length: i }, (_, k) => k), found: i, note: `a[${i}] = ${a[i]} — encontrado na posição ${i}!` });
        return steps;
      }
      push({ active: [i], done: Array.from({ length: i }, (_, k) => k), note: `a[${i}] = ${a[i]} ≠ ${target}, continuar.` });
    }
    push({ active: [], done: a.map((_, k) => k), note: `${target} não está na lista.` });
    return steps;
  }

  if (id === "binary") {
    a.sort((x, y) => x - y);
    let lo = 0;
    let hi = a.length - 1;
    push({ active: [], done: [], range: [lo, hi], note: `Lista ordenada. Procurar ${target} entre as posições ${lo} e ${hi}.` });
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      comparisons++;
      const outside = a.map((_, k) => k).filter((k) => k < lo || k > hi);
      if (a[mid] === target) {
        push({ active: [mid], done: outside, range: [lo, hi], found: mid, note: `Meio a[${mid}] = ${a[mid]} — encontrado!` });
        return steps;
      }
      if (a[mid] < target!) {
        push({ active: [mid], done: outside, range: [lo, hi], note: `a[${mid}] = ${a[mid]} < ${target}: descartar a metade esquerda.` });
        lo = mid + 1;
      } else {
        push({ active: [mid], done: outside, range: [lo, hi], note: `a[${mid}] = ${a[mid]} > ${target}: descartar a metade direita.` });
        hi = mid - 1;
      }
    }
    push({ active: [], done: a.map((_, k) => k), note: `${target} não está na lista.` });
    return steps;
  }

  const n = a.length;
  if (id === "bubble") {
    push({ active: [], done: [], note: "Início: comparar vizinhos e trocar os que estão fora de ordem." });
    for (let i = 0; i < n - 1; i++) {
      let swapped = false;
      for (let j = 0; j < n - 1 - i; j++) {
        comparisons++;
        const done = Array.from({ length: i }, (_, k) => n - 1 - k);
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
          swaps++;
          swapped = true;
          push({ active: [j, j + 1], done, note: `${a[j + 1]} > ${a[j]}: trocar.` });
        } else push({ active: [j, j + 1], done, note: `${a[j]} ≤ ${a[j + 1]}: já estão em ordem.` });
      }
      if (!swapped) break;
    }
    push({ active: [], done: a.map((_, k) => k), note: "Ordenado!" });
    return steps;
  }

  if (id === "selection") {
    push({ active: [], done: [], note: "Início: procurar o menor da parte por ordenar." });
    for (let i = 0; i < n - 1; i++) {
      let min = i;
      for (let j = i + 1; j < n; j++) {
        comparisons++;
        if (a[j] < a[min]) min = j;
        push({ active: [j, min], done: Array.from({ length: i }, (_, k) => k), note: `Menor até agora: ${a[min]} (posição ${min}).` });
      }
      if (min !== i) {
        [a[i], a[min]] = [a[min], a[i]];
        swaps++;
      }
      push({ active: [i], done: Array.from({ length: i + 1 }, (_, k) => k), note: `${a[i]} fica na posição ${i}.` });
    }
    push({ active: [], done: a.map((_, k) => k), note: "Ordenado!" });
    return steps;
  }

  // insertion
  push({ active: [], done: [0], note: "O primeiro elemento já é uma parte ordenada." });
  for (let i = 1; i < n; i++) {
    let j = i;
    while (j > 0) {
      comparisons++;
      if (a[j - 1] > a[j]) {
        [a[j - 1], a[j]] = [a[j], a[j - 1]];
        swaps++;
        push({ active: [j - 1, j], done: Array.from({ length: i + 1 }, (_, k) => k).filter((k) => k !== j - 1), note: `${a[j]} > ${a[j - 1]}: deslocar para a esquerda.` });
        j--;
      } else {
        push({ active: [j - 1, j], done: Array.from({ length: i + 1 }, (_, k) => k), note: `${a[j - 1]} ≤ ${a[j]}: está no sítio certo.` });
        break;
      }
    }
  }
  push({ active: [], done: a.map((_, k) => k), note: "Ordenado!" });
  return steps;
}

/** Lista aleatória de inteiros entre 1 e 99 (para os exemplos). */
export function randomArray(n = 10, rnd = Math.random): number[] {
  return Array.from({ length: n }, () => 1 + Math.floor(rnd() * 99));
}

/** "5, 3, 8" → [5, 3, 8] (máx. 20 números entre -999 e 999). */
export function parseArray(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (!parts.length || parts.length > 20) return null;
  const nums = parts.map(Number);
  return nums.every((x) => Number.isInteger(x) && Math.abs(x) <= 999) ? nums : null;
}
