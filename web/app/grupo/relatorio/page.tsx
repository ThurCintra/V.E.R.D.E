"use client";

import { BarraMeta } from "@/components/Meta";
import { useEffect, useState } from "react";
import { api, type RelatorioGrupo } from "@/lib/api";
import { LIXEIRAS, br, categoria } from "@/lib/categorias";
import { DESCARTE } from "@/lib/descarte";
import { esquecerMeu, guardarMeu, meusGrupos } from "@/lib/grupo";
import { Selo } from "@/components/Lixeira";

const NOMES_ATIVIDADE: Record<string, string> = {
  quiz: "Quiz", arraste: "Arraste para a lixeira", pre: "Pré-teste", pos: "Pós-teste", treinamento: "Treinamento", controle: "Grupo de controle (fotos)",
};
const nomeItem = (id: string) => DESCARTE.find((it) => it.id === id)?.nome ?? (id.startsWith("foto:") ? `foto ${id.slice(5)}` : id);
const pct = (v: number) => `${br(v * 100, 0)}%`;
const mes = (m: string) => new Date(`${m}-15`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });

/** Relatório do grupo em 1 página (para imprimir): itens por lixeira, mês a mês, o que mais confunde, participação
 * e atividades. Só abre com a chave de quem criou o grupo. */
export default function RelatorioDoGrupo() {
  const [codigo, setCodigo] = useState("");
  const [chave, setChave] = useState("");
  const [rel, setRel] = useState<RelatorioGrupo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lote, setLote] = useState({ lixeira: LIXEIRAS[0].name, itens: "", errados: "" });

  async function abrir(c = codigo, k = chave) {
    setErro(null);
    try {
      const r = await api.relatorioGrupo(c.trim().toUpperCase(), k.trim());
      setRel(r);
      guardarMeu({ ...r.grupo, chave: k.trim() });
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("codigo") ?? "";
    const meu = meusGrupos().find((g) => g.codigo === c.toUpperCase());
    setCodigo(c);
    if (meu) { setChave(meu.chave); abrir(meu.codigo, meu.chave); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function baixar(kind: "csv" | "pdf") {
    if (!rel) return;
    try {
      const blob = await api.arquivoGrupo(rel.grupo.codigo, chave, kind);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `relatorio-${rel.grupo.codigo.toLowerCase()}.${kind}`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function conferir(e: React.FormEvent) {
    e.preventDefault();
    if (!rel) return;
    try {
      await api.auditoriaGrupo(rel.grupo.codigo, chave, lote.lixeira, Number(lote.itens), Number(lote.errados));
      setLote({ ...lote, itens: "", errados: "" });
      await abrir(rel.grupo.codigo, chave);
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  async function apagar() {
    if (!rel || !window.confirm(`Apagar ${rel.grupo.nome} e tudo o que foi registrado nele? Não dá para desfazer.`)) return;
    try {
      await api.apagarGrupo(rel.grupo.codigo, chave);
      esquecerMeu(rel.grupo.codigo);
      setRel(null);
      setErro(null);
      window.location.href = "/grupo/";
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (!rel) {
    return (
      <>
        <h1 className="titulo">Relatório do grupo</h1>
        {erro && <p className="error">{erro}</p>}
        <form className="form-linha" onSubmit={(e) => { e.preventDefault(); abrir(); }}>
          <label>Código<input value={codigo} onChange={(e) => setCodigo(e.target.value)} required placeholder="VERDE-7B-K3QX" /></label>
          <label>Chave<input value={chave} onChange={(e) => setChave(e.target.value)} required type="password" autoComplete="off" /></label>
          <button className="btn btn-primary" type="submit">Abrir</button>
        </form>
      </>
    );
  }

  const meses = Object.entries(rel.por_mes);
  const maxMes = Math.max(1, ...meses.map(([, c]) => Object.values(c).reduce((a, b) => a + b, 0)));
  const t = rel.impacto.total;
  return (
    <article className="relatorio">
      <div className="nao-imprimir" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        <button className="btn btn-primary" onClick={() => window.print()}>Imprimir</button>
        <button className="btn" onClick={() => baixar("pdf")}>PDF dos registros</button>
        <button className="btn" onClick={() => baixar("csv")}>Planilha (CSV)</button>
        <a className="btn" href="/grupo/">Voltar</a>
      </div>
      {erro && <p className="error">{erro}</p>}
      <h1 className="titulo">{rel.grupo.nome}</h1>
      <p className="muted">Código {rel.grupo.codigo} · gerado em {new Date().toLocaleDateString("pt-BR")} · {rel.participantes}{" "}
        {rel.participantes === 1 ? "participante" : "participantes"}</p>
      {rel.meta && <BarraMeta meta={rel.meta} />}

      <div className="rel-grade">
        <section>
          <h2 className="subtitulo">Itens separados: {rel.itens}</h2>
          <ul className="guia">
            {LIXEIRAS.filter((l) => rel.por_categoria[l.name]).map((l) => (
              <li key={l.name}><Selo l={l} curto /> <span>{rel.por_categoria[l.name]}</span></li>
            ))}
            {rel.itens === 0 && <li className="muted">Nada registrado ainda.</li>}
          </ul>
          {t.items > 0 && <p className="small muted">Estimativa (ordem de grandeza, não medição): cerca de {br(t.co2_kg, 2)} kg de CO₂ evitados.</p>}
        </section>

        <section>
          <h2 className="subtitulo">Mês a mês</h2>
          {meses.length === 0 ? <p className="muted">Sem registros.</p> : (
            <div className="rel-meses" role="img" aria-label={meses.map(([m, c]) => `${mes(m)}: ${Object.values(c).reduce((a, b) => a + b, 0)} itens`).join("; ")}>
              {meses.map(([m, c]) => {
                const n = Object.values(c).reduce((a, b) => a + b, 0);
                return (
                  <div key={m} className="rel-mes">
                    <div className="rel-barra" style={{ height: `${(n / maxMes) * 100}%` }}>
                      {LIXEIRAS.filter((l) => c[l.name]).map((l) => (
                        <span key={l.name} style={{ flex: c[l.name], background: l.hex }} title={`${l.name}: ${c[l.name]}`} />
                      ))}
                    </div>
                    <small>{mes(m)}<br />{n}</small>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <h2 className="subtitulo">O que o grupo mais confunde</h2>
          {rel.mais_confundidos.length === 0 ? <p className="muted">Sem atividades ainda.</p> : (
            <ol>{rel.mais_confundidos.map(([id, n]) => {
              const it = DESCARTE.find((x) => x.id === id);
              const l = it ? categoria(it.lixeira) : undefined;
              return <li key={id}>{nomeItem(id)} <span className="muted">({n}x)</span>{l && <> → <Selo l={l} curto /></>}</li>;
            })}</ol>
          )}
        </section>

        <section>
          <h2 className="subtitulo">Atividades</h2>
          {Object.keys(rel.atividades).length === 0 ? <p className="muted">Nenhuma ainda.</p> : (
            <ul>{Object.entries(rel.atividades).map(([tipo, a]) => (
              <li key={tipo}>{NOMES_ATIVIDADE[tipo] ?? tipo}: {a.vezes}x, {a.total ? pct(a.acertos / a.total) : "-"} de acerto</li>
            ))}</ul>
          )}
          {rel.pre_pos.pre !== null && (
            <p><b>Pré-teste:</b> {pct(rel.pre_pos.pre)}{rel.pre_pos.pos !== null && <> · <b>Pós-teste:</b> {pct(rel.pre_pos.pos)}</>}</p>
          )}
        </section>
        <section>
          <h2 className="subtitulo">Contaminação das lixeiras</h2>
          {Object.keys(rel.contaminacao).length === 0 ? (
            <p className="muted small">Nenhum lote conferido. Abra a lixeira, conte os itens e quantos estavam no lugar
              errado: é o número que cooperativas e prefeituras usam.</p>
          ) : (
            <ul className="guia">{Object.entries(rel.contaminacao).map(([lx, c]) => {
              const l = categoria(lx);
              return <li key={lx}>{l ? <Selo l={l} curto /> : lx} <span>{pct(c.taxa)} no lugar errado ({c.errados} de {c.itens}, {c.lotes}{" "}
                {c.lotes === 1 ? "lote" : "lotes"})</span></li>;
            })}</ul>
          )}
          <form className="form-linha nao-imprimir" onSubmit={conferir}>
            <label>Lixeira<select value={lote.lixeira} onChange={(e) => setLote({ ...lote, lixeira: e.target.value })}>
              {LIXEIRAS.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
            </select></label>
            <label>Itens no lote<input type="number" min={1} inputMode="numeric" required value={lote.itens}
              onChange={(e) => setLote({ ...lote, itens: e.target.value })} /></label>
            <label>No lugar errado<input type="number" min={0} max={Number(lote.itens) || undefined} inputMode="numeric" required
              value={lote.errados} onChange={(e) => setLote({ ...lote, errados: e.target.value })} /></label>
            <button className="btn" type="submit">Registrar conferência</button>
          </form>
        </section>
      </div>

      <p className="small muted" style={{ marginTop: 24 }}>
        Só números do grupo: nenhum resultado individual é guardado. O V.E.R.D.E. é apoio à separação e não substitui
        catadores e cooperativas.
      </p>
      <p className="nao-imprimir"><button className="btn-link small" onClick={apagar}>Apagar este grupo e todos os registros dele</button></p>
    </article>
  );
}
