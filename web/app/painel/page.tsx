"use client";

import { useEffect, useState } from "react";
import { api, type PainelPublico } from "@/lib/api";
import { LIXEIRAS, categoria } from "@/lib/categorias";
import { DESCARTE } from "@/lib/descarte";
import { Selo } from "@/components/Lixeira";
import RelatorioEmbalagens from "@/components/RelatorioEmbalagens";

const TIPOS: Record<string, [string, string]> = {
  turma: ["turma", "turmas"], andar: ["andar", "andares"], setor: ["setor", "setores"], grupo: ["grupo", "grupos"],
};
const nomeItem = (id: string) => DESCARTE.find((it) => it.id === id)?.nome ?? id;
const mes = (m: string) => new Date(`${m}-15`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });

/** Painel público (6.1) e dados abertos (6.2): só números somados por bairro/região de uma lista fechada. */
export default function Painel() {
  const [p, setP] = useState<PainelPublico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { api.painel().then(setP).catch((e) => setErro((e as Error).message)); }, []);
  const pouco = (n: number | null) => (n === null ? `menos de ${p?.minimo}` : n.toLocaleString("pt-BR"));

  return (
    <article className="texto largo">
      <h1 className="titulo">Painel público</h1>
      <p className="lead muted">Quanto foi separado em cada bairro, mês a mês, e o que mais confunde. Para prefeituras,
        cooperativas e quem quiser acompanhar.</p>
      <p className="aviso">
        Só somas: nunca endereço, nunca pessoa. Bairros e meses com menos de {p?.minimo ?? 10} itens aparecem como
        &ldquo;menos de {p?.minimo ?? 10}&rdquo;, para ninguém ser identificado. Itens registrados não são pesagem: o
        peso é estimado.
      </p>
      {erro && <p className="offline">Sem conexão com o servidor do V.E.R.D.E. ({erro})</p>}
      {p && (
        <>
          <p><b>Total:</b> {pouco(p.total_itens)} itens registrados.</p>

          <h2 className="subtitulo">Por bairro/região</h2>
          {p.regioes.length === 0 ? <p className="muted">Nada registrado ainda.</p> : (
            <div className="tabela-rolavel">
              <table className="tabela">
                <thead><tr><th scope="col">Bairro/região</th><th scope="col">Itens</th><th scope="col">Por lixeira</th><th scope="col">Grupos</th></tr></thead>
                <tbody>
                  {p.regioes.map((r) => (
                    <tr key={r.regiao}>
                      <th scope="row">{r.regiao}</th>
                      <td>{pouco(r.itens)}</td>
                      <td>{LIXEIRAS.filter((l) => r.por_categoria[l.name]).map((l) => (
                        <span key={l.name} style={{ marginRight: 8, whiteSpace: "nowrap" }}><Selo l={l} curto /> {r.por_categoria[l.name]}</span>
                      ))}</td>
                      <td>{Object.entries(r.grupos).map(([t, n]) => `${n} ${(TIPOS[t] ?? [t, t])[n === 1 ? 0 : 1]}`).join(", ") || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className="subtitulo">Mês a mês</h2>
          {Object.keys(p.por_mes).length === 0 ? <p className="muted">Sem registros.</p> : (
            <ul>{Object.entries(p.por_mes).map(([m, n]) => <li key={m}>{mes(m)}: {pouco(n)} itens</li>)}</ul>
          )}

          <h2 className="subtitulo">Itens que mais confundem</h2>
          <p className="small muted">Dos erros nas atividades das escolas e grupos (quiz, arraste, pré e pós-teste).</p>
          {p.mais_erros.length === 0 ? <p className="muted">Ainda não há erros suficientes para mostrar.</p> : (
            <ol>{p.mais_erros.map(([id, n]) => {
              const it = DESCARTE.find((x) => x.id === id);
              const l = it ? categoria(it.lixeira) : undefined;
              return <li key={id}>{nomeItem(id)} <span className="muted">({n}x)</span>{l && <> → <Selo l={l} curto /></>}</li>;
            })}</ol>
          )}
        </>
      )}

      <RelatorioEmbalagens />

      <h2 className="subtitulo">Dados abertos</h2>
      <p>
        Os mesmos números em planilha, uma linha por bairro, mês e lixeira, com as mesmas regras de mínimo. Licença{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/deed.pt_BR" target="_blank" rel="noreferrer">CC BY 4.0</a>:
        pode usar, citando o V.E.R.D.E.
      </p>
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a className="btn btn-primary" href={api.url("/dados-abertos.csv")}>Baixar dados (CSV)</a>
        <a className="btn" href={api.url("/dados-abertos/dicionario.csv")}>Dicionário de dados (CSV)</a>
      </p>
    </article>
  );
}
