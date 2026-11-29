"use client";

/**
 * Reduz a foto no browser antes de a enviar: máx. 1600 px no lado maior, JPEG ~0,82.
 * Fica tipicamente com 200–600 KB e perde os metadados (ex.: localização GPS da câmara).
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Escolhe uma imagem (foto do quadro ou do caderno).");
  if (file.size > 25 * 1024 * 1024) throw new Error("A imagem é demasiado grande (máx. 25 MB).");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Não consegui abrir esta imagem. Se for HEIC, tira a foto em JPG ou faz uma captura de ecrã.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("O teu browser não consegue preparar a foto.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  let q = quality;
  let url = canvas.toDataURL("image/jpeg", q);
  while (url.length > 2_800_000 && q > 0.45) {
    q -= 0.12;
    url = canvas.toDataURL("image/jpeg", q);
  }
  return url;
}
