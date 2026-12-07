"use client";

import { useState } from "react";
import { LIXEIRAS } from "@/lib/categorias";
import { lixeiraDe, type ItemDescarte } from "@/lib/descarte";
import { Icone, fundo } from "@/components/Lixeira";

type Props = {
  itens: ItemDescarte[];
  /** Ao terminar: acertos e os ids errados */
  onFim: (acertos: number, erros: string[]) => void;
  /** No teste, não mostra a resposta certa (para não ensinar no meio da medição) */
  semGabarito?: boolean;
};

/** Um item por vez: em qual lixeira vai? Serve no celular e no projetor (letra grande). */
export default function Quiz({ itens, onFim, semGabarito = false }: Props) {
  const [i, setI] = useState(0);
  const [resposta, setResposta] = useState<string | null>(null);
  const [acertos, setAcertos] = useState(0);
  const [erros, setErros] = useState<string[]>([]);
  const it = itens[i];
  const certa = lixeiraDe(it);
  const acertou = resposta === certa.name;

  function responder(nome: string) {
    if (resposta) return;
    const ok = nome === certa.name;
    const a = acertos + (ok ? 1 : 0);
    const e = ok ? erros : [...erros, it.id];
    setResposta(nome);
    setAcertos(a);
    setErros(e);
    if (semGabarito) setTimeout(() => avancar(a, e), 350);  // no teste, segue sem mostrar a resposta
  }

  function avancar(a = acertos, e = erros) {
    if (i + 1 >= itens.length) {
      onFim(a, e);
      return;
    }
    setI(i + 1);
    setResposta(null);
  }

  return (
    <div className="quiz">
      <p className="quiz-n muted">{i + 1} de {itens.length}</p>
      <p className="quiz-item">{it.nome}</p>
      <p className="muted">Em qual lixeira vai?</p>
      <div className="quiz-opcoes" role="group" aria-label="Lixeiras">
        {LIXEIRAS.map((l) => {
          const marcada = resposta === l.name;
          const mostrar = resposta && !semGabarito && (l.name === certa.name || marcada);
          return (
            <button key={l.name} className={`quiz-op ${mostrar ? (l.name === certa.name ? "certa" : "errada") : ""}`}
              style={fundo(l)} onClick={() => responder(l.name)} disabled={!!resposta}
              aria-pressed={marcada}>
              <Icone l={l} size={28} />
              <span>{l.name === "Descarte especial" ? "Especial" : l.name.split("/")[0]}</span>
              <small>{l.bin}</small>
            </button>
          );
        })}
      </div>
      {resposta && !semGabarito && (
        <div className="quiz-feedback" role="status">
          <p className="quiz-veredito">{acertou ? "Isso!" : `Quase: vai na lixeira ${certa.bin} (${certa.name}).`}</p>
          {it.porque && <p>{it.porque}</p>}
          {it.antes && <p><b>Antes de jogar:</b> {it.antes}</p>}
          {it.partes && <p><b>Separe as partes:</b> {it.partes}</p>}
          <button className="btn btn-primary btn-big" onClick={() => avancar()} autoFocus>
            {i + 1 >= itens.length ? "Ver resultado" : "Próximo item"}
          </button>
        </div>
      )}
    </div>
  );
}
