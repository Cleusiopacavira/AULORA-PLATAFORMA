import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Manifesto da app (permite "Adicionar ao ecrã principal" no telemóvel). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.description,
    lang: "pt",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#EEF2FA",
    theme_color: "#0B1B3F",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
