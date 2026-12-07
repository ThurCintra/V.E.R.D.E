"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { BLOCOS, textoOpcao, textoPergunta, type Pergunta } from "@/lib/pesquisa";

type Respostas = Record<string, Record<string, string | string[]>>;
type Resultado = Awaited<ReturnType<typeof api.resultadoPesquisa>>;

/** Pesquisa com quem vai usar, versão 2 (fase 8). Sem nome, sem e-mail; as respostas ficam só no servidor do
 * V.E.R.D.E., e um código de 6 letras deixa a própria pessoa apagar tudo. */
export default function PaginaPesquisa() {
  const [etapa, setEtapa] = useState<"inicio" | number | "fim" | "parou">("inicio");
  const [uso, setUso] = useState("");
  const [idade, setIdade] = useState("");
  const [respostas, setRespostas] = useState<Respostas>({});
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const adulto = idade === "18+";

  function comecar(e: React.FormEvent) {
    e.preventDefault();
    if (idade === "<12" || uso === "nao_usar") { setEtapa("parou"); return; }
    setEtapa(0);
  }

  function marcar(bloco: string, p: Pergunta, opcao: string, ligado: boolean) {
    const atual = respostas[bloco] ?? {};
    const valor = p.tipo === "varios"
      ? ligado ? [...((atual[p.id] as string[]) ?? []), opcao] : ((atual[p.id] as string[]) ?? []).filter((x) => x !== opcao)
      : opcao;
    setRespostas({ ...respostas, [bloco]: { ...atual, [p.id]: valor } });
  }

  function pularBloco(bloco: string) {
    const { [bloco]: _fora, ...resto } = respostas;
    setRespostas(resto);
    setTextos(Object.fromEntries(Object.entries(textos).filter(([k]) => !k.startsWith(`${bloco}.`))));
    avancar();
  }

  function avancar() {
    if (typeof etapa === "number" && etapa + 1 < BLOCOS.length) { setEtapa(etapa + 1); window.scrollTo(0, 0); }
    else enviar();
  }

  async function enviar() {
    setErro(null);
    const preenchidas = Object.fromEntries(Object.entries(respostas).filter(([, r]) => Object.keys(r).length));
    if (!Object.keys(preenchidas).length) { setErro("Responda pelo menos um bloco."); return; }
    setEnviando(true);
    try {
      const r = await api.enviarPesquisa(uso, idade, preenchidas, adulto ? textos : {});
      setCodigo(r.codigo);
      setEtapa("fim");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (etapa === "parou") {
    return (
      <article className="texto">
        <h1 className="titulo">Obrigado!</h1>
        <p>{idade === "<12" ? "Esta pesquisa é para quem tem 12 anos ou mais." : "Nada foi gravado. Você pode ver as perguntas no repositório do projeto."}</p>
        <button className="btn" onClick={() => setEtapa("inicio")}>Voltar</button>
      </article>
    );
  }

  if (etapa === "fim") {
    return (
      <article className="texto">
        <h1 className="titulo">Respostas enviadas. Obrigado!</h1>
        <p>Seu código para apagar as respostas:</p>
        <p className="codigo-pesquisa" aria-label={`Código ${codigo?.split("").join(" ")}`}>{codigo}</p>
        <p className="muted">Anote se quiser apagar depois: com ele, você mesmo apaga tudo nesta página. Sem o código,
          ninguém consegue saber quais respostas são suas. {uso === "so_analise"
            ? "As respostas serão apagadas sozinhas em 90 dias." : "As respostas serão apagadas sozinhas em 12 meses."}</p>
        <ResultadoAteAgora />
      </article>
    );
  }

  if (etapa === "inicio") {
    return (
      <article className="texto">
        <h1 className="titulo">Pesquisa com quem vai usar</h1>
        <p className="lead">Ajude a melhorar o V.E.R.D.E. São uns 10 minutos, e cada bloco pode ser pulado.</p>
        <p className="aviso">Não pedimos nome, e-mail nem endereço. As respostas ficam só no servidor do V.E.R.D.E., e você
          pode parar quando quiser. No fim, você recebe um código para apagar tudo.</p>
        <form onSubmit={comecar}>
          <fieldset className="pesquisa-pergunta">
            <legend>O que podemos fazer com as suas respostas?</legend>
            {[["melhorar", "Usar para melhorar o aplicativo e publicar só os números somados com as outras respostas (guardadas por 12 meses)"],
              ["so_analise", "Usar só nesta análise e apagar depois (em até 90 dias)"],
              ["nao_usar", "Não usar: quero só ver as perguntas"]].map(([id, texto]) => (
              <label key={id}><input type="radio" name="uso" value={id} checked={uso === id} onChange={() => setUso(id)} required /> {texto}</label>
            ))}
          </fieldset>
          <fieldset className="pesquisa-pergunta">
            <legend>Qual a sua idade?</legend>
            {[["<12", "Menos de 12"], ["12-17", "12 a 17"], ["18+", "18 ou mais"]].map(([id, texto]) => (
              <label key={id}><input type="radio" name="idade" value={id} checked={idade === id} onChange={() => setIdade(id)} required /> {texto}</label>
            ))}
          </fieldset>
          {idade === "12-17" && <p className="aviso">Peça para um responsável ler isto com você.</p>}
          <button className="btn btn-primary" type="submit">Começar</button>
        </form>
        <Apagar />
        <ResultadoAteAgora />
      </article>
    );
  }

  const bloco = BLOCOS[etapa];
  const resp = respostas[bloco.id] ?? {};
  const parouNoComeco = bloco.perguntas.some((p) => p.tipo !== "texto" && p.seNao && resp[p.id] === p.seNao);
  const perguntas = bloco.perguntas.filter((p, k) => (p.tipo !== "texto" || adulto) && (!parouNoComeco || k === 0));
  return (
    <article className="texto">
      <p className="muted small">Bloco {etapa + 1} de {BLOCOS.length} · para {bloco.para}</p>
      <h1 className="titulo">{bloco.titulo}</h1>
      <form onSubmit={(e) => { e.preventDefault(); avancar(); }}>
        {perguntas.map((p) => p.tipo === "texto" ? (
          <label key={p.id} className="pesquisa-pergunta">{p.texto}
            <textarea rows={3} maxLength={1000} value={textos[`${bloco.id}.${p.id}`] ?? ""}
              onChange={(e) => setTextos({ ...textos, [`${bloco.id}.${p.id}`]: e.target.value })} />
          </label>
        ) : (
          <fieldset key={p.id} className="pesquisa-pergunta">
            <legend>{p.texto}{p.tipo === "varios" && <span className="muted small"> (pode marcar mais de uma)</span>}</legend>
            {p.opcoes.map((op) => (
              <label key={op.id}>
                <input type={p.tipo === "um" ? "radio" : "checkbox"} name={`${bloco.id}-${p.id}`}
                  checked={p.tipo === "um" ? resp[p.id] === op.id : ((resp[p.id] as string[]) ?? []).includes(op.id)}
                  onChange={(e) => marcar(bloco.id, p, op.id, e.target.checked)} /> {op.texto}
              </label>
            ))}
          </fieldset>
        ))}
        {erro && <p className="error">{erro}</p>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-primary" type="submit" disabled={enviando}>
            {etapa + 1 < BLOCOS.length ? "Próximo bloco" : enviando ? "Enviando..." : "Enviar respostas"}</button>
          <button className="btn" type="button" onClick={() => pularBloco(bloco.id)} disabled={enviando}>Este bloco não é para mim</button>
        </div>
      </form>
    </article>
  );
}

function Apagar() {
  const [codigo, setCodigo] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function apagar(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.apagarPesquisa(codigo.trim());
      setMsg("Pronto: suas respostas foram apagadas.");
      setCodigo("");
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  return (
    <section style={{ marginTop: 32 }}>
      <h2 className="subtitulo">Apagar minhas respostas</h2>
      <form className="form-linha" onSubmit={apagar}>
        <label>Código de 6 letras<input value={codigo} onChange={(e) => setCodigo(e.target.value)} required maxLength={6}
          autoComplete="off" /></label>
        <button className="btn" type="submit">Apagar</button>
      </form>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}

function ResultadoAteAgora() {
  const [res, setRes] = useState<Resultado | null>(null);
  useEffect(() => { api.resultadoPesquisa().then(setRes).catch(() => undefined); }, []);
  if (!res) return null;
  return (
    <section style={{ marginTop: 32 }}>
      <h2 className="subtitulo">Resultado até agora</h2>
      <p className="muted small">{res.total} {res.total === 1 ? "resposta" : "respostas"}. Um bloco só mostra números com {res.minimo} respostas
        ou mais, e o texto livre nunca é publicado. As regras do que fazer com cada resultado foram fechadas antes da
        primeira resposta (<code>docs/pesquisa/regras-de-decisao.md</code>).</p>
      {BLOCOS.map((b) => {
        const r = res.blocos[b.id];
        if (!r) return null;
        return (
          <details key={b.id} className="pesquisa-resultado">
            <summary>{b.titulo}: {r.respostas} {r.suficiente ? "" : `(ainda insuficiente, mínimo ${res.minimo})`}</summary>
            {r.perguntas && Object.entries(r.perguntas).map(([pid, cont]) => (
              <div key={pid}>
                <p><b>{textoPergunta(b.id, pid)}</b></p>
                <ul>{Object.entries(cont).map(([op, n]) => <li key={op}>{textoOpcao(b.id, pid, op)}: {n}</li>)}</ul>
              </div>
            ))}
          </details>
        );
      })}
    </section>
  );
}
