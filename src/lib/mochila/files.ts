/* Mochila — tipos de ficheiro aceites, limites e utilitários (usados no browser e no servidor). */

export const MOCHILA = {
  bucket: "mochila",
  maxFileBytes: 20 * 1024 * 1024,
  /** Espaço por estudante. */
  quotaBytes: 100 * 1024 * 1024,
  maxNameChars: 200,
} as const;

export type FileKind = "pdf" | "image" | "doc" | "slides" | "sheet" | "text";

/** Extensão → tipo MIME aceite (o mesmo que o bucket permite) e categoria. */
const TYPES: Record<string, { mime: string; kind: FileKind }> = {
  pdf: { mime: "application/pdf", kind: "pdf" },
  png: { mime: "image/png", kind: "image" },
  jpg: { mime: "image/jpeg", kind: "image" },
  jpeg: { mime: "image/jpeg", kind: "image" },
  webp: { mime: "image/webp", kind: "image" },
  heic: { mime: "image/heic", kind: "image" },
  heif: { mime: "image/heif", kind: "image" },
  txt: { mime: "text/plain", kind: "text" },
  md: { mime: "text/markdown", kind: "text" },
  csv: { mime: "text/csv", kind: "sheet" },
  doc: { mime: "application/msword", kind: "doc" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "doc" },
  odt: { mime: "application/vnd.oasis.opendocument.text", kind: "doc" },
  ppt: { mime: "application/vnd.ms-powerpoint", kind: "slides" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "slides" },
  odp: { mime: "application/vnd.oasis.opendocument.presentation", kind: "slides" },
  xls: { mime: "application/vnd.ms-excel", kind: "sheet" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "sheet" },
  ods: { mime: "application/vnd.oasis.opendocument.spreadsheet", kind: "sheet" },
};

export const ACCEPT_ATTR = Object.keys(TYPES).map((e) => `.${e}`).join(",");

export const KIND_LABEL: Record<FileKind, string> = {
  pdf: "PDF",
  image: "Imagem",
  doc: "Documento",
  slides: "Apresentação",
  sheet: "Folha de cálculo",
  text: "Texto",
};

export function extensionOf(name: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
}

/** Tipo aceite para um nome de ficheiro (pela extensão), ou null. */
export function fileTypeFor(name: string): { mime: string; kind: FileKind } | null {
  return TYPES[extensionOf(name)] ?? null;
}

export function kindOfMime(mime: string): FileKind {
  return Object.values(TYPES).find((t) => t.mime === mime)?.kind ?? "doc";
}

/** Nome mostrado: sem caminhos nem caracteres de controlo, com no máximo 200 caracteres (mantém a extensão). */
export function cleanDisplayName(raw: string): string {
  const base = String(raw ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= MOCHILA.maxNameChars) return cleaned;
  const ext = extensionOf(cleaned);
  return cleaned.slice(0, MOCHILA.maxNameChars - ext.length - 2) + "…" + (ext ? `.${ext}` : "");
}

/** Parte segura para o caminho no Storage: só a-z, 0-9, "-" (sem acentos), com a extensão. */
export function storageSlug(name: string): string {
  const ext = extensionOf(name);
  const stem = name
    .replace(/\.[^.]*$/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${stem || "ficheiro"}${ext ? `.${ext}` : ""}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1).replace(".", ",") : Math.round(mb)} MB`;
}
