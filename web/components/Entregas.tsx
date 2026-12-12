"use client";

import { useEffect, useState } from "react";
import { api, type ResumoEntregas } from "@/lib/api";
import { LIXEIRAS, br } from "@/lib/categorias";
import { grupoAtual } from "@/lib/grupo";

const DESTINOS: Record<string, string> = {
  cooperativa: "Cooperativa",
  catador: "Catador(a) autônomo(a)",
  ecoponto: "Ecoponto ou PEV",
  loja: "Loja ou farmácia (logística reversa)",
  outro: "Outro",
};

/** "Entreguei": registra o que chegou a quem recicla (melhoria 5, como o check-in de entrega do Cataki). */
export function RegistrarEntrega({ lugarSugerido, onRegistrada }: { lugarSugerido?: string; onRegistrada?: () => void }) {
  const [destino, setDestino] = useState("cooperativa");
  const [lixeira, setLixeira] = useState(LIXEIRAS[1].name);
  const [peso, setPeso] = useState("");
  const [lugar, setLugar] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (lugarSugerido) setLugar(lugarSugerido); }, [lugarSugerido]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const kg = Number(peso.replace(",", "."));
    if (!(kg > 0)) { setMsg({ ok: false, texto: "Diga o peso aproximado, em kg (ex.: 2,5)." }); return; }
    setBusy(true);
    setMsg(null);
    try {
      await api.registrarEntrega({ destino, lixeira, peso_kg: kg, lugar: lugar.trim() || undefined, grupo: grupoAtual()?.codigo });
      setMsg({ ok: true, texto: `Registrado: ${br(kg, 1)} kg de ${lixeira.toLowerCase()}. Obrigado por levar até quem recicla!` });
      setPeso("");
      onRegistrada?.();
    } catch (err) {
      setMsg({ ok: false, texto: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel entrega" onSubmit={enviar}>
      <h2 className="subtitulo" style={{ marginTop: 0 }}>Entreguei</h2>
      <p className="muted small">Levou material a uma cooperativa, catador ou ponto de entrega? Registre: assim o
        V.E.R.D.E. mostra o que de fato chegou a quem recicla, não só o que foi separado. Não guardamos quem entregou.</p>
      <div className="entrega-campos">
        <label className="small">Para onde{" "}
          <select value={destino} onChange={(e) => setDestino(e.target.value)}>
            {Object.entries(DESTINOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="small">Material{" "}
          <select value={lixeira} onChange={(e) => setLixeira(e.target.value)}>
            {LIXEIRAS.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
          </select>
        </label>
        <label className="small">Peso (kg){" "}
          <input inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} placeholder="2,5" size={6} />
        </label>
        <label className="small">Nome do lugar (opcional){" "}
          <input value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Ex.: Cooperativa Recicla" maxLength={80} />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Registrando..." : "Registrar entrega"}</button>
      </div>
      <p className="muted small">Não sabe o peso? Uma sacola de mercado cheia de latinhas pesa cerca de 0,5 kg; de papel, 1 a 2 kg.</p>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.texto}</p>}
    </form>
  );
}

/** O que já foi entregue (página Impacto). */
export function ResumoDeEntregas({ days, atualizar = 0 }: { days?: number; atualizar?: number }) {
  const [r, setR] = useState<ResumoEntregas | null>(null);
  useEffect(() => { api.entregas(days).then(setR).catch(() => setR(null)); }, [days, atualizar]);
  if (!r || r.entregas === 0) return null;
  return (
    <div className="panel">
      <p style={{ fontWeight: 650, margin: "0 0 8px" }}>Entregue a quem recicla</p>
      <p className="headline" style={{ margin: "0 0 10px" }}>
        {br(r.peso_kg, 1)} kg em {r.entregas} {r.entregas === 1 ? "entrega" : "entregas"}
        {r.para_cooperativas_kg > 0 && <>, <em>{br(r.para_cooperativas_kg, 1)} kg direto para cooperativas e catadores</em></>}.
      </p>
      <div className="legend">
        {LIXEIRAS.filter((l) => r.por_lixeira[l.name]).map((l) => (
          <span key={l.name}><span className="dot" style={{ background: l.hex }} />{l.name} · {br(r.por_lixeira[l.name], 1)} kg</span>
        ))}
      </div>
      {r.ultimas.length > 0 && (
        <ul className="small muted" style={{ marginTop: 10 }}>
          {r.ultimas.slice(0, 5).map((u, i) => (
            <li key={i}>{new Date(u.ts).toLocaleDateString("pt-BR")}: {br(u.peso_kg, 1)} kg de {u.lixeira.toLowerCase()} para{" "}
              {u.lugar ?? DESTINOS[u.destino]?.toLowerCase() ?? u.destino}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
