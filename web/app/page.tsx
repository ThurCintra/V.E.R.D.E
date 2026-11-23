"use client";

import { useEffect, useRef, useState } from "react";
import Camera from "@/components/Camera";
import Triagem from "@/components/Triagem";
import { api, type Config, type DetectResult } from "@/lib/api";
import { CATEGORIAS } from "@/lib/categorias";

const HEIGHTS = [78, 92, 100, 86, 70];  // as 5 lixeiras do desenho, de alturas diferentes

export default function Separar() {
  const [config, setConfig] = useState<Config | null>(null);
  const [camera, setCamera] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [result, setResult] = useState<DetectResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { api.config().then(setConfig).catch(() => undefined); }, []);

  async function analyze(file: Blob) {
    setCamera(false);
    setError(null);
    setResult(null);
    setPhoto(URL.createObjectURL(file));
    setBusy(true);
    try {
      setResult(await api.detect(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setPhoto(null);
    setResult(null);
    setError(null);
  }

  if (photo && result) return <Triagem photoUrl={photo} result={result} config={config} onNew={reset} />;

  if (photo) {
    return (
      <div className="sort">
        <div className="photo"><img src={photo} alt="A foto enviada" /></div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {busy && <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: "1.2rem", fontWeight: 650 }}>
            <div className="spinner" /> Separando os itens da foto...</div>}
          {error && <><p className="error">{error}</p><div><button className="btn" onClick={reset}>Tentar outra foto</button></div></>}
        </div>
      </div>
    );
  }

  return (
    <div className={`start ${over ? "drop-hint over" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) analyze(f); }}>
      <div>
        <h1>Para onde vai o seu lixo?</h1>
        <p className="lead">Tire uma foto de um objeto ou de uma pilha inteira. O V.E.R.D.E. separa cada item na lixeira
          certa da coleta seletiva.</p>
        {camera ? (
          <div style={{ maxWidth: 520 }}>
            <Camera onShot={analyze} />
            <p><button className="btn-link" onClick={() => setCamera(false)}>Voltar</button></p>
          </div>
        ) : (
          <div className="actions">
            <button className="btn btn-primary btn-big" onClick={() => input.current?.click()}>Escolher uma foto</button>
            <button className="btn btn-big" onClick={() => setCamera(true)}>Usar a câmera</button>
            <input ref={input} type="file" accept="image/*" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) analyze(f); }} />
          </div>
        )}
        <p className="muted small" style={{ marginTop: 22 }}>
          Ou arraste uma foto para cá ·{" "}
          <button className="btn-link" onClick={async () => analyze(await fetch("/exemplo.jpg").then((r) => r.blob()))}>
            ver um exemplo</button>
        </p>
        {config?.public && (
          <p className="muted small">Versão de demonstração. O re-treino com as suas correções fica no{" "}
            <a href={config.desktop_app_url}>aplicativo para Windows</a>.</p>
        )}
      </div>
      <div className="bins" aria-label="As 5 lixeiras da coleta seletiva">
        {CATEGORIAS.map((c, i) => (
          <div key={c.name} className="b" style={{ background: c.hex, color: c.ink, height: `${HEIGHTS[i]}%` }}>
            {c.name.split("/")[0]}<small>{c.bin}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
