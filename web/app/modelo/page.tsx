"use client";

import { useEffect, useState } from "react";
import dados from "@/public/modelo.json";
import { api, type Candidato, type TaxasCorrecao } from "@/lib/api";
import { CATEGORIAS, br, categoria } from "@/lib/categorias";
import { Selo } from "@/components/Lixeira";

// web/public/modelo.json é gerado por scripts/exportar_modelo_web.py a partir de reports/ (números medidos).
type Medicao = (typeof dados.medicoes)[number];
const pct = (v: number) => `${br(v * 100, 0)}%`;
const REJEITO = "Orgânico/Rejeito";

/** Erro crítico: orgânico/rejeito que foi parar numa lixeira de reciclável (contamina o lote). Erro inofensivo:
 * reciclável na lixeira de outro reciclável (a cooperativa corrige na triagem). */
function erros(m: Medicao) {
  const rec = CATEGORIAS.filter((c) => c.name !== REJEITO).map((c) => c.name);
  let critico = 0, inofensivo = 0, total = 0;
  m.confusao.forEach((linha, i) => {
    linha.forEach((n, j) => {
      total += n;
      const real = m.labels[i], prev = m.previstos[j];
      if (real === REJEITO && rec.includes(prev)) critico += n;
      else if (rec.includes(real) && rec.includes(prev) && real !== prev) inofensivo += n;
    });
  });
  return { critico, inofensivo, total };
}

function Matriz({ m }: { m: Medicao }) {
  return (
    <div className="tabela-wrap">
      <table className="tabela matriz">
        <caption className="sr-only">Matriz de confusão: linhas são a lixeira certa, colunas a que o V.E.R.D.E. escolheu</caption>
        <thead>
          <tr><th>Certa ↓ / Escolhida →</th>{m.previstos.map((p) => <th key={p}>{p === "nenhum" ? "não achou" : p.split("/")[0]}</th>)}</tr>
        </thead>
        <tbody>
          {m.confusao.map((linha, i) => (
            <tr key={m.labels[i]}>
              <th>{categoria(m.labels[i]) ? <Selo l={categoria(m.labels[i])!} curto /> : m.labels[i]}</th>
              {linha.map((n, j) => <td key={j} className={i === j ? "acerto" : n ? "erro" : ""}>{n}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Modelo() {
  const [ativo, setAtivo] = useState<string | null>(null);
  const [aberta, setAberta] = useState(0);
  const [taxas, setTaxas] = useState<TaxasCorrecao | null>(null);
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  useEffect(() => {
    api.taxasCorrecao().then(setTaxas).catch(() => undefined);
    api.candidatos().then(setCandidatos).catch(() => undefined);
  }, []);
  useEffect(() => { api.health().then((h) => setAtivo(`${h.model}${h.texture ? ` + ${h.texture}` : ""}`)).catch(() => undefined); }, []);
  // Os números são os do classificador que este servidor usa: o top, se estiver instalado, ou o do repositório
  const modelo = { ...dados, ...(ativo?.includes(dados.top.classificador) ? dados.top : {}) };
  const m = modelo.medicoes[aberta] ?? modelo.medicoes[0];
  const e = erros(m);

  return (
    <article className="texto largo">
      <h1 className="titulo">Sobre o modelo</h1>
      <p className="lead muted">O que está rodando, quanto acerta em cada lixeira e o que mudou de uma versão para outra.</p>

      <h2 className="subtitulo">Em uso</h2>
      <ul>
        <li><b>Sistema:</b> {modelo.sistema}.</li>
        <li><b>Classificador de material:</b> <code>{modelo.classificador}</code>{ativo && <> · neste servidor: <code>{ativo}</code></>}</li>
        <li><b>Conjuntos de teste:</b> {modelo.como_separado}</li>
      </ul>

      <h2 className="subtitulo">Acerto do sistema inteiro</h2>
      <div className="periods" role="tablist" aria-label="Conjunto de teste">
        {modelo.medicoes.map((x, i) => (
          <button key={i} role="tab" aria-selected={i === aberta} className={i === aberta ? "on" : ""} onClick={() => setAberta(i)}>
            {x.conjunto.split(":")[0]}, {x.modo}
          </button>
        ))}
      </div>
      <p><b>{pct(m.acerto)}</b> de acerto em {m.fotos.toLocaleString("pt-BR")} fotos. <span className="muted">{m.conjunto}.</span></p>
      <ul className="guia">
        {Object.entries(m.por_lixeira).map(([cat, v]) => {
          const l = categoria(cat);
          return <li key={cat}>{l ? <Selo l={l} curto /> : cat} <span>{pct(v)} das vezes na lixeira certa</span></li>;
        })}
      </ul>
      <p>
        <b>Erros críticos</b> (orgânico ou rejeito numa lixeira de reciclável, que contamina o lote): <b>{e.critico}</b> de {e.total}.{" "}
        <b>Erros inofensivos</b> (reciclável na lixeira de outro reciclável, que a triagem corrige): <b>{e.inofensivo}</b>.
      </p>
      <Matriz m={m} />

      <h2 className="subtitulo">Cenas reais (TACO)</h2>
      {modelo.cenas_taco && (
        <p>
          Em {modelo.cenas_taco.fotos} fotos de lixo no chão ({modelo.cenas_taco.objetos} objetos), o sistema achou só{" "}
          <b>{pct(modelo.cenas_taco.achados)}</b> dos objetos; dos que achou, acertou a lixeira de{" "}
          <b>{pct(modelo.cenas_taco.acerto_dos_achados)}</b>. É o ponto mais fraco hoje.
        </p>
      )}
      <p className="muted small">
        Só o classificador de material, em recortes de um objeto: TrashNet {pct(modelo.recortes.TrashNet)},{" "}
        {modelo.recortes.TrashBox !== null && <>TrashBox {pct(modelo.recortes.TrashBox)}, </>}TACO {pct(modelo.recortes.TACO)}.
      </p>

      <h2 className="subtitulo">Correções de quem usa</h2>
      <p className="small muted">
        Quando alguém aperta "O sistema errou?", contamos só o par (o que o sistema disse → o que a pessoa disse), sem a
        foto. Não é uma medição de acerto: quem corrige é quem notou o erro.
      </p>
      {!taxas ? <p className="muted small">Sem conexão com o servidor.</p> : Object.keys(taxas).length === 0 ? (
        <p className="muted small">Nenhuma correção registrada neste servidor ainda.</p>
      ) : (
        <ul className="guia">
          {Object.entries(taxas).map(([cat, t]) => {
            const l = categoria(cat);
            const destino = Object.entries(t.para).sort((a, b) => b[1] - a[1])[0];
            return (
              <li key={cat}>{l ? <Selo l={l} curto /> : cat}{" "}
                <span>{t.corrigidos} {t.corrigidos === 1 ? "correção" : "correções"}
                  {t.taxa !== null && <> em {t.registrados} registrados ({pct(t.taxa)})</>}
                  {destino && <>; mais comum: era {destino[0]}</>}
                  {t.confirmados > 0 && <>; {t.confirmados} confirmados</>}</span>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="subtitulo">Candidatos a modelo novo</h2>
      <p className="small muted">
        Cada treino gera um candidato, medido antes de entrar: no teste fixo e em correções separadas que ele não viu.
        Aparecem todos, inclusive os recusados.
      </p>
      {!candidatos ? <p className="muted small">Sem conexão com o servidor.</p> : candidatos.length === 0 ? (
        <p className="muted small">Nenhum candidato treinado neste servidor ainda.</p>
      ) : (
        <div className="tabela-rolavel">
          <table className="tabela">
            <thead><tr><th scope="col">Data</th><th scope="col">Onde</th><th scope="col">Teste fixo (antes → depois)</th>
              <th scope="col">Correções separadas</th><th scope="col">Decisão</th></tr></thead>
            <tbody>
              {candidatos.map((c) => (
                <tr key={c.ts + c.origem}>
                  <td>{new Date(c.ts).toLocaleDateString("pt-BR")}</td>
                  <td>{c.origem === "site" ? "treino semanal do site" : "aplicativo"}</td>
                  <td>{c.teste ? <>{pct(c.teste.atual)} → <b>{pct(c.teste.novo)}</b></> : "-"}</td>
                  <td>{c.correcoes && c.correcoes.atual !== null && c.correcoes.novo !== null
                    ? <>{pct(c.correcoes.atual)} → <b>{pct(c.correcoes.novo)}</b> <span className="muted">({c.correcoes.separadas})</span></> : "-"}</td>
                  <td>{{ aprovado: "entrou", recusado: "recusado", pendente: "aguardando aprovação" }[c.decisao]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="subtitulo">O que mudou (changelog)</h2>
      <ul>
        {modelo.historico.map((h) => <li key={h.data + h.mudanca}><b>{h.data.split("-").reverse().join("/")}</b>: {h.mudanca.replace(/^\w+(\(.*?\))?:\s*/, "")}</li>)}
      </ul>
      <p className="muted small">
        Um modelo novo só entra no ar depois de uma pessoa aprovar, e o anterior fica guardado para voltar atrás.
        Veja também <a href="/metodologia/">Como funciona</a>.
      </p>
    </article>
  );
}
