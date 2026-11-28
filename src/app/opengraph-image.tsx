import { ImageResponse } from "next/og";

/* Imagem de partilha (WhatsApp, Facebook, LinkedIn, X…), gerada no build com a identidade AULORA. */

export const alt = "AULORA — plataforma académica para estudantes universitários";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const A = "M32 0 64 67H50.6L32 27.8 13.4 67H0Z";
const SUN = "M20 67a12 12 0 0 1 24 0Z";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#0B1B3F",
          padding: "72px 80px",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        {/* Símbolo grande à direita */}
        <svg width="470" height="492" viewBox="0 0 64 67" style={{ position: "absolute", right: 60, bottom: -8 }}>
          <path d={A} fill="#13285A" />
          <path d={SUN} fill="#2F6BFF" />
        </svg>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%" }}>
          {/* Logótipo */}
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <svg width="46" height="48" viewBox="0 0 64 67">
              <path d={A} fill="#FFFFFF" />
              <path d={SUN} fill="#4D82FF" />
            </svg>
            <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: 8 }}>AULORA</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", maxWidth: 720 }}>
            <span style={{ fontSize: 26, color: "#4D82FF", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase" }}>
              Plataforma académica
            </span>
            <span style={{ marginTop: 18, fontSize: 68, fontWeight: 700, lineHeight: 1.08 }}>
              O teu semestre organizado, com direcção.
            </span>
            <span style={{ marginTop: 26, fontSize: 30, color: "#CBD5E1" }}>
              Planner · Tarefas · Notas · AULORA AI
            </span>
          </div>
        </div>
      </div>
    ),
    size
  );
}
