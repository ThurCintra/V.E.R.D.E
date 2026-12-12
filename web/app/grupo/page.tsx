"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { DefinirMeta, MetaDoGrupo } from "@/components/Meta";
import { entrar, esquecerMeu, grupoAtual, guardarMeu, meusGrupos, sairDoGrupo, type GrupoAtual, type MeuGrupo } from "@/lib/grupo";

const TIPOS = [
  { id: "turma", nome: "Turma (escola)" },
  { id: "andar", nome: "Andar ou bloco (condomínio)" },
  { id: "setor", nome: "Setor (empresa)" },
  { id: "grupo", nome: "Outro grupo" },
];

/** Turmas, andares e setores: criar (quem coordena) e entrar (quem participa). Sem login e sem e-mail. */
export default function PaginaGrupo() {
  const [atual, setAtual] = useState<GrupoAtual | null>(null);
  const [meus, setMeus] = useState<MeuGrupo[]>([]);
  const [codigo, setCodigo] = useState("");
  const [apelido, setApelido] = useState("");
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("turma");
  const [regiao, setRegiao] = useState("");
  const [regioes, setRegioes] = useState<string[]>([]);
  const [criado, setCriado] = useState<MeuGrupo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setAtual(grupoAtual());
    setMeus(meusGrupos());
    api.regioes().then(setRegioes).catch(() => undefined);
  }, []);

  async function onEntrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      setAtual(await entrar(codigo, apelido));
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  async function onCriar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      const g = await api.criarGrupo(nome, tipo, regiao);
      guardarMeu(g);
      setMeus(meusGrupos());
      setCriado(g);
      setNome("");
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  return (
    <>
      <h1 className="titulo">Turma ou grupo</h1>
      <p className="lead muted">
        Para a escola, o condomínio ou a empresa: os itens separados e as atividades contam para o grupo, nunca para uma
        pessoa. Não tem ranking individual, login nem e-mail.
      </p>
      {erro && <p className="error">{erro}</p>}

      <section className="panel" style={{ marginBottom: 16 }}>
        <h2 className="subtitulo" style={{ marginTop: 0 }}>Participar</h2>
        {atual ? (
          <p>
            Este aparelho está em <b>{atual.nome}</b> (<code>{atual.codigo}</code>) como <b>{atual.apelido}</b>.{" "}
            <button className="btn-link" onClick={() => { sairDoGrupo(); setAtual(null); }}>Sair do grupo</button>
          </p>
        ) : null}
        {atual ? (
          <MetaDoGrupo codigo={atual.codigo} />
        ) : (
          <form className="form-linha" onSubmit={onEntrar}>
            <label>Código do grupo<input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="VERDE-7B-K3QX" required
              autoCapitalize="characters" /></label>
            <label>Apelido<input value={apelido} onChange={(e) => setApelido(e.target.value)} placeholder="Ex.: Grupo 3, Lua" required
              maxLength={30} /></label>
            <button className="btn btn-primary" type="submit">Entrar</button>
          </form>
        )}
        <p className="muted small">Use um apelido, não o nome completo. Ele só serve para contar quantos participam.</p>
      </section>

      <section className="panel">
        <h2 className="subtitulo" style={{ marginTop: 0 }}>Criar (professor, síndico, gestor)</h2>
        {criado && (
          <div className="aviso" role="status">
            <p style={{ margin: 0 }}>Pronto! Passe este código para quem vai participar: <b className="codigo">{criado.codigo}</b></p>
            <p style={{ margin: "8px 0 0" }}>
              <b>Chave do relatório:</b> <code>{criado.chave}</code>. Ela fica guardada neste aparelho e é a única forma de
              ver o relatório e apagar o grupo. <b>Anote num lugar seguro</b> e não compartilhe.
            </p>
          </div>
        )}
        <form className="form-linha" onSubmit={onCriar}>
          <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: 7º ano B" required maxLength={80} /></label>
          <label>Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select></label>
          {regioes.length > 0 && (
            <label>Bairro/região<select value={regiao} onChange={(e) => setRegiao(e.target.value)}>
              <option value="">Não informar</option>
              {regioes.map((r) => <option key={r} value={r}>{r}</option>)}
            </select></label>
          )}
          <button className="btn btn-primary" type="submit">Criar</button>
        </form>
        <p className="muted small">
          O bairro (opcional, de uma lista fechada) só entra no <a href="/painel/">painel público</a>, somado com os
          outros grupos e sem endereço. Na escola: os alunos não enviam fotos; quem fotografa é o professor. A doação de correções fica desligada no
          modo grupo.
        </p>

        {meus.length > 0 && (
          <>
            <h3 style={{ margin: "18px 0 8px" }}>Grupos que você criou neste aparelho</h3>
            <ul className="guia">
              {meus.map((g) => (
                <li key={g.codigo}>
                  <b>{g.nome}</b> <code>{g.codigo}</code>
                  <a className="btn" href={`/grupo/relatorio/?codigo=${encodeURIComponent(g.codigo)}`}>Relatório</a>
                  <button className="btn-link small" onClick={() => { esquecerMeu(g.codigo); setMeus(meusGrupos()); }}>
                    esquecer neste aparelho</button>
                  <DefinirMeta codigo={g.codigo} chave={g.chave} />
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="small" style={{ marginTop: 14 }}>
          Tem a chave de um grupo criado em outro aparelho? <a href="/grupo/relatorio/">Abrir o relatório com a chave</a>
        </p>
      </section>
    </>
  );
}
