"use client";

import { useEffect, useState } from "react";
import { api, type RelatorioEmbalagens as Rel } from "@/lib/api";
import { br } from "@/lib/categorias";

const pct = (x: number) => `${br(x * 100, 0)}%`;

/** Embalagens que mais geram dúvida, por marca (melhoria 6): a partir das consultas pelo código de barras, sem
 *  nada de quem consultou. Serve para marcas e indústria verem onde a embalagem atrapalha a reciclagem. */
export default function RelatorioEmbalagens() {
  const [r, setR] = useState<Rel | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => { api.relatorioEmbalagens().then(setR).catch(() => setErro(true)); }, []);

  return (
    <section>
      <h2 className="subtitulo">Embalagens que mais geram dúvida, por marca</h2>
      <p className="muted small">Conta as consultas pelo código de barras (em <a href="/onde-jogar/">Onde jogar?</a>), sem
        nada de quem consultou. <b>Dúvida</b> = a embalagem não tem informação de material em nenhuma fonte, ou tem uma
        parte que vai no rejeito (difícil de reciclar, como a metalizada). Só aparecem marcas com {r?.minimo ?? 3} consultas
        ou mais.</p>
      {erro && <p className="muted">Não consegui carregar o relatório.</p>}
      {r && r.total === 0 && <p className="muted">Ainda não há consultas pelo código de barras.</p>}
      {r && r.total > 0 && (
        <>
          <p className="small">{r.total} {r.total === 1 ? "consulta" : "consultas"}: {r.fontes.comunidade ?? 0} respondidas pela comunidade,{" "}
            {r.fontes.openfoodfacts ?? 0} pelo Open Food Facts, {r.fontes.nome ?? 0} por palpite e {r.fontes.nenhuma ?? 0} sem resposta.</p>
          {r.marcas.length > 0 ? (
            <div className="tabela-wrap">
              <table className="tabela">
                <thead><tr><th>Marca</th><th>Consultas</th><th>Sem informação</th><th>Parte no rejeito</th><th>Várias lixeiras</th><th>Dúvida</th></tr></thead>
                <tbody>
                  {r.marcas.map((m) => (
                    <tr key={m.marca}><td>{m.marca}</td><td>{m.consultas}</td><td>{m.sem_informacao}</td><td>{m.com_rejeito}</td>
                      <td>{m.varias_lixeiras}</td><td><b>{pct(m.taxa_duvida)}</b></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted small">Nenhuma marca chegou ao mínimo de consultas.</p>}
          {r.sem_informacao.length > 0 && (
            <>
              <p className="small" style={{ marginTop: 14 }}><b>Produtos sem informação da embalagem</b> (ensine em Onde jogar? ou
                cadastre no <a href="https://br.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>):</p>
              <ol className="small">{r.sem_informacao.map((p) => <li key={p.codigo}>{p.nome || "sem nome"} <span className="muted">· {p.codigo} ({p.consultas}x)</span></li>)}</ol>
            </>
          )}
          <p><a className="btn" href={api.url("/embalagens/relatorio.csv")}>Baixar por marca (CSV)</a></p>
        </>
      )}
    </section>
  );
}
