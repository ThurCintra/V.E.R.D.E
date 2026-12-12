"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Detection } from "@/lib/api";
import { LIXEIRAS, br } from "@/lib/categorias";
import { frameToBlob } from "@/lib/imagem";
import { falar } from "@/lib/voz";

const INTERVALO_MS = 2100; // a API aceita 30 fotos por minuto por aparelho: um quadro a cada ~2 s fica abaixo
const LADO_QUADRO = 640;   // o quadro vai reduzido: mais rápido e menos dados

/** Um quadro reduzido (o lado maior com até 640 px), em JPEG. */
function quadroReduzido(video: HTMLVideoElement): Promise<Blob> {
  const escala = Math.min(1, LADO_QUADRO / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * escala);
  canvas.height = Math.round(video.videoHeight * escala);
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.8));
}

const lixeira = (nome: string) => LIXEIRAS.find((l) => l.name === nome);

/** A câmera do aparelho. "Tirar foto" entrega o quadro atual para a análise completa; "Ao vivo" (melhoria 3)
 *  analisa um quadro a cada ~2 s e desenha as caixas na cor da lixeira, com a certeza mínima ajustável. */
export default function Camera({ onShot }: { onShot: (photo: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [aoVivo, setAoVivo] = useState(false);
  const [minimo, setMinimo] = useState(0.5);
  const [itens, setItens] = useState<Detection[]>([]);
  const [ms, setMs] = useState<number | null>(null);
  const [erroVivo, setErroVivo] = useState<string | null>(null);
  const minimoRef = useRef(minimo);
  minimoRef.current = minimo;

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

  // O laço ao vivo: um quadro por vez, nunca dois pedidos ao mesmo tempo
  useEffect(() => {
    if (!aoVivo) {
      setItens([]);
      const c = tela.current;
      c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      return;
    }
    let vivo = true;
    let timer: ReturnType<typeof setTimeout>;
    async function passo() {
      const v = video.current;
      const inicio = performance.now();
      if (v && v.readyState >= 2 && navigator.onLine) {
        try {
          const r = await api.detectarQuadro(await quadroReduzido(v));
          if (!vivo) return;
          setMs(Math.round(performance.now() - inicio));
          setErroVivo(null);
          desenhar(r.detections, r.image.width, r.image.height);
        } catch (e) {
          if (vivo) setErroVivo((e as Error).message);
        }
      } else if (!navigator.onLine) {
        setErroVivo("Sem internet: o modo ao vivo precisa do servidor. Use Tirar foto quando a conexão voltar.");
      }
      if (vivo) timer = setTimeout(passo, Math.max(200, INTERVALO_MS - (performance.now() - inicio)));
    }
    passo();
    return () => { vivo = false; clearTimeout(timer); };
  }, [aoVivo]);

  function desenhar(dets: Detection[], w: number, h: number) {
    const visiveis = dets.filter((d) => d.confidence >= minimoRef.current);
    setItens(visiveis);
    const c = tela.current, v = video.current;
    if (!c || !v) return;
    c.width = v.clientWidth;
    c.height = v.clientHeight;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    // o vídeo usa object-fit: contain; calcula onde a imagem cai dentro dele
    const escala = Math.min(c.width / w, c.height / h);
    const ox = (c.width - w * escala) / 2, oy = (c.height - h * escala) / 2;
    ctx.lineWidth = 3;
    ctx.font = "600 14px system-ui, sans-serif";
    for (const d of visiveis) {
      const l = lixeira(d.category);
      const x = ox + d.box.x1 * escala, y = oy + d.box.y1 * escala;
      const bw = (d.box.x2 - d.box.x1) * escala, bh = (d.box.y2 - d.box.y1) * escala;
      ctx.strokeStyle = l?.hex ?? d.color;
      ctx.strokeRect(x, y, bw, bh);
      const texto = `${l ? `${l.bin} · ` : ""}${d.category} ${Math.round(d.confidence * 100)}%`;
      const tw = ctx.measureText(texto).width + 10;
      ctx.fillStyle = l?.hex ?? d.color;
      ctx.fillRect(x, Math.max(0, y - 22), tw, 22);
      ctx.fillStyle = l?.ink ?? "#fff";
      ctx.fillText(texto, x + 5, Math.max(15, y - 6));
    }
  }

  if (error) return <p className="error">{error}</p>;
  return (
    <div className="grid">
      <div className="camera-vivo">
        <video ref={video} autoPlay playsInline muted />
        <canvas ref={tela} aria-hidden />
      </div>
      <div className="camera-botoes">
        <button className="btn btn-primary" onClick={async () => video.current && onShot(await frameToBlob(video.current))}>
          Tirar foto
        </button>
        <button className={`btn${aoVivo ? " btn-primary" : ""}`} onClick={() => setAoVivo(!aoVivo)} aria-pressed={aoVivo}>
          {aoVivo ? "Parar o ao vivo" : "Ao vivo"}
        </button>
        {aoVivo && (
          <label className="small">Certeza mínima: {Math.round(minimo * 100)}%{" "}
            <input type="range" min={0.2} max={0.9} step={0.05} value={minimo} onChange={(e) => setMinimo(Number(e.target.value))} />
          </label>
        )}
      </div>
      {aoVivo && (
        <div aria-live="polite" className="small">
          {erroVivo ? <p className="error">{erroVivo}</p> : (
            <p className="muted" style={{ margin: 0 }}>
              {itens.length
                ? itens.map((d) => `${d.name} → ${lixeira(d.category)?.bin ?? d.category}`).join(" · ")
                : "Procurando resíduos..."}
              {ms !== null && ` (resposta em ${br(ms / 1000, 1)} s)`}
            </p>
          )}
          {itens.length > 0 && (
            <button className="btn-link small" onClick={() => falar(itens.map((d) => `${d.name}: lixeira ${lixeira(d.category)?.bin ?? d.category}`).join(". "))}>
              ouvir</button>
          )}
          <p className="muted" style={{ margin: "4px 0 0" }}>O ao vivo é uma prévia rápida, sem registrar nada. Para separar
            de verdade e registrar, use Tirar foto.</p>
        </div>
      )}
    </div>
  );
}
