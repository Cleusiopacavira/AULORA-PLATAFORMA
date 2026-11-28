import { ImageResponse } from "next/og";

/* Ícone para iPhone/iPad ("Adicionar ao ecrã principal"), igual ao icon.svg. */

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0B1B3F",
        }}
      >
        <svg width="100" height="105" viewBox="0 0 64 67">
          <path d="M32 0 64 67H50.6L32 27.8 13.4 67H0Z" fill="#FFFFFF" />
          <path d="M20 67a12 12 0 0 1 24 0Z" fill="#4D82FF" />
        </svg>
      </div>
    ),
    size
  );
}
