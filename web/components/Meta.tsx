"use client";

import { useEffect, useState } from "react";
import { api, type Meta } from "@/lib/api";
import { br } from "@/lib/categorias";

const TIPOS: Record<string, string> = {
  itens: "itens separados",
  entregas_kg: "kg entregues a quem recicla",
  atividades: "atividades feitas (quiz, jogo, testes)",
};

const valor = (m: Meta, x: number) => (m.tipo === "entregas_kg" ? `${br(x, 1)} kg` : String(Math.round(x)));

/** A barra da meta do grupo inteiro (melhoria 7). Sem placar individual, de propósito. */
export function BarraMeta({ meta }: { meta: Meta }) {
  const prazo = meta.prazo ? new Date(`${meta.prazo}T12:00:00`).toLocaleDateString("pt-BR") : null;
  return (
    <div className="meta">
      <p style={{ margin: 0 }}>
        <b>Meta do grupo{meta.descricao ? `: ${meta.descricao}` : ""}</b>{" "}
        <span className="muted small">({valor(meta, meta.alvo)} {TIPOS[meta.tipo]?.split(" (")[0]}{prazo ? `, até ${prazo}` : ""})</span>
      </p>
      <div className="meta-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meta.progresso * 100)}
        aria-label={`Meta: ${valor(meta, meta.feito)} de ${valor(meta, meta.alvo)}`}>
        <span style={{ width: `${Math.max(2, meta.progresso * 100)}%` }} />
      </div>
      <p className="small" style={{ margin: 0 }}>
        {meta.cumprida ? <b>Meta cumprida! Parabéns ao grupo todo.</b> : <>{valor(meta, meta.feito)} de {valor(meta, meta.alvo)} ({br(meta.progresso * 100, 0)}%)</>}
      </p>
    </div>
  );
}

/** Para quem participa: a meta do grupo em que o aparelho está. */
export function MetaDoGrupo({ codigo }: { codigo: string }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => { api.meta(codigo).then((r) => setMeta(r.meta)).catch(() => setMeta(null)); }, [codigo]);
  return meta ? <BarraMeta meta={meta} /> : null;
}

/** Para quem criou o grupo: definir, trocar ou tirar a meta (precisa da chave). */
export function DefinirMeta({ codigo, chave }: { codigo: string; chave: string }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState("itens");
  const [alvo, setAlvo] = useState("");
  const [prazo, setPrazo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => { api.meta(codigo).then((r) => setMeta(r.meta)).catch(() => undefined); }, [codigo]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      const r = await api.definirMeta(codigo, chave, { tipo, alvo: Number(alvo.replace(",", ".")), prazo, descricao });
      setMeta(r.meta);
      setAberto(false);
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  return (
    <div className="meta-dono">
      {meta && <BarraMeta meta={meta} />}
      {!aberto ? (
        <p style={{ margin: "6px 0 0", display: "flex", gap: 12 }}>
          <button className="btn-link small" type="button" onClick={() => setAberto(true)}>{meta ? "trocar a meta" : "definir uma meta coletiva"}</button>
          {meta && <button className="btn-link small" type="button" onClick={async () => { await api.apagarMeta(codigo, chave); setMeta(null); }}>tirar a meta</button>}
        </p>
      ) : (
        <form className="form-linha" onSubmit={salvar} style={{ marginTop: 8 }}>
          <label>Medir<select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
          <label>Meta<input inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} placeholder={tipo === "entregas_kg" ? "50" : "300"} required size={6} /></label>
          <label>Até (opcional)<input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
          <label>Nome (opcional)<input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={120} placeholder="Ex.: Semana do Meio Ambiente" /></label>
          <button className="btn btn-primary" type="submit">Salvar</button>
          <button className="btn" type="button" onClick={() => setAberto(false)}>Cancelar</button>
          {meta && <p className="muted small" style={{ width: "100%" }}>A meta nova começa a contar de agora.</p>}
          {erro && <p className="error" style={{ width: "100%" }}>{erro}</p>}
        </form>
      )}
    </div>
  );
}
