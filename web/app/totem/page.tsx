"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Detection } from "@/lib/api";
import { LIXEIRAS, type Lixeira } from "@/lib/categorias";
import { grupoAtual } from "@/lib/grupo";
import { falar } from "@/lib/voz";
import { Icone, fundo } from "@/components/Lixeira";

// Letra que vai para a placa (Arduino) pela porta USB: uma por lixeira (hardware/totem/totem.ino)
const LETRA: Record<string, string> = {
  "Plástico": "R", "Papel": "B", "Metal": "Y", "Vidro": "G", "Orgânico/Rejeito": "M", "Descarte especial": "O",
};
const INTERVALO_MS = 2100;   // abaixo do limite de 30 fotos por minuto da API
const MOSTRAR_MS = 6000;     // quanto tempo a lixeira fica na tela
const MINIMO = 0.55;         // certeza mínima para o totem indicar uma lixeira

type Porta = { open(o: { baudRate: number }): Promise<void>; writable: WritableStream<Uint8Array>; close(): Promise<void> };

/** Quadro reduzido (640 px), em JPEG. */
function quadro(v: HTMLVideoElement): Promise<Blob> {
  const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.8));
}

/** O item principal do quadro: o maior acima da certeza mínima (no totem, a pessoa mostra um item por vez). */
function principal(dets: Detection[]): Detection | null {
  const area = (d: Detection) => (d.box.x2 - d.box.x1) * (d.box.y2 - d.box.y1);
  return dets.filter((d) => d.confidence >= MINIMO).sort((a, b) => area(b) - area(a))[0] ?? null;
}

/** Modo totem (melhoria 11): uma tela ao lado das lixeiras, como o Oscar Sort. A pessoa mostra o item para a
 *  câmera e a tela diz, bem grande e em voz alta, em qual lixeira jogar. Opcional: acende o LED da lixeira certa
 *  numa placa Arduino ligada pela USB (Web Serial, no Chrome ou Edge). Piloto com a escola ou o condomínio. */
export default function Totem() {
  const video = useRef<HTMLVideoElement>(null);
  const [ligado, setLigado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mostrando, setMostrando] = useState<{ l: Lixeira; nome: string } | null>(null);
  const [voz, setVoz] = useState(true);
  const [registrar, setRegistrar] = useState(false);
  const [contagem, setContagem] = useState(0);
  const [porta, setPorta] = useState<Porta | null>(null);
  const [serialOk, setSerialOk] = useState(false);
  const opcoes = useRef({ voz, registrar, porta });
  opcoes.current = { voz, registrar, porta };

  useEffect(() => { setSerialOk(typeof navigator !== "undefined" && "serial" in navigator); }, []);

  // câmera
  useEffect(() => {
    if (!ligado) return;
    let stream: MediaStream | undefined;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } })
      .then((s) => { stream = s; if (video.current) video.current.srcObject = s; })
      .catch(() => setErro("Não consegui abrir a câmera. Permita o acesso no navegador."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [ligado]);

  // laço: um quadro por vez; a lixeira só aparece quando o mesmo item é visto 2 vezes seguidas, e o mesmo item
  // parado na frente da câmera não é contado de novo (precisa sair de vista ou dar lugar a outro)
  useEffect(() => {
    if (!ligado) return;
    let vivo = true, timer: ReturnType<typeof setTimeout>, anterior: string | null = null, pausaAte = 0;
    let mostrado: string | null = null;  // o último item indicado: só indica de novo depois que ele sair de vista
    async function passo() {
      const inicio = performance.now();
      const v = video.current;
      if (v && v.readyState >= 2 && Date.now() >= pausaAte) {
        try {
          const r = await api.detectarQuadro(await quadro(v));
          if (!vivo) return;
          setErro(null);
          const d = principal(r.detections);
          const chave = d ? `${d.category}|${d.label}` : null;
          if (chave === null) mostrado = null;
          if (d && chave === anterior && chave !== mostrado) {
            const l = LIXEIRAS.find((x) => x.name === d.category);
            if (l) {
              setMostrando({ l, nome: d.name });
              setContagem((n) => n + 1);
              pausaAte = Date.now() + MOSTRAR_MS;
              setTimeout(() => vivo && setMostrando(null), MOSTRAR_MS);
              const o = opcoes.current;
              if (o.voz) falar(`${d.name}: lixeira ${l.bin}, ${l.name.replace("/", " ou ")}.`);
              if (o.porta) enviar(o.porta, LETRA[l.name]);
              if (o.registrar) {
                api.register([{ label: d.label, category: d.category, confidence: d.confidence, weight_g: d.weight_g }],
                  grupoAtual()?.codigo).catch(() => undefined);
              }
            }
            mostrado = chave;
            anterior = null;
          } else {
            anterior = chave;
          }
        } catch (e) {
          if (vivo) setErro((e as Error).message);
        }
      }
      if (vivo) timer = setTimeout(passo, Math.max(200, INTERVALO_MS - (performance.now() - inicio)));
    }
    passo();
    return () => { vivo = false; clearTimeout(timer); };
  }, [ligado]);

  async function enviar(p: Porta, letra: string | undefined) {
    if (!letra) return;
    try {
      const w = p.writable.getWriter();
      await w.write(new TextEncoder().encode(`${letra}\n`));
      w.releaseLock();
    } catch { setErro("A placa USB não respondeu. Desconecte e conecte de novo."); }
  }

  async function conectarPlaca() {
    try {
      const serial = (navigator as unknown as { serial: { requestPort(): Promise<Porta> } }).serial;
      const p = await serial.requestPort();
      await p.open({ baudRate: 9600 });
      setPorta(p);
    } catch {
      setErro("Não conectei a placa. Confira o cabo USB e escolha a porta certa.");
    }
  }

  async function comecar() {
    setLigado(true);
    try { await document.documentElement.requestFullscreen?.(); } catch { /* sem tela cheia: segue igual */ }
  }

  if (!ligado) {
    return (
      <>
        <h1 className="titulo">Modo totem</h1>
        <p className="lead muted">Uma tela ao lado das lixeiras: a pessoa mostra o item para a câmera e o V.E.R.D.E. diz,
          bem grande e em voz alta, em qual lixeira jogar. Bom para o pátio da escola, a portaria do prédio ou o refeitório.</p>
        <div className="panel">
          <p style={{ marginTop: 0 }}><label><input type="checkbox" checked={voz} onChange={(e) => setVoz(e.target.checked)} /> Falar a lixeira em voz alta</label></p>
          <p><label><input type="checkbox" checked={registrar} onChange={(e) => setRegistrar(e.target.checked)} /> Registrar os itens no
            impacto{grupoAtual() ? ` (no grupo ${grupoAtual()!.nome})` : ""}</label></p>
          {serialOk ? (
            <p>
              <button className="btn" onClick={conectarPlaca} disabled={!!porta}>{porta ? "Placa conectada" : "Conectar lixeira com LEDs (USB)"}</button>{" "}
              <span className="muted small">Opcional: uma placa Arduino acende o LED da lixeira certa. Montagem em <code>hardware/totem/</code>.</span>
            </p>
          ) : <p className="muted small">Para acender LEDs numa placa pela USB, abra no Chrome ou no Edge do computador.</p>}
          <button className="btn btn-primary btn-big" onClick={comecar}>Começar</button>
        </div>
        <p className="muted small" style={{ marginTop: 16 }}>
          Aviso visível para quem passa: &quot;Esta câmera só identifica o lixo; nenhuma imagem é guardada.&quot; O totem não
          grava fotos e, por padrão, não registra nada. É apoio à separação: não substitui a triagem das cooperativas.
          Como a pesquisa pediu, câmera fixa só como piloto combinado com a escola, o prédio ou a cooperativa.
        </p>
      </>
    );
  }

  return (
    <div className="totem" role="application" aria-label="Totem do V.E.R.D.E.">
      <video ref={video} autoPlay playsInline muted />
      {mostrando ? (
        <div className="totem-lixeira" style={fundo(mostrando.l)} aria-live="assertive">
          <Icone l={mostrando.l} size={120} />
          <p className="totem-item">{mostrando.nome}</p>
          <p className="totem-bin">Lixeira {mostrando.l.bin.toUpperCase()}</p>
          <p className="totem-nome">{mostrando.l.name}</p>
        </div>
      ) : (
        <div className="totem-espera" aria-live="polite">
          <p>Mostre <b>um item</b> para a câmera</p>
          <p className="small">Eu digo em qual lixeira jogar</p>
        </div>
      )}
      <div className="totem-rodape">
        <span>Esta câmera só identifica o lixo; nenhuma imagem é guardada.</span>
        <span>{contagem} {contagem === 1 ? "item" : "itens"} hoje{porta ? " · placa USB conectada" : ""}</span>
        <button className="btn" onClick={() => { setLigado(false); document.exitFullscreen?.().catch(() => undefined); }}>Sair</button>
      </div>
      {erro && <p className="error totem-erro">{erro}</p>}
    </div>
  );
}
