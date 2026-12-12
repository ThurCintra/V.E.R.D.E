"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { lixeiraDe, type ItemDescarte } from "@/lib/descarte";
import { fichasDaPergunta, fichasParaServidor, ouvir, podeOuvir, respostaLocal } from "@/lib/pergunta";
import { falar, podeFalar } from "@/lib/voz";
import { Selo } from "@/components/Lixeira";

const EXEMPLOS = ["Posso jogar pote de margarina sujo no reciclável?", "Onde jogo pilha usada?", "Caixa de pizza engordurada vai no papel?"];

/** "Pergunte ao V.E.R.D.E.": texto livre ou voz; a resposta sai do catálogo e, com o Gemini ligado no servidor,
 *  vem também uma resposta conversada. */
export default function Perguntar({ extras = [], onFichas }: { extras?: ItemDescarte[]; onFichas?: (f: ItemDescarte[]) => void }) {
  const [texto, setTexto] = useState("");
  const [resposta, setResposta] = useState<{ local: string; fichas: ItemDescarte[]; ia?: string | null } | null>(null);
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [comIa, setComIa] = useState(false);
  const [voz, setVoz] = useState({ ouvir: false, falar: false });
  const parar = useRef<(() => void) | null>(null);

  useEffect(() => {
    setVoz({ ouvir: podeOuvir(), falar: podeFalar() });
    api.config().then((c) => setComIa(Boolean(c.assistant))).catch(() => undefined);
  }, []);

  async function responder(pergunta: string) {
    const p = pergunta.trim();
    if (p.length < 3) return;
    setErro(null);
    const fichas = fichasDaPergunta(p, extras);
    const local = respostaLocal(p, fichas);
    setResposta({ local, fichas });
    onFichas?.(fichas);
    if (comIa && navigator.onLine) {
      setResposta({ local, fichas, ia: null });
      try {
        const r = await api.pergunta(p, fichasParaServidor(fichas));
        setResposta({ local, fichas, ia: r.resposta ?? undefined });
      } catch {
        setResposta({ local, fichas });
      }
    }
  }

  async function microfone() {
    if (ouvindo) { parar.current?.(); return; }
    setErro(null);
    setOuvindo(true);
    try {
      const { promessa, parar: p } = ouvir();
      parar.current = p;
      const frase = await promessa;
      setTexto(frase);
      await responder(frase);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOuvindo(false);
      parar.current = null;
    }
  }

  const principal = resposta?.fichas[0];
  const textoFalado = resposta ? (resposta.ia || resposta.local) : "";
  return (
    <section className="panel perguntar" aria-labelledby="perguntar-titulo">
      <h2 id="perguntar-titulo" className="subtitulo" style={{ marginTop: 0 }}>Pergunte ao V.E.R.D.E.</h2>
      <form className="perguntar-linha" onSubmit={(e) => { e.preventDefault(); responder(texto); }}>
        <label className="sr-only" htmlFor="pergunta">Sua pergunta</label>
        <input id="pergunta" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300}
          placeholder="Ex.: posso jogar pote de margarina sujo no reciclável?" autoComplete="off" />
        {voz.ouvir && (
          <button type="button" className={`btn${ouvindo ? " btn-primary" : ""}`} onClick={microfone} aria-pressed={ouvindo}
            aria-label={ouvindo ? "Parar de ouvir" : "Perguntar falando"} title="Perguntar falando">
            {ouvindo ? "Ouvindo... (parar)" : "🎤 Falar"}
          </button>
        )}
        <button className="btn btn-primary" type="submit">Perguntar</button>
      </form>
      {!resposta && (
        <p className="muted small">Tente: {EXEMPLOS.map((ex, i) => (
          <span key={ex}>{i > 0 && " · "}<button className="btn-link" type="button" onClick={() => { setTexto(ex); responder(ex); }}>{ex}</button></span>
        ))}</p>
      )}
      {erro && <p className="error" role="alert">{erro}</p>}
      <div aria-live="polite">
        {resposta && (
          <div className="resposta">
            {principal && <Selo l={lixeiraDe(principal)} />}
            <p>{resposta.local}</p>
            {resposta.ia === null && <p className="muted small">Pedindo uma resposta mais completa...</p>}
            {resposta.ia && (
              <p className="resposta-ia"><b>Resposta conversada:</b> {resposta.ia}{" "}
                <span className="muted small">(gerada por IA a partir das fichas do catálogo; pode errar)</span></p>
            )}
            {voz.falar && <button type="button" className="btn" onClick={() => falar(textoFalado)}>🔊 Ouvir a resposta</button>}
          </div>
        )}
      </div>
    </section>
  );
}
