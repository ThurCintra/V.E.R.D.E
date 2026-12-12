"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Embalagem, type ParteEmbalagem } from "@/lib/api";
import { LIXEIRAS } from "@/lib/categorias";
import { frameToBlob } from "@/lib/imagem";
import { Selo } from "@/components/Lixeira";

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };

const FONTES: Record<Embalagem["fonte"], string> = {
  comunidade: "biblioteca da comunidade do V.E.R.D.E., revisada",
  openfoodfacts: "Open Food Facts, base aberta de produtos",
  nome: "palpite pelo nome do produto",
  nenhuma: "",
};

function lixeira(nome: string) {
  return LIXEIRAS.find((l) => l.name === nome) ?? LIXEIRAS[4];
}

function novoDetector(): Detector | null {
  const w = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector };
  return w.BarcodeDetector ? new w.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] }) : null;
}

/** A câmera procurando o código: no Android (e onde houver BarcodeDetector) lê sozinha; nos outros, o quadro vai
 *  para o servidor quando a pessoa toca em "Ler agora". */
function CameraCodigo({ onCodigo, onFoto }: { onCodigo: (c: string) => void; onFoto: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [automatico, setAutomatico] = useState(false);
  const aoLer = useRef(onCodigo);
  aoLer.current = onCodigo;

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const detector = novoDetector();
    setAutomatico(Boolean(detector));
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } })
      .then((s) => {
        stream = s;
        if (video.current) video.current.srcObject = s;
        if (detector) {
          timer = setInterval(async () => {
            const v = video.current;
            if (!v || v.readyState < 2) return;
            try {
              const [achado] = await detector.detect(v);
              if (achado?.rawValue) { clearInterval(timer); aoLer.current(achado.rawValue); }
            } catch { /* quadro ruim: tenta no próximo */ }
          }, 400);
        }
      })
      .catch(() => setErro("Não consegui abrir a câmera. Permita o acesso, envie uma foto ou digite os números."));
    if (!navigator.mediaDevices) setErro("Este navegador não dá acesso à câmera. Envie uma foto ou digite os números.");
    return () => { clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  if (erro) return <p className="error">{erro}</p>;
  return (
    <div className="grid codigo-camera">
      <video ref={video} autoPlay playsInline muted />
      {automatico
        ? <p className="muted small">Aponte para o código de barras: a leitura é automática.</p>
        : <button className="btn btn-primary" type="button"
          onClick={async () => video.current && onFoto(await frameToBlob(video.current))}>Ler agora</button>}
    </div>
  );
}

/** Quando ninguém sabe a embalagem: a pessoa ensina, parte por parte (fica pendente até a revisão). */
function Ensinar({ codigo, nome: nomeInicial, marca: marcaInicial }: { codigo: string; nome: string; marca: string }) {
  const [nome, setNome] = useState(nomeInicial);
  const [marca, setMarca] = useState(marcaInicial);
  const [partes, setPartes] = useState<ParteEmbalagem[]>([{ parte: "", lixeira: LIXEIRAS[0].name }]);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const mudar = (i: number, p: Partial<ParteEmbalagem>) => setPartes(partes.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const validas = partes.filter((p) => p.parte.trim());
    if (!nome.trim() || !validas.length) { setMsg({ ok: false, texto: "Diga o nome do produto e pelo menos uma parte." }); return; }
    try {
      await api.ensinarEmbalagem(codigo, nome.trim(), marca.trim(), validas);
      setMsg({ ok: true, texto: "Obrigado! Alguém do projeto vai conferir e, aprovada, a embalagem vale para todo mundo." });
    } catch (err) {
      setMsg({ ok: false, texto: (err as Error).message });
    }
  }

  if (msg?.ok) return <p className="ok" role="status">{msg.texto}</p>;
  return (
    <form className="ensinar-embalagem" onSubmit={enviar}>
      <p className="small"><b>Ensine o V.E.R.D.E.:</b> olhe a embalagem e diga em qual lixeira vai cada parte. Sua
        resposta é revisada antes de aparecer para os outros.</p>
      <div className="entrega-campos">
        <label className="small">Produto <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} placeholder="Ex.: Achocolatado 400 g" /></label>
        <label className="small">Marca (opcional) <input value={marca} onChange={(e) => setMarca(e.target.value)} maxLength={60} /></label>
      </div>
      {partes.map((p, i) => (
        <div key={i} className="entrega-campos" style={{ marginTop: 8 }}>
          <label className="small">Parte <input value={p.parte} onChange={(e) => mudar(i, { parte: e.target.value })} maxLength={40}
            placeholder={i === 0 ? "Ex.: lata, tampa, rótulo" : ""} /></label>
          <label className="small">Lixeira{" "}
            <select value={p.lixeira} onChange={(e) => mudar(i, { lixeira: e.target.value })}>
              {LIXEIRAS.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
            </select>
          </label>
          {partes.length > 1 && <button type="button" className="btn-link" onClick={() => setPartes(partes.filter((_, j) => j !== i))}>tirar</button>}
        </div>
      ))}
      <p style={{ display: "flex", gap: 10, marginTop: 10 }}>
        {partes.length < 6 && <button type="button" className="btn" onClick={() => setPartes([...partes, { parte: "", lixeira: LIXEIRAS[0].name }])}>+ outra parte</button>}
        <button className="btn btn-primary" type="submit">Enviar</button>
      </p>
      {msg && <p className="error" role="alert">{msg.texto}</p>}
    </form>
  );
}

/** "Pelo código de barras" (melhoria 1): o que fazer com cada parte da embalagem do produto. */
export default function CodigoDeBarras() {
  const [codigo, setCodigo] = useState("");
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [res, setRes] = useState<Embalagem | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function consultar(fn: () => Promise<Embalagem>) {
    setBusy(true);
    setErro(null);
    setRes(null);
    try {
      const r = await fn();
      setRes(r);
      setCodigo(r.codigo);
      setCamera(false);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const porNumero = (c: string) => consultar(() => api.embalagem(c.replace(/\D/g, "")));
  const porFoto = (b: Blob) => consultar(() => api.lerEmbalagem(b));

  return (
    <section className="panel codigo" aria-labelledby="codigo-titulo">
      <h2 id="codigo-titulo" className="subtitulo" style={{ marginTop: 0 }}>Pelo código de barras</h2>
      <p className="muted small">Leia o código da embalagem e veja em qual lixeira vai cada parte (garrafa, tampa, rótulo...).</p>
      <form className="perguntar-linha" onSubmit={(e) => { e.preventDefault(); porNumero(codigo); }}>
        <label className="sr-only" htmlFor="codigo">Números do código de barras</label>
        <input id="codigo" inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={18}
          placeholder="Números embaixo das barras (ex.: 7894900011517)" autoComplete="off" />
        <button className="btn btn-primary" type="submit" disabled={busy || codigo.replace(/\D/g, "").length < 8}>Consultar</button>
        <button className="btn" type="button" onClick={() => setCamera(!camera)} aria-pressed={camera}>{camera ? "Fechar câmera" : "Usar a câmera"}</button>
        <button className="btn" type="button" onClick={() => arquivo.current?.click()}>Enviar foto</button>
        <input ref={arquivo} type="file" accept="image/*" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) porFoto(f); e.target.value = ""; }} />
      </form>
      {camera && <CameraCodigo onCodigo={porNumero} onFoto={porFoto} />}
      {busy && <p className="muted small">Consultando...</p>}
      {erro && <p className="error" role="alert">{erro}</p>}
      <div aria-live="polite">
        {res && (
          <div className="resposta">
            <p><b>{res.nome ?? "Produto sem nome cadastrado"}</b>{res.marca && <span className="muted"> · {res.marca}</span>}
              <span className="muted small"> · código {res.codigo}</span></p>
            {res.partes.length > 0 ? (
              <>
                <ul className="partes">
                  {res.partes.map((p, i) => (
                    <li key={i}><Selo l={lixeira(p.lixeira)} /> <span><b>{p.parte}</b>{p.material ? ` (${p.material})` : ""}</span></li>
                  ))}
                </ul>
                <p className="muted small">Fonte: {FONTES[res.fonte]}.{res.palpite && " É um palpite: confira olhando a embalagem."}
                  {res.partes.length > 1 && " Separe as partes antes de jogar."}</p>
              </>
            ) : (
              <p>Ainda não sei do que é feita esta embalagem. Na dúvida, procure pelo tipo em <a href="#busca-topo">Onde jogar?</a> ou ensine abaixo.</p>
            )}
            {(res.fonte === "nenhuma" || res.palpite) && <Ensinar codigo={res.codigo} nome={res.nome ?? ""} marca={res.marca ?? ""} />}
          </div>
        )}
      </div>
    </section>
  );
}
