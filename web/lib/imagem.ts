import type { Box } from "./api";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não consegui abrir essa imagem."));
    img.src = src;
  });
}

/** O recorte do objeto com 10% de margem (como o classificador recorta), em JPEG e como miniatura. */
export async function cropBox(img: HTMLImageElement, box: Box, pad = 0.1): Promise<{ blob: Blob; url: string }> {
  const w = img.naturalWidth, h = img.naturalHeight;
  const dx = (box.x2 - box.x1) * pad, dy = (box.y2 - box.y1) * pad;
  const x1 = Math.max(0, Math.floor(box.x1 - dx)), y1 = Math.max(0, Math.floor(box.y1 - dy));
  const x2 = Math.min(w, Math.ceil(box.x2 + dx)), y2 = Math.min(h, Math.ceil(box.y2 + dy));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, x2 - x1);
  canvas.height = Math.max(1, y2 - y1);
  canvas.getContext("2d")!.drawImage(img, x1, y1, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.92));
  return { blob, url: URL.createObjectURL(blob) };
}

/** Um quadro do vídeo da câmera em JPEG. */
export function frameToBlob(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  return new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.92));
}
