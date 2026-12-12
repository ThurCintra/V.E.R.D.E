"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { LIXEIRAS } from "@/lib/categorias";

/** Não achou o item? Sugira a ficha (biblioteca colaborativa, melhoria 4). Fica pendente até a revisão. */
export default function SugerirFicha({ nomeInicial = "", cidade = "" }: { nomeInicial?: string; cidade?: string }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState(nomeInicial);
  const [lixeira, setLixeira] = useState("");
  const [antes, setAntes] = useState("");
  const [porque, setPorque] = useState("");
  const [soCidade, setSoCidade] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  if (!aberto) {
    return (
      <button className="btn" type="button" onClick={() => { setNome(nomeInicial); setAberto(true); }}>
        Sugerir uma ficha para &quot;{nomeInicial || "este item"}&quot;
      </button>
    );
  }
  if (msg?.ok) return <p className="ok" role="status">{msg.texto}</p>;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim() || !lixeira) { setMsg({ ok: false, texto: "Diga o nome do item e a lixeira." }); return; }
    try {
      await api.sugerir({ nome: nome.trim(), lixeira, antes: antes.trim() || undefined, porque: porque.trim() || undefined,
        cidade: soCidade && cidade ? cidade : undefined });
      setMsg({ ok: true, texto: "Obrigado! A sugestão vai ser conferida por alguém do projeto antes de aparecer na busca." });
    } catch (err) {
      setMsg({ ok: false, texto: (err as Error).message });
    }
  }

  return (
    <form className="panel sugerir" onSubmit={enviar}>
      <p className="small" style={{ marginTop: 0 }}><b>Sugira a ficha.</b> Se souber (de uma cooperativa, da prefeitura ou da
        embalagem), diga em qual lixeira vai e o que fazer antes. A sugestão é revisada antes de aparecer para todos.</p>
      <div className="entrega-campos">
        <label className="small">Item <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} /></label>
        <label className="small">Lixeira{" "}
          <select value={lixeira} onChange={(e) => setLixeira(e.target.value)} required>
            <option value="">escolha...</option>
            {LIXEIRAS.map((l) => <option key={l.name} value={l.name}>{l.name} ({l.bin})</option>)}
          </select>
        </label>
      </div>
      <label className="small campo-largo">O que fazer antes de jogar (opcional)
        <input value={antes} onChange={(e) => setAntes(e.target.value)} maxLength={300} placeholder="Ex.: esvazie e enxágue" />
      </label>
      <label className="small campo-largo">Por quê, ou onde você soube (opcional)
        <input value={porque} onChange={(e) => setPorque(e.target.value)} maxLength={300} placeholder="Ex.: a cooperativa do bairro aceita" />
      </label>
      {cidade && (
        <label className="small"><input type="checkbox" checked={soCidade} onChange={(e) => setSoCidade(e.target.checked)} />{" "}
          Vale só em {cidade}</label>
      )}
      <p style={{ display: "flex", gap: 10 }}>
        <button className="btn btn-primary" type="submit">Enviar sugestão</button>
        <button className="btn" type="button" onClick={() => setAberto(false)}>Cancelar</button>
      </p>
      {msg && <p className="error" role="alert">{msg.texto}</p>}
    </form>
  );
}
