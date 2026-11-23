"use client";

import { useEffect, useRef, useState } from "react";
import { frameToBlob } from "@/lib/imagem";

/** A câmera do aparelho ao vivo; "Tirar foto" entrega o quadro atual. */
export default function Camera({ onShot }: { onShot: (photo: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | undefined;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } })
      .then((s) => {
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setError("Não consegui abrir a câmera. Permita o acesso no navegador ou envie uma foto."));
    if (!navigator.mediaDevices) setError("Este navegador não dá acesso à câmera. Envie uma foto.");
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  if (error) return <p className="error">{error}</p>;
  return (
    <div className="grid">
      <video ref={video} autoPlay playsInline muted />
      <button className="btn btn-primary" onClick={async () => video.current && onShot(await frameToBlob(video.current))}>
        Tirar foto
      </button>
    </div>
  );
}
