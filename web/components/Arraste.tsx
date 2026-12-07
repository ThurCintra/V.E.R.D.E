"use client";

import { useState } from "react";
import { LIXEIRAS, falaLixeira } from "@/lib/categorias";
import { lixeiraDe, type ItemDescarte } from "@/lib/descarte";
import { Icone, fundo } from "@/components/Lixeira";
import { enviarAtividade } from "@/lib/grupo";

/** "Arraste o lixo para a lixeira": vários itens de uma vez. Também funciona sem arrastar (toque no item e depois
 * na lixeira), para teclado, leitor de tela e projetor com um só mouse. */
export default function Arraste({ itens, onNova }: { itens: ItemDescarte[]; onNova: () => void }) {
  const [onde, setOnde] = useState<Record<string, string>>({});
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [conferido, setConferido] = useState(false);
  const soltos = itens.filter((it) => !onde[it.id]);
  const acertos = itens.filter((it) => onde[it.id] === lixeiraDe(it).name).length;

  function largar(id: string, lixeira: string) {
    setOnde((o) => ({ ...o, [id]: lixeira }));
    setEscolhido(null);
    setConferido(false);
  }

  return (
    <div className="arraste">
      <p className="muted">
        Arraste cada item para a lixeira certa, ou toque no item e depois na lixeira. {soltos.length ? `Faltam ${soltos.length}.` : "Pronto!"}
      </p>
      <div className="arraste-itens" aria-label="Itens para separar">
        {soltos.map((it) => (
          <button key={it.id} className={`arraste-item ${escolhido === it.id ? "on" : ""}`} draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", it.id)}
            onClick={() => setEscolhido(escolhido === it.id ? null : it.id)} aria-pressed={escolhido === it.id}>
            {it.nome}
          </button>
        ))}
      </div>
      <div className="arraste-lixeiras">
        {LIXEIRAS.map((l) => {
          const dentro = itens.filter((it) => onde[it.id] === l.name);
          return (
            <section key={l.name} className="arraste-lixeira" onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); largar(e.dataTransfer.getData("text/plain"), l.name); }}
              aria-label={`${falaLixeira(l)}: ${dentro.length} ${dentro.length === 1 ? "item" : "itens"}`}>
              <button className="arraste-boca" style={fundo(l)} disabled={!escolhido}
                onClick={() => escolhido && largar(escolhido, l.name)}
                aria-label={escolhido ? `Pôr na ${falaLixeira(l)}` : falaLixeira(l)}>
                <Icone l={l} size={24} /> {l.name === "Descarte especial" ? "Especial" : l.name.split("/")[0]}
              </button>
              <ul>
                {dentro.map((it) => {
                  const certo = lixeiraDe(it).name === l.name;
                  return (
                    <li key={it.id} className={conferido ? (certo ? "certo" : "errado") : ""}>
                      <span>{conferido && (certo ? "✓ " : "✗ ")}{it.nome}</span>
                      {!conferido && <button className="btn-link small" onClick={() => setOnde((o) => { const n = { ...o }; delete n[it.id]; return n; })}
                        aria-label={`Tirar ${it.nome} da lixeira`}>tirar</button>}
                      {conferido && !certo && <small> vai na {lixeiraDe(it).bin}</small>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginTop: 18 }}>
        <button className="btn btn-primary" disabled={soltos.length > 0} onClick={() => {
          setConferido(true);
          enviarAtividade("arraste", acertos, itens.length, itens.filter((it) => onde[it.id] !== lixeiraDe(it).name).map((it) => it.id));
        }}>Conferir</button>
        <button className="btn" onClick={() => { setOnde({}); setConferido(false); onNova(); }}>Outra rodada</button>
        {conferido && <span role="status" style={{ fontWeight: 700 }}>{acertos} de {itens.length} no lugar certo.</span>}
      </div>
    </div>
  );
}
