import type { SourceData } from "@/app/dashboard/research/SourceForm";
import type { WorkspaceProject, WorkspaceSection } from "@/app/dashboard/research/[id]/Workspace";

/* Trabalho de exemplo — SÓ para o modo de pré-visualização em desenvolvimento (nada é gravado). */

export const DEMO_PROJECT: WorkspaceProject = {
  id: "00000000-0000-4000-8000-00000000d001",
  title: "O uso do telemóvel no estudo de estudantes universitários em Luanda",
  kind: "trabalho",
  subject_id: null,
  citation_style: "abnt",
  status: "em_curso",
  due_date: null,
  theme: "Tecnologia móvel e hábitos de estudo no ensino superior.",
  problem: "",
  question: "De que forma o uso do telemóvel influencia o tempo e a qualidade do estudo dos estudantes universitários em Luanda?",
  objectives: "",
  hypotheses: "",
  justification: "",
  methodology: "",
  guidelines: "Trabalho individual de 10 a 15 páginas, norma ABNT. Deve incluir revisão da literatura e um inquérito a estudantes.",
  institution: "Universidade Exemplo",
  course: "Ciências da Educação",
  advisor: "",
  city: "Luanda",
};

export const DEMO_SECTIONS: WorkspaceSection[] = [
  { id: "00000000-0000-4000-8000-00000000d101", title: "Introdução", content: "## Contexto\nEste é um texto de exemplo para a pré-visualização.\n\n- Primeiro ponto\n- Segundo ponto" },
  { id: "00000000-0000-4000-8000-00000000d102", title: "Revisão da literatura", content: "" },
  { id: "00000000-0000-4000-8000-00000000d103", title: "Metodologia", content: "" },
  { id: "00000000-0000-4000-8000-00000000d104", title: "Conclusão", content: "" },
];

/** Fonte fictícia, claramente marcada como exemplo (não é uma referência real). */
export const DEMO_SOURCES: SourceData[] = [
  {
    id: "00000000-0000-4000-8000-00000000d201",
    type: "livro",
    title: "Exemplo de livro (fonte fictícia de demonstração)",
    authors: [{ family: "Exemplo", given: "Autor" }],
    year: 2024,
    publisher: "Editora Exemplo",
    city: "Luanda",
    notes: null,
    material_id: null,
  },
];
