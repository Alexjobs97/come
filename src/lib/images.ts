/** Ridimensiona e comprime una foto: i dati restano piccoli e sincronizzano veloci. Restituisce un data URL JPEG. */
export async function fileToJpeg(file: Blob, maxSide = 1280, quality = 0.82): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return blobToDataUrl(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return canvas.toDataURL("image/jpeg", quality);
}

export const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Prova a scaricare una foto da un indirizzo web (spesso il sito lo vieta: in quel caso restituisce null). */
export async function imageUrlToJpeg(url: string): Promise<string | null> {
  const tries = [url, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`];
  for (const u of tries) {
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 10000);
      const res = await fetch(u, { signal: c.signal });
      clearTimeout(t);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/") || blob.size > 8_000_000) continue;
      return await fileToJpeg(blob, 1280, 0.8);
    } catch { /* prossimo */ }
  }
  return null;
}
