import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";

// Interface e texto corrido
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Marca e títulos
const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "AULORA — Domina o teu tempo. Molda o teu futuro.",
    template: "%s | AULORA",
  },
  description:
    "AULORA é a plataforma de produtividade e gestão académica para estudantes universitários: organiza estudos, tarefas, objetivos e desempenho num só lugar.",
  applicationName: "AULORA",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1B3F",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt" data-scroll-behavior="smooth" className={`${inter.variable} ${sora.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
