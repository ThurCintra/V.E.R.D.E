"use client";

import { useEffect, useMemo, useState } from "react";
import { LIXEIRAS } from "@/lib/categorias";
import { DESCARTE, buscar, lixeiraDe, type ItemDescarte } from "@/lib/descarte";
import { Selo } from "@/components/Lixeira";
import Perguntar from "@/components/Perguntar";
import CodigoDeBarras from "@/components/CodigoDeBarras";
import SugerirFicha from "@/components/SugerirFicha";
import { fichasDaComunidade, fichasGuardadas } from "@/lib/comunidade";
import { cidadeSalva, detectarCidade, regraLocal, salvarCidade } from "@/lib/cidade";

const SUGESTOES = ["isopor", "caixa de pizza", "salgadinho", "pilha", "espelho", "caixa de leite", "óleo", "cápsula de café"];

function Ficha({ it, cidade }: { it: ItemDescarte; cidade: string }) {
  const l = lixeiraDe(it);
  const local = it.varia && cidade ? regraLocal(cidade, it.id) : undefined;
  return (
    <article className="ficha">
      <div className="ficha-head">
        <h3>{it.nome}</h3>
        <Selo l={l} />
      </div>
      {it.comunidade && <p className="muted small">Sugerida pela comunidade e revisada{it.cidade ? `; vale em ${it.cidade}` : ""}.</p>}
      {it.pegadinha && <p className="pegadinha">Costuma confundir: veja o porquê.</p>}
      {it.antes && <p><b>Antes de jogar:</b> {it.antes}</p>}
      {it.partes && <p><b>Separe as partes:</b> {it.partes}</p>}
      {it.porque && <p><b>Por quê:</b> {it.porque}</p>}
      {local ? (
        <p className="local"><b>Em {cidade}:</b> {local.texto}{" "}
          <span className="muted small">(fonte: {local.regra.fonte}; conferido em {local.regra.verificado.split("-").reverse().join("/")})</span></p>
      ) : it.varia && (
        <p className="muted small">
          Pode variar na sua cidade{cidade ? `: ainda não temos a regra de ${cidade}` : ""}. Confira com a prefeitura ou a cooperativa.
        </p>
      )}
    </article>
  );
}

/** Busca "Onde jogar?": digita o nome do item e aparece a ficha. Sem foto e sem internet (o catálogo vai na página). */
export default function OndeJogar() {
  const [q, setQ] = useState("");
  const [cidade, setCidade] = useState("");
  const [achandoCidade, setAchandoCidade] = useState(false);
  const [erroCidade, setErroCidade] = useState<string | null>(null);
  useEffect(() => setCidade(cidadeSalva()), []);

  function mudarCidade(nome: string) {
    setCidade(nome);
    salvarCidade(nome);
  }

  async function minhaCidade() {
    setErroCidade(null);
    setAchandoCidade(true);
    try {
      mudarCidade(await detectarCidade());
    } catch (e) {
      setErroCidade((e as Error).message);
    } finally {
      setAchandoCidade(false);
    }
  }
  const [comunidade, setComunidade] = useState<ItemDescarte[]>([]);
  useEffect(() => {
    setComunidade(fichasGuardadas());
    fichasDaComunidade().then(setComunidade);
  }, []);
  const achados = useMemo(() => buscar(q, 12, comunidade), [q, comunidade]);
  const pegadinhas = useMemo(() => DESCARTE.filter((it) => it.pegadinha), []);

  return (
    <>
      <h1 className="titulo">Onde jogar?</h1>
      <p className="lead muted">Digite o nome do item. Funciona sem foto e sem internet.</p>
      <label className="busca" id="busca-topo">
        <span className="sr-only">Nome do item</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: isopor, pilha, caixa de pizza"
          autoFocus autoComplete="off" aria-describedby="busca-ajuda" />
      </label>
      <p id="busca-ajuda" className="muted small">
        Tente: {SUGESTOES.map((s, i) => (
          <span key={s}>{i > 0 && " · "}<button className="btn-link" onClick={() => setQ(s)}>{s}</button></span>
        ))}
      </p>

      <div className="cidade small">
        <label>
          Sua cidade (opcional, fica só neste aparelho):{" "}
          <input value={cidade} onChange={(e) => mudarCidade(e.target.value)}
            placeholder="Ex.: Campinas - SP" autoComplete="address-level2" />
        </label>{" "}
        <button className="btn-link" type="button" onClick={minhaCidade} disabled={achandoCidade}>
          {achandoCidade ? "procurando..." : "descobrir pela localização"}
        </button>
        {erroCidade && <span className="error" role="alert"> {erroCidade}</span>}
      </div>

      <div aria-live="polite">
        {q.trim().length >= 2 && achados.length === 0 && (
          <p className="aviso">Não achei &quot;{q}&quot;. Na dúvida, <b>não jogue no reciclável</b>: um item errado pode
            estragar o lote. Pergunte à cooperativa ou à prefeitura.</p>
        )}
        {q.trim().length >= 3 && achados.length === 0 && <SugerirFicha key={q} nomeInicial={q.trim()} cidade={cidade} />}
        <div className="fichas">{achados.map((it) => <Ficha key={it.id} it={it} cidade={cidade} />)}</div>
      </div>

      <Perguntar extras={comunidade} />
      <CodigoDeBarras />

      {!q && (
        <>
          <h2 className="subtitulo">As 5 lixeiras e o Descarte especial</h2>
          <ul className="guia">
            {LIXEIRAS.map((l) => <li key={l.name}><Selo l={l} /> <span>{l.resumo}</span></li>)}
          </ul>
          <h2 className="subtitulo">Os que mais confundem</h2>
          <div className="fichas">{pegadinhas.map((it) => <Ficha key={it.id} it={it} cidade={cidade} />)}</div>
          <p className="muted small" style={{ marginTop: 24 }}>
            Rascunho com {DESCARTE.length} itens, a revisar com cooperativas. O destino de alguns muda de cidade para
            cidade. Achou um erro? Avise no repositório do projeto.
          </p>
        </>
      )}
    </>
  );
}
