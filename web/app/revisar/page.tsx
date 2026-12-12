"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type EmbalagemPendente, type FichaSugerida } from "@/lib/api";
import { LIXEIRAS } from "@/lib/categorias";
import { Selo } from "@/components/Lixeira";

const CHAVE = "verde-chave-revisao";
const lixeira = (n: string) => LIXEIRAS.find((l) => l.name === n) ?? LIXEIRAS[4];

/** Revisão das contribuições dos visitantes (biblioteca colaborativa): fichas novas e embalagens ensinadas.
 *  No aplicativo local, livre; no site público, com a chave WASTE_ADMIN_KEY (guardada só nesta aba). */
export default function Revisar() {
  const [chave, setChave] = useState("");
  const [fichas, setFichas] = useState<FichaSugerida[] | null>(null);
  const [embalagens, setEmbalagens] = useState<EmbalagemPendente[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (k: string) => {
    setErro(null);
    try {
      const r = await api.moderacao(k || undefined);
      setFichas(r.fichas);
      setEmbalagens(r.embalagens);
      if (k) sessionStorage.setItem(CHAVE, k);
    } catch (e) {
      setFichas(null);
      setErro((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const k = sessionStorage.getItem(CHAVE) ?? "";
    setChave(k);
    carregar(k);
  }, [carregar]);

  async function decidir(tipo: "fichas" | "embalagens", id: number, aprovar: boolean) {
    try {
      await api.decidir(tipo, id, aprovar, chave || undefined);
      await carregar(chave);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <>
      <h1 className="titulo">Revisar contribuições</h1>
      <p className="lead muted">Fichas e embalagens que os visitantes ensinaram. Só aparecem para todos depois de
        aprovadas. Na dúvida, confira com uma cooperativa antes de aprovar.</p>
      {erro && (
        <form className="perguntar-linha" onSubmit={(e) => { e.preventDefault(); carregar(chave); }}>
          <p className="error" style={{ width: "100%" }}>{erro}</p>
          <label className="sr-only" htmlFor="chave">Chave de revisão</label>
          <input id="chave" type="password" value={chave} onChange={(e) => setChave(e.target.value)} placeholder="Chave de revisão (WASTE_ADMIN_KEY)" />
          <button className="btn btn-primary" type="submit">Entrar</button>
        </form>
      )}
      {fichas && (
        <>
          <h2 className="subtitulo">Fichas sugeridas ({fichas.length})</h2>
          {fichas.length === 0 && <p className="muted">Nenhuma pendente.</p>}
          {fichas.map((f) => (
            <div key={f.id} className="moderacao-item">
              <div>
                <p style={{ margin: 0 }}><b>{f.nome}</b> <Selo l={lixeira(f.lixeira)} curto /></p>
                {f.antes && <p className="small" style={{ margin: "4px 0 0" }}>Antes: {f.antes}</p>}
                {f.porque && <p className="small muted" style={{ margin: "4px 0 0" }}>Por quê: {f.porque}</p>}
                {f.cidade && <p className="small muted" style={{ margin: "4px 0 0" }}>Só em {f.cidade}</p>}
              </div>
              <span style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary" onClick={() => decidir("fichas", f.id, true)}>Aprovar</button>
                <button className="btn" onClick={() => decidir("fichas", f.id, false)}>Recusar</button>
              </span>
            </div>
          ))}
          <h2 className="subtitulo">Embalagens ensinadas ({embalagens.length})</h2>
          {embalagens.length === 0 && <p className="muted">Nenhuma pendente.</p>}
          {embalagens.map((e) => (
            <div key={e.id} className="moderacao-item">
              <div>
                <p style={{ margin: 0 }}><b>{e.nome}</b>{e.marca && ` · ${e.marca}`} <span className="muted small">· {e.codigo}</span></p>
                <ul className="partes" style={{ marginTop: 6 }}>
                  {e.partes.map((p, i) => <li key={i}><Selo l={lixeira(p.lixeira)} curto /> {p.parte}</li>)}
                </ul>
              </div>
              <span style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary" onClick={() => decidir("embalagens", e.id, true)}>Aprovar</button>
                <button className="btn" onClick={() => decidir("embalagens", e.id, false)}>Recusar</button>
              </span>
            </div>
          ))}
        </>
      )}
    </>
  );
}
