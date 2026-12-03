"use client";

import { useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { DeleteButton, Field, FormError, Input, Modal, PageHeader, Select, Spinner, SubjectDot, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { ACCEPT_ATTR, KIND_LABEL, MOCHILA, cleanDisplayName, fileTypeFor, formatBytes, kindOfMime, type FileKind } from "@/lib/mochila/files";
import { uploadToStorage } from "@/lib/mochila/upload-client";
import { cancelUpload, confirmUpload, deleteMaterial, materialUrl, prepareUpload, updateMaterial } from "./actions";

export type Material = {
  id: string;
  name: string;
  subject_id: string | null;
  mime_type: string;
  size_bytes: number;
  notes: string | null;
  created_at: string;
  thumb: string | null;
};
type Subject = { id: string; name: string; color: string | null };
type UploadItem = { key: string; name: string; status: "uploading" | "done" | "error"; error?: string };

const KIND_STYLE: Record<FileKind, { bg: string; fg: string; tag: string }> = {
  pdf: { bg: "bg-red-50", fg: "text-red-600", tag: "PDF" },
  image: { bg: "bg-violet-50", fg: "text-violet-600", tag: "IMG" },
  doc: { bg: "bg-aurora-50", fg: "text-eletrico", tag: "DOC" },
  slides: { bg: "bg-orange-50", fg: "text-orange-600", tag: "PPT" },
  sheet: { bg: "bg-emerald-50", fg: "text-emerald-600", tag: "XLS" },
  text: { bg: "bg-slate-100", fg: "text-slate-600", tag: "TXT" },
};
const dateFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", day: "numeric", month: "short", year: "numeric" });

export function MochilaBoard({
  materials,
  subjects,
  available,
  preview,
  quotaBytes = MOCHILA.quotaBytes,
}: {
  materials: Material[];
  subjects: Subject[];
  available: boolean;
  preview: boolean;
  quotaBytes?: number;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<string>("all"); // all | none | <subject id>
  const [query, setQuery] = useState("");
  const [uploadSubject, setUploadSubject] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const [openError, setOpenError] = useState("");
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const used = materials.reduce((s, m) => s + m.size_bytes, 0);
  const usedPct = Math.min(100, (used / quotaBytes) * 100);
  const busy = uploads.some((u) => u.status === "uploading");

  const shown = materials.filter((m) => {
    if (filter === "none" ? m.subject_id !== null : filter !== "all" && m.subject_id !== filter) return false;
    const q = query.trim().toLocaleLowerCase("pt");
    return !q || m.name.toLocaleLowerCase("pt").includes(q) || (m.notes ?? "").toLocaleLowerCase("pt").includes(q);
  });

  async function uploadOne(file: File, key: string) {
    const setItem = (patch: Partial<UploadItem>) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...patch } : u)));
    const name = cleanDisplayName(file.name);
    const type = fileTypeFor(name);
    if (!type) return setItem({ status: "error", error: "Tipo de ficheiro não aceite." });
    if (file.size > MOCHILA.maxFileBytes) return setItem({ status: "error", error: `Tem ${formatBytes(file.size)} (máx. 20 MB).` });

    const prep = await prepareUpload({ name, size: file.size, subjectId: uploadSubject || (filter !== "all" && filter !== "none" ? filter : null) });
    if (!prep.ok) return setItem({ status: "error", error: prep.error });
    try {
      await uploadToStorage(prep, file);
    } catch (e) {
      await cancelUpload(prep.id);
      return setItem({ status: "error", error: (e as Error).message });
    }
    const done = await confirmUpload(prep.id);
    setItem(done.ok ? { status: "done" } : { status: "error", error: done.error });
  }

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files).slice(0, 10);
    if (!list.length || preview || !available) return;
    const items = list.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, status: "uploading" as const }));
    setUploads((u) => [...items, ...u.filter((x) => x.status !== "done")]);
    // Um de cada vez: o limite de espaço é verificado antes de cada ficheiro.
    for (let i = 0; i < list.length; i++) {
      try {
        await uploadOne(list[i], items[i].key);
      } catch {
        setUploads((u) => u.map((x) => (x.key === items[i].key ? { ...x, status: "error", error: "Sem ligação ao servidor." } : x)));
      }
    }
    router.refresh();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
  }

  async function open(m: Material, download: boolean) {
    setOpenError("");
    if (preview) return;
    const r = await materialUrl(m.id, download);
    if (!r.ok) {
      setOpenError(r.error);
      return;
    }
    if (download) window.location.assign(r.url);
    else window.open(r.url, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <PageHeader
        title="Mochila"
        description="Os teus materiais de estudo num só lugar: PDFs, slides, fotos do quadro e documentos."
        action={
          <button type="button" onClick={() => inputRef.current?.click()} disabled={!available || preview || busy} className={buttonStyles.primary}>
            {busy ? <Spinner /> : <Icon name="plus" size={16} />} Adicionar ficheiros
          </button>
        }
      />
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!available && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">A Mochila ainda está a ser preparada. Volta mais tarde.</p>}
      {preview && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Modo de pré-visualização: ficheiros de exemplo, não é possível enviar.</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Zona de envio */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col justify-center rounded-2xl border-2 border-dashed p-6 text-center transition lg:col-span-2 ${
            dragging ? "border-eletrico bg-aurora-50" : "border-slate-300 bg-white"
          }`}
        >
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
            <Icon name="folder" size={22} />
          </span>
          <p className="mt-3 text-sm font-medium">
            Arrasta ficheiros para aqui ou{" "}
            <button type="button" onClick={() => inputRef.current?.click()} disabled={!available || preview} className="font-semibold text-eletrico hover:underline disabled:opacity-50">
              escolhe no dispositivo
            </button>
          </p>
          <p className="mt-1 text-xs text-slate-500">PDF, imagens, Word, PowerPoint, Excel e texto · até 20 MB cada</p>
          {subjects.length > 0 && (
            <div className="mx-auto mt-4 w-full max-w-xs">
              <Select aria-label="Guardar na disciplina" value={uploadSubject} onChange={(e) => setUploadSubject(e.target.value)}>
                <option value="">Guardar sem disciplina</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    Guardar em: {s.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        {/* Espaço */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
          <p className="text-sm font-medium text-slate-500">Espaço usado</p>
          <p className="mt-3 font-display text-2xl font-semibold">
            {formatBytes(used)} <span className="text-sm font-medium text-slate-400">de {formatBytes(quotaBytes)}</span>
          </p>
          <div className="mt-3 h-2 rounded-full bg-nevoa" aria-hidden>
            <div className={`h-2 rounded-full transition-all ${usedPct > 90 ? "bg-red-500" : usedPct > 70 ? "bg-amber-500" : "bg-eletrico"}`} style={{ width: `${Math.max(usedPct, used ? 2 : 0)}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {materials.length} {materials.length === 1 ? "ficheiro" : "ficheiros"}
          </p>
        </div>
      </div>

      {uploads.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.key} className="flex items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-sm ring-1 ring-slate-200/80">
              {u.status === "uploading" ? (
                <span className="text-eletrico">
                  <Spinner />
                </span>
              ) : (
                <Icon name={u.status === "done" ? "check" : "alert"} size={16} className={u.status === "done" ? "text-emerald-600" : "text-red-600"} />
              )}
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              <span className={`shrink-0 text-xs ${u.status === "error" ? "text-red-600" : "text-slate-400"}`}>
                {u.status === "uploading" ? "A enviar…" : u.status === "done" ? "Guardado" : u.error}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Filtros */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="-mx-1 flex gap-1.5 relative overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filtrar por disciplina">
          {[{ id: "all", name: "Todos" }, ...subjects, ...(materials.some((m) => !m.subject_id) && subjects.length ? [{ id: "none", name: "Sem disciplina" }] : [])].map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={filter === s.id}
              onClick={() => setFilter(s.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                filter === s.id ? "bg-noite text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-nevoa"
              }`}
            >
              {"color" in s && <SubjectDot color={s.color} />}
              {s.name}
            </button>
          ))}
        </div>
        <div className="md:w-64">
          <Input type="search" placeholder="Procurar ficheiros…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Procurar ficheiros" />
        </div>
      </div>

      <FormError>{openError}</FormError>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
            <Icon name="folder" size={22} />
          </span>
          <h2 className="mt-4 text-base font-semibold">{materials.length ? "Nada encontrado" : "A tua Mochila está vazia"}</h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-500">
            {materials.length ? "Experimenta outro filtro ou outra pesquisa." : "Guarda aqui os resumos, slides e fotos do quadro de cada disciplina."}
          </p>
        </div>
      ) : (
        <ul className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((m) => {
            const kind = kindOfMime(m.mime_type);
            const style = KIND_STYLE[kind];
            const subject = m.subject_id ? subjectMap.get(m.subject_id) : undefined;
            return (
              <li key={m.id} className="group flex min-w-0 gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200/80 transition hover:shadow-[0_12px_30px_rgba(11,27,63,0.08)]">
                <button
                  type="button"
                  onClick={() => open(m, false)}
                  aria-label={`Abrir ${m.name}`}
                  className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl ${style.bg} ${style.fg}`}
                >
                  {m.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold tracking-wide">{style.tag}</span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => open(m, false)} className="block w-full truncate text-left text-sm font-semibold hover:text-eletrico" title={m.name}>
                    {m.name}
                  </button>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                    {subject && (
                      <span className="inline-flex items-center gap-1">
                        <SubjectDot color={subject.color} /> {subject.name} ·
                      </span>
                    )}
                    {KIND_LABEL[kind]} · {formatBytes(m.size_bytes)}
                  </p>
                  {m.notes && <p className="mt-1 line-clamp-1 text-xs text-slate-400">{m.notes}</p>}
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">{dateFmt.format(new Date(m.created_at))}</span>
                    <span className="flex gap-0.5">
                      <button type="button" onClick={() => open(m, true)} aria-label="Descarregar" title="Descarregar" className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa hover:text-noite">
                        <Icon name="download" size={14} />
                      </button>
                      <button type="button" onClick={() => setEditing(m)} disabled={preview} aria-label="Editar" title="Editar" className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa hover:text-noite">
                        <Icon name="pencil" size={14} />
                      </button>
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && <EditModal material={editing} subjects={subjects} onClose={() => setEditing(null)} />}
    </>
  );
}

function EditModal({ material, subjects, onClose }: { material: Material; subjects: Subject[]; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(material.name);
  const [subjectId, setSubjectId] = useState(material.subject_id ?? "");
  const [notes, setNotes] = useState(material.notes ?? "");
  const save = useAction();
  const del = useAction();
  const done = () => {
    onClose();
    router.refresh();
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    save.run(() => updateMaterial({ id: material.id, name, subjectId: subjectId || null, notes }), done);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar ficheiro"
      footer={
        <>
          <DeleteButton pending={del.pending} label="Apagar ficheiro" onConfirm={() => del.run(() => deleteMaterial(material.id), done)} />
          <button type="button" onClick={onClose} className={buttonStyles.ghost}>
            Cancelar
          </button>
          <button type="submit" form="material-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />} Guardar
          </button>
        </>
      }
    >
      <form id="material-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || del.error}</FormError>
        <Field label="Nome" htmlFor="mat-name">
          <Input id="mat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MOCHILA.maxNameChars} />
        </Field>
        <Field label="Disciplina" htmlFor="mat-subject">
          <Select id="mat-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Sem disciplina</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notas (opcional)" htmlFor="mat-notes">
          <Textarea id="mat-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} placeholder="Ex.: capítulos 3 e 4, para o teste" />
        </Field>
      </form>
    </Modal>
  );
}
