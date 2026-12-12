"use client";

import { useEffect, useRef, useState } from "react";
import Camera from "@/components/Camera";
import Triagem from "@/components/Triagem";
import { api, type Config, type DetectResult } from "@/lib/api";
import { LIXEIRAS, falaLixeira } from "@/lib/categorias";
import { Icone, fundo } from "@/components/Lixeira";
import Instalar from "@/components/Instalar";
import Servidor from "@/components/Servidor";

const HEIGHTS = [78, 92, 100, 86, 70, 60];  // as lixeiras do desenho, de alturas diferentes
const LENTO_MS = 6000;  // depois disso, avisa que a conexão está lenta

export default function Separar() {
  const [config, setConfig] = useState<Config | null>(null);
  const [camera, setCamera] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [result, setResult] = useState<DetectResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [segundos, setSegundos] = useState<number | undefined>();
  const [lento, setLento] = useState(false);
  const [grupo, setGrupo] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const [semServidor, setSemServidor] = useState(false);
  useEffect(() => { api.config().then(setConfig).catch(() => setSemServidor(true)); }, []);
  // Foto que chegou pelo "Compartilhar" do celular (o service worker guarda e redireciona para /?compartilhado=1)
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("compartilhado") || !("caches" in window)) return;
    history.replaceState(null, "", "/");
    caches.open("compartilhado").then(async (c) => {
      const r = await c.match("/__foto-compartilhada");
      if (r) { await c.delete("/__foto-compartilhada"); analyze(await r.blob()); }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Modo grupo: um aparelho para a turma ou a equipe (letra grande, "Próximo item", sem doação). Fica no aparelho.
  useEffect(() => { try { setGrupo(localStorage.getItem("verde-grupo") === "1"); } catch { /* padrão */ } }, []);
  useEffect(() => {
    document.documentElement.dataset.grupo = grupo ? "1" : "";
    try { localStorage.setItem("verde-grupo", grupo ? "1" : "0"); } catch { /* idem */ }
  }, [grupo]);

  async function analyze(file: Blob) {
    setCamera(false);
    setError(null);
    setResult(null);
    setPhoto(URL.createObjectURL(file));
    if (!navigator.onLine) {
      setError("Sem internet, a foto não pode ser analisada agora. A busca Onde jogar? funciona sem internet; o aplicativo para Windows analisa fotos sem conexão.");
      return;
    }
    setBusy(true);
    setLento(false);
    const inicio = performance.now();
    const aviso = setTimeout(() => setLento(true), LENTO_MS);
    try {
      setResult(await api.detect(file));
      setSegundos((performance.now() - inicio) / 1000);
    } catch (e) {
      setError(e instanceof TypeError ? "Não consegui falar com o servidor. Confira a internet e tente de novo." : (e as Error).message);
    } finally {
      clearTimeout(aviso);
      setBusy(false);
    }
  }

  function reset() {
    setPhoto(null);
    setResult(null);
    setError(null);
  }

  if (photo && result) return <Triagem photoUrl={photo} result={result} config={config} onNew={reset} segundos={segundos} grupo={grupo} />;

  if (photo) {
    return (
      <div className="sort">
        <div className="photo"><img src={photo} alt="A foto enviada" /></div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {busy && <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: "1.2rem", fontWeight: 650 }}>
            <div className="spinner" /> Separando os itens da foto...</div>}
          {busy && lento && <p className="aviso" role="status">A conexão está lenta. Pode levar mais alguns segundos.</p>}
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
        <p className="limites">
          <b>Antes de confiar:</b> com <b>um objeto por foto</b>, acerta cerca de 9 em 10 nos testes; com vários objetos
          juntos, erra bem mais. Ainda confunde vidro com plástico transparente e não vê cacos pequenos nem bitucas.{" "}
          <a href="/metodologia/#limites">Saiba mais</a>
        </p>
        <p className="muted small" style={{ marginTop: 18 }}>
          Sem foto? <a href="/onde-jogar/">Procure pelo nome em Onde jogar?</a> · Ou arraste uma foto para cá ·{" "}
          <button className="btn-link" onClick={async () => analyze(await fetch("/exemplo.jpg").then((r) => r.blob()))}>
            ver um exemplo</button>
        </p>
        <label className="grupo-toggle small">
          <input type="checkbox" checked={grupo} onChange={(e) => setGrupo(e.target.checked)} />
          Modo grupo: um aparelho para a turma ou a equipe (letra grande, botão &quot;Próximo item&quot;, sem doação)
        </label>
        <p className="small muted">Uma tela fixa ao lado das lixeiras? <a href="/totem/">Modo totem</a></p>
        <Instalar />
        <Servidor semConexao={semServidor} />
        <p className="apoio small">
          O V.E.R.D.E. é <b>apoio</b> à separação: não substitui catadores e cooperativas, que fazem a triagem de verdade.
        </p>
        {config?.public && (
          <p className="muted small">Versão de demonstração. O re-treino com as suas correções fica no{" "}
            <a href={config.desktop_app_url}>aplicativo para Windows</a>.</p>
        )}
      </div>
      <ul className="bins" aria-label="As 5 lixeiras da coleta seletiva e o Descarte especial">
        {LIXEIRAS.map((c, i) => (
          <li key={c.name} className="b" style={{ ...fundo(c), height: `${HEIGHTS[i]}%` }} aria-label={`${falaLixeira(c)}: ${c.resumo}`}>
            <Icone l={c} size={26} />
            <span>{c.name === "Descarte especial" ? "Especial" : c.name.split("/")[0]}</span><small>{c.bin}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
