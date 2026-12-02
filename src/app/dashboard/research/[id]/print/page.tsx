import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getResearchProject, getSources } from "@/lib/research/queries";
import { STYLE_LABEL, formatReference, sortForStyle, type CitationStyle } from "@/lib/research/citations";
import { KIND_LABEL } from "@/lib/research/structure";
import { LAYOUT, buildDocument, type DocNode } from "@/lib/research/document";
import { DEMO_PROJECT, DEMO_SECTIONS, DEMO_SOURCES } from "@/lib/research/demo";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Imprimir trabalho · AULORA Research" };

/* Versão para imprimir / guardar como PDF, na norma do trabalho (o browser gera o PDF). */
export default async function PrintPage({ params }: PageProps<"/dashboard/research/[id]/print">) {
  await connection(); // usa a data atual (ano na capa)
  const { id } = await params;
  const user = await getCurrentUser();

  let project, sections, linked, subject: string | null = null;
  if (user.preview) {
    project = DEMO_PROJECT;
    sections = DEMO_SECTIONS;
    linked = DEMO_SOURCES;
  } else {
    const [data, { sources }, subjects] = await Promise.all([getResearchProject(id), getSources(), getSubjects()]);
    if (!data) notFound();
    project = data.project;
    sections = data.sections;
    linked = data.sourceIds.map((sid) => sources.find((s) => s.id === sid)).filter((s): s is NonNullable<typeof s> => !!s);
    subject = subjects.find((s) => s.id === data.project.subject_id)?.name ?? null;
  }
  const norm = project.citation_style;
  const L = LAYOUT[norm];
  const refs = sortForStyle(linked.map((source) => ({ source }))).map(({ source }) => formatReference(source, norm).parts);
  const nodes = buildDocument(
    norm,
    {
      title: project.title,
      kindLabel: KIND_LABEL[project.kind],
      author: user.fullName || user.displayName,
      institution: project.institution,
      course: project.course,
      subject,
      advisor: project.advisor,
      city: project.city,
      year: String(new Date().getFullYear()),
    },
    sections,
    refs
  );

  const m = L.marginsCm;
  const page: CSSProperties = { fontFamily: '"Times New Roman", Times, serif', fontSize: "12pt", lineHeight: L.line, color: "#000" };

  return (
    <>
      {/* Na impressão só aparece o trabalho (o menu da plataforma fica escondido). */}
      <style>{`
        @media print {
          @page { size: A4; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; }
          body * { visibility: hidden !important; }
          #print-root, #print-root * { visibility: visible !important; }
          #print-root { position: absolute; inset: 0 auto auto 0; width: 100%; margin: 0; padding: 0 !important; box-shadow: none !important; }
          .no-print { display: none !important; }
        }
        #print-root p { margin: 0; }
        #print-root .pb { break-before: page; }
      `}</style>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
        <p className="text-sm text-slate-600">
          Norma {STYLE_LABEL[norm]}. Na janela de impressão escolhe «Guardar como PDF».{norm === "abnt" && " O sumário sai sem números de página — para isso, usa o DOCX."}
        </p>
        <PrintButton />
      </div>
      <article id="print-root" className="mx-auto max-w-[800px] bg-white p-12 shadow-sm ring-1 ring-slate-200" style={page}>
        <Nodes nodes={nodes} norm={norm} />
      </article>
    </>
  );
}

function Nodes({ nodes, norm }: { nodes: DocNode[]; norm: CitationStyle }) {
  const L = LAYOUT[norm];
  const out: ReactNode[] = [];
  let br = false;
  const gap = (g?: number): CSSProperties | undefined => (g ? { marginTop: `${g * L.line}em` } : undefined);
  nodes.forEach((n, i) => {
    if (n.type === "break") {
      br = true;
      return;
    }
    const cls = br ? "pb" : "";
    br = false;
    switch (n.type) {
      case "center":
        out.push(
          <p key={i} className={cls} style={{ textAlign: "center", fontWeight: n.bold ? 700 : 400, ...gap(n.gap) }}>
            {n.text}
          </p>
        );
        break;
      case "nature":
        out.push(
          <p key={i} className={cls} style={{ marginLeft: "50%", lineHeight: 1.15, textAlign: "justify", ...gap(n.gap) }}>
            {n.text}
          </p>
        );
        break;
      case "heading":
        out.push(
          <p
            key={i}
            role="heading"
            aria-level={n.level}
            className={n.pageBreak || cls ? "pb" : ""}
            style={{ fontWeight: 700, textAlign: n.align, marginTop: n.level === 2 ? `${L.line}em` : 0, marginBottom: `${L.line}em` }}
          >
            {n.text}
          </p>
        );
        break;
      case "para":
        out.push(
          <p key={i} className={cls} style={{ textIndent: n.indent ? `${L.indentCm}cm` : 0, textAlign: n.align ?? (L.justify ? "justify" : "left") }}>
            {n.text}
          </p>
        );
        break;
      case "li":
        out.push(
          <p key={i} className={cls} style={{ paddingLeft: "1.25cm", textIndent: "-0.5cm", textAlign: L.justify ? "justify" : "left" }}>
            • {n.text}
          </p>
        );
        break;
      case "quote":
        out.push(
          <p
            key={i}
            className={cls}
            style={{
              marginLeft: `${L.quoteIndentCm}cm`,
              fontSize: L.quoteSmall ? "10pt" : undefined,
              lineHeight: L.quoteSmall ? 1.15 : undefined,
              marginTop: L.quoteSmall ? "1em" : 0,
              marginBottom: L.quoteSmall ? "1em" : 0,
              textAlign: "justify",
            }}
          >
            {n.text}
          </p>
        );
        break;
      case "ref":
        out.push(
          <p
            key={i}
            className={cls}
            style={{
              lineHeight: L.refLine === 1 ? 1.15 : 2,
              marginBottom: L.refHanging ? 0 : "1em",
              paddingLeft: L.refHanging ? "1.27cm" : 0,
              textIndent: L.refHanging ? "-1.27cm" : 0,
              textAlign: "left",
            }}
          >
            {n.parts.map((p, k) => (p.b ? <strong key={k}>{p.t}</strong> : p.i ? <em key={k}>{p.t}</em> : <span key={k}>{p.t}</span>))}
          </p>
        );
        break;
      case "toc":
        out.push(
          <div key={i} className={cls}>
            {n.entries.map((e, k) => (
              <p key={k} style={{ fontWeight: e.level === 1 ? 700 : 400 }}>
                {e.text}
              </p>
            ))}
          </div>
        );
        break;
    }
  });
  return <>{out}</>;
}
