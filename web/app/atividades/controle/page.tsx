"use client";

import { useEffect, useState } from "react";
import { LIXEIRAS, br } from "@/lib/categorias";
import { enviarAtividade, grupoAtual } from "@/lib/grupo";
import { Icone, fundo } from "@/components/Lixeira";

type Foto = { arquivo: string; lixeira: string };
const PASTA = "/controle/";

/** Grupo de controle humano (7.3): pessoas classificam as mesmas fotos do gabarito aberto, sem ajuda nenhuma (nem
 * dica, nem resposta certa no meio), para comparar com o acerto do sistema nas mesmas fotos. */
export default function Controle() {
  const [fotos, setFotos] = useState<Foto[] | null>(null);
  const [i, setI] = useState(0);
  const [respostas, setRespostas] = useState<string[]>([]);
  const [enviado, setEnviado] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(`${PASTA}fotos.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []).then(setFotos);
  }, []);

  function responder(lixeira: string) {
    if (!fotos) return;
    const novas = [...respostas, lixeira];
    setRespostas(novas);
    setI(i + 1);
    if (novas.length === fotos.length) {
      const acertos = fotos.filter((f, k) => novas[k] === f.lixeira).length;
      const erros = fotos.filter((f, k) => novas[k] !== f.lixeira).map((f) => `foto:${f.arquivo}`);
      enviarAtividade("controle", acertos, fotos.length, erros).then(setEnviado);
    }
  }

  if (fotos === null) return <p className="muted">Carregando...</p>;
  if (fotos.length === 0) {
    return (
      <article className="texto">
        <h1 className="titulo">Grupo de controle</h1>
        <p>Ainda não há fotos para esta atividade. Ela usa as fotos do gabarito aberto, cedidas pelas cooperativas
          (veja <code>docs/GABARITO.md</code>).</p>
      </article>
    );
  }

  if (respostas.length === fotos.length) {
    const acertos = fotos.filter((f, k) => respostas[k] === f.lixeira).length;
    const porLixeira = LIXEIRAS.map((l) => {
      const daqui = fotos.map((f, k) => [f, respostas[k]] as const).filter(([f]) => f.lixeira === l.name);
      return { l, n: daqui.length, certas: daqui.filter(([f, r]) => r === f.lixeira).length };
    }).filter((x) => x.n);
    return (
      <article className="texto">
        <h1 className="titulo">Pronto: {acertos} de {fotos.length}</h1>
        <p className="lead">{br((acertos / fotos.length) * 100, 0)}% na lixeira certa.</p>
        <ul className="guia">{porLixeira.map(({ l, n, certas }) => <li key={l.name}><span>{l.name}: {certas} de {n}</span></li>)}</ul>
        <p className="muted small">
          {enviado ? "Resultado somado ao do grupo (sem o seu nome)." : grupoAtual() ? "Sem conexão: o resultado não foi enviado ao grupo." : "Fora de um grupo, o resultado fica só nesta tela."}
          {" "}Compare com o acerto do sistema nas mesmas fotos em <a href="/modelo/">Sobre o modelo</a>.
        </p>
        <button className="btn" onClick={() => { setRespostas([]); setI(0); setEnviado(null); }}>Fazer de novo</button>
      </article>
    );
  }

  const f = fotos[i];
  return (
    <div className="quiz">
      <h1 className="sr-only">Grupo de controle</h1>
      <p className="quiz-n muted">{i + 1} de {fotos.length} · sem dicas: responda do jeito que você faria em casa</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${PASTA}${f.arquivo}`} alt={`Foto ${i + 1}: um item para separar`} style={{ maxWidth: "100%", maxHeight: 360, borderRadius: 12 }} />
      <p className="muted">Em qual lixeira vai?</p>
      <div className="quiz-opcoes" role="group" aria-label="Lixeiras">
        {LIXEIRAS.map((l) => (
          <button key={l.name} className="quiz-op" style={fundo(l)} onClick={() => responder(l.name)}>
            <Icone l={l} size={28} />
            <span>{l.name === "Descarte especial" ? "Especial" : l.name.split("/")[0]}</span>
            <small>{l.bin}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
