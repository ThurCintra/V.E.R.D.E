"use client";

import { useEffect, useRef, useState } from "react";
import Quiz from "@/components/Quiz";
import Arraste from "@/components/Arraste";
import { DESCARTE } from "@/lib/descarte";
import { apagarTeste, gravarTeste, itensDoTeste, itensTreinamento, lerTeste, sortear, type Resultado } from "@/lib/atividades";
import { enviarAtividade } from "@/lib/grupo";

const ABAS = [
  { id: "quiz", nome: "Quiz" },
  { id: "arraste", nome: "Arraste para a lixeira" },
  { id: "teste", nome: "Pré e pós-teste" },
  { id: "treinamento", nome: "Treinamento da equipe" },
  { id: "imprimir", nome: "Para imprimir" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const nomeDe = (id: string) => DESCARTE.find((it) => it.id === id)?.nome ?? id;

function Teste() {
  const [registro, setRegistro] = useState<ReturnType<typeof lerTeste>>({});
  const [fazendo, setFazendo] = useState<"antes" | "depois" | null>(null);
  useEffect(() => setRegistro(lerTeste()), []);
  const itens = itensDoTeste();

  if (fazendo) {
    return (
      <Quiz itens={itens} semGabarito onFim={(acertos, erros) => {
        const r: Resultado = { quando: new Date().toISOString(), acertos, total: itens.length, erros };
        gravarTeste(fazendo, r);
        enviarAtividade(fazendo === "antes" ? "pre" : "pos", acertos, itens.length, erros);
        setRegistro(lerTeste());
        setFazendo(null);
      }} />
    );
  }
  const linha = (rotulo: string, r?: Resultado) => r && (
    <li><b>{rotulo}</b> ({new Date(r.quando).toLocaleDateString("pt-BR")}): <b>{r.acertos} de {r.total}</b>
      {r.erros.length > 0 && <span className="muted"> · errou: {r.erros.map(nomeDe).join(", ")}</span>}</li>
  );
  const { antes, depois } = registro;
  return (
    <div className="texto">
      <p>
        As <b>mesmas 10 perguntas</b>, uma vez <b>antes</b> do projeto e outra <b>depois</b>. Durante o teste a resposta
        certa não aparece, para não ensinar no meio da medição. O resultado fica só neste aparelho; nada é enviado e não
        há ranking. Use um aparelho por grupo (modo grupo) ou o projetor com a turma votando.
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button className="btn btn-primary" onClick={() => setFazendo("antes")}>{antes ? "Refazer o pré-teste" : "Começar o pré-teste"}</button>
        <button className="btn" onClick={() => setFazendo("depois")} disabled={!antes}>Fazer o pós-teste</button>
      </div>
      {(antes || depois) && (
        <>
          <ul style={{ marginTop: 18 }}>{linha("Antes", antes)}{linha("Depois", depois)}</ul>
          {antes && depois && (
            <p className="aviso" role="status">
              {depois.acertos > antes.acertos ? `Melhorou ${depois.acertos - antes.acertos} ${depois.acertos - antes.acertos === 1 ? "acerto" : "acertos"}.`
                : depois.acertos === antes.acertos ? "Mesmo número de acertos." : "Acertou menos no pós-teste: vale revisar os itens que confundem."}
            </p>
          )}
          <button className="btn-link small" onClick={() => { apagarTeste(); setRegistro({}); }}>Apagar os resultados deste aparelho</button>
        </>
      )}
    </div>
  );
}

/** Treinamento de funcionário (zelador, equipe de limpeza): sempre a mesma sequência, com nota e o que errou. */
function Treinamento() {
  const itens = itensTreinamento();
  const [fim, setFim] = useState<{ acertos: number; erros: string[] } | null>(null);
  if (fim) {
    return (
      <div className="texto" role="status">
        <p className="quiz-item">{fim.acertos} de {itens.length}</p>
        {fim.erros.length ? <><p><b>Para revisar com a equipe:</b></p><ul>{fim.erros.map((id) => <li key={id}>{nomeDe(id)}</li>)}</ul></>
          : <p>Acertou todos. A equipe está pronta.</p>}
        <button className="btn btn-primary" onClick={() => setFim(null)}>Fazer de novo</button>
      </div>
    );
  }
  return (
    <>
      <p className="muted">Sequência fixa com os {itens.length} itens que mais confundem na triagem. Mostra o porquê de cada resposta.</p>
      <Quiz itens={itens} onFim={(acertos, erros) => { setFim({ acertos, erros }); enviarAtividade("treinamento", acertos, itens.length, erros); }} />
    </>
  );
}

/** Atividades para a escola: funcionam sem internet e no projetor. */
export default function Atividades() {
  const [aba, setAba] = useState<Aba>("quiz");
  const [rodada, setRodada] = useState(0);
  const [itens, setItens] = useState<ReturnType<typeof sortear>>([]);  // sorteio só no navegador (a página é estática)
  const [fim, setFim] = useState<{ acertos: number; erros: string[] } | null>(null);
  const [projetor, setProjetor] = useState(false);
  const palco = useRef<HTMLDivElement>(null);

  useEffect(() => setItens(sortear(10)), []);
  useEffect(() => {
    const sair = () => { if (!document.fullscreenElement) setProjetor(false); };
    document.addEventListener("fullscreenchange", sair);
    return () => document.removeEventListener("fullscreenchange", sair);
  }, []);

  function novaRodada() {
    setItens(sortear(aba === "arraste" ? 6 : 10));
    setFim(null);
    setRodada((r) => r + 1);
  }

  async function alternarProjetor() {
    if (projetor) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setProjetor(false);
    } else {
      await palco.current?.requestFullscreen?.().catch(() => undefined);
      setProjetor(true);
    }
  }

  return (
    <>
      <h1 className="titulo">Atividades</h1>
      <p className="lead muted">Para a sala de aula ou para treinar em casa. Funcionam sem internet; nada é enviado.</p>
      <div className="periods" role="tablist" aria-label="Atividade">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" aria-selected={aba === a.id} className={aba === a.id ? "on" : ""}
            onClick={() => { setAba(a.id); setFim(null); setItens(sortear(a.id === "arraste" ? 6 : 10)); }}>
            {a.nome}
          </button>
        ))}
      </div>

      {aba === "imprimir" ? (
        <div className="texto">
          <p><a className="btn btn-primary" href="/atividades/etiquetas/">Etiquetas para as lixeiras da escola</a></p>
          <p><a className="btn" href="/atividades/controle/">Grupo de controle (fotos reais, sem dicas)</a></p>
          <p className="muted">Seis etiquetas (as 5 lixeiras e o Descarte especial) com cor, ícone, padrão e exemplos, para
            imprimir em A4 e colar nas lixeiras. Saem legíveis também em preto e branco, por causa do padrão.</p>
        </div>
      ) : (
        <div ref={palco} className={`palco ${projetor ? "projetor" : ""}`}>
          {aba !== "teste" && (
            <p style={{ textAlign: "right", margin: "0 0 8px" }}>
              <button className="btn" onClick={alternarProjetor}>{projetor ? "Sair do modo projetor" : "Modo projetor"}</button>
            </p>
          )}
          {aba !== "teste" && itens.length === 0 ? null : aba === "quiz" && (fim ? (
            <div className="texto" role="status">
              <p className="quiz-item">{fim.acertos} de {itens.length}</p>
              {fim.erros.length > 0 && <p>Para revisar: {fim.erros.map(nomeDe).join(", ")}.</p>}
              <button className="btn btn-primary btn-big" onClick={novaRodada}>Outra rodada</button>
            </div>
          ) : <Quiz key={rodada} itens={itens} onFim={(acertos, erros) => { setFim({ acertos, erros }); enviarAtividade("quiz", acertos, itens.length, erros); }} />)}
          {aba === "treinamento" && <Treinamento key={rodada} />}
          {aba === "arraste" && itens.length > 0 && <Arraste key={rodada} itens={itens.slice(0, 6)} onNova={novaRodada} />}
          {aba === "teste" && <Teste />}
        </div>
      )}
    </>
  );
}
