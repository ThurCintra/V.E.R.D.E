"use client";

import { useMemo, useState } from "react";
import { LIXEIRAS } from "@/lib/categorias";
import { DESCARTE, buscar, lixeiraDe, type ItemDescarte } from "@/lib/descarte";
import { Selo } from "@/components/Lixeira";

const SUGESTOES = ["isopor", "caixa de pizza", "salgadinho", "pilha", "espelho", "caixa de leite", "óleo", "cápsula de café"];

function Ficha({ it }: { it: ItemDescarte }) {
  const l = lixeiraDe(it);
  return (
    <article className="ficha">
      <div className="ficha-head">
        <h3>{it.nome}</h3>
        <Selo l={l} />
      </div>
      {it.pegadinha && <p className="pegadinha">Costuma confundir: veja o porquê.</p>}
      {it.antes && <p><b>Antes de jogar:</b> {it.antes}</p>}
      {it.partes && <p><b>Separe as partes:</b> {it.partes}</p>}
      {it.porque && <p><b>Por quê:</b> {it.porque}</p>}
      {it.varia && <p className="muted small">Pode variar na sua cidade: confira com a prefeitura ou a cooperativa.</p>}
    </article>
  );
}

/** Busca "Onde jogar?": digita o nome do item e aparece a ficha. Sem foto e sem internet (o catálogo vai na página). */
export default function OndeJogar() {
  const [q, setQ] = useState("");
  const achados = useMemo(() => buscar(q), [q]);
  const pegadinhas = useMemo(() => DESCARTE.filter((it) => it.pegadinha), []);

  return (
    <>
      <h1 className="titulo">Onde jogar?</h1>
      <p className="lead muted">Digite o nome do item. Funciona sem foto e sem internet.</p>
      <label className="busca">
        <span className="sr-only">Nome do item</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: isopor, pilha, caixa de pizza"
          autoFocus autoComplete="off" aria-describedby="busca-ajuda" />
      </label>
      <p id="busca-ajuda" className="muted small">
        Tente: {SUGESTOES.map((s, i) => (
          <span key={s}>{i > 0 && " · "}<button className="btn-link" onClick={() => setQ(s)}>{s}</button></span>
        ))}
      </p>

      <div aria-live="polite">
        {q.trim().length >= 2 && achados.length === 0 && (
          <p className="aviso">Não achei &quot;{q}&quot;. Na dúvida, <b>não jogue no reciclável</b>: um item errado pode
            estragar o lote. Pergunte à cooperativa ou à prefeitura.</p>
        )}
        <div className="fichas">{achados.map((it) => <Ficha key={it.id} it={it} />)}</div>
      </div>

      {!q && (
        <>
          <h2 className="subtitulo">As 5 lixeiras e o Descarte especial</h2>
          <ul className="guia">
            {LIXEIRAS.map((l) => <li key={l.name}><Selo l={l} /> <span>{l.resumo}</span></li>)}
          </ul>
          <h2 className="subtitulo">Os que mais confundem</h2>
          <div className="fichas">{pegadinhas.map((it) => <Ficha key={it.id} it={it} />)}</div>
          <p className="muted small" style={{ marginTop: 24 }}>
            Rascunho com {DESCARTE.length} itens, a revisar com cooperativas. O destino de alguns muda de cidade para
            cidade. Achou um erro? Avise no repositório do projeto.
          </p>
        </>
      )}
    </>
  );
}
