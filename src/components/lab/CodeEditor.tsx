"use client";

import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";

export type EditorLang = "html" | "css" | "js" | "python" | "sql";

const LANGS = { html: () => html(), css: () => css(), js: () => javascript(), python: () => python(), sql: () => sql() };

const theme = EditorView.theme({
  "&": { fontSize: "13.5px", height: "100%", backgroundColor: "#fff" },
  ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.6" },
  ".cm-gutters": { backgroundColor: "#F6F8FC", border: "none", color: "#94a3b8" },
  ".cm-activeLine": { backgroundColor: "#EEF2FA80" },
  ".cm-activeLineGutter": { backgroundColor: "#EEF2FA" },
  "&.cm-focused": { outline: "none" },
});

/**
 * Editor de código (CodeMirror 6): cores, números de linha, indentação e Tab.
 * Não controlado: o texto inicial entra por `value` e cada mudança sai por `onChange`.
 * Para trocar o texto de fora (ex.: outro exercício), muda a `key` do componente.
 */
export function CodeEditor({
  value,
  lang,
  onChange,
  label,
  readOnly = false,
}: {
  value: string;
  lang: EditorLang;
  onChange?: (text: string) => void;
  label: string;
  readOnly?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  });

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          LANGS[lang](),
          theme,
          EditorState.readOnly.of(readOnly),
          EditorView.contentAttributes.of({ "aria-label": label }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) changeRef.current?.(u.state.doc.toString());
          }),
        ],
      }),
    });
    return () => view.destroy();
    // O texto inicial só é lido ao criar; trocas de texto fazem-se com uma nova `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, readOnly, label]);

  return <div ref={host} className="h-full min-h-[260px] overflow-hidden" />;
}
