"use client";

import { LIXEIRAS } from "@/lib/categorias";
import { DESCARTE } from "@/lib/descarte";
import { Icone, fundo } from "@/components/Lixeira";

// Exemplos de cada lixeira: os 4 primeiros itens do catálogo que não variam e não confundem
function exemplos(nome: string) {
  const daqui = DESCARTE.filter((it) => it.lixeira === nome && !it.varia);
  return {
    sim: daqui.filter((it) => !it.pegadinha).slice(0, 4).map((it) => it.nome),
  };
}

/** Etiquetas para as lixeiras da escola: uma por página A4, com cor, ícone, padrão e exemplos. */
export default function Etiquetas() {
  return (
    <>
      <div className="nao-imprimir">
        <h1 className="titulo">Etiquetas para as lixeiras</h1>
        <p className="lead muted">
          Uma etiqueta por folha A4. Imprima colorido ou em preto e branco: o padrão (listras, pontos…) e o ícone
          continuam diferenciando as lixeiras.
        </p>
        <p><button className="btn btn-primary" onClick={() => window.print()}>Imprimir</button>{" "}
          <a className="btn" href="/atividades/">Voltar</a></p>
      </div>
      <div className="etiquetas">
        {LIXEIRAS.map((l) => {
          const ex = exemplos(l.name);
          return (
            <section key={l.name} className="etiqueta">
              <div className="etiqueta-topo" style={fundo(l)}>
                <Icone l={l} size={120} />
                <div>
                  <p className="etiqueta-nome">{l.name}</p>
                  <p className="etiqueta-cor">lixeira {l.bin}</p>
                </div>
              </div>
              <div className="etiqueta-corpo">
                <p><b>Vai aqui:</b> {l.resumo}.</p>
                {ex.sim.length > 0 && <p>Exemplos: {ex.sim.join(", ")}.</p>}
                {l.name !== "Orgânico/Rejeito" && l.name !== "Descarte especial" && (
                  <p><b>Antes:</b> esvazie, passe uma água rápida e amasse quando der.</p>
                )}
                {l.name === "Descarte especial" && <p><b>Atenção:</b> não vai na coleta comum. Guarde e leve a um ponto de entrega.</p>}
                <p className="muted">Na dúvida, não jogue no reciclável: pergunte.</p>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
