"use client";

import { useEffect, useState } from "react";
import { definirServidor, noAppNativo, servidor } from "@/lib/api";

/** Só no app de Android: o endereço do servidor que analisa as fotos (a busca, as dicas e as atividades funcionam
 *  sem ele). Ex.: o site público, o servidor da escola ou http://192.168.0.10:8000 de um computador da mesma rede. */
export default function Servidor({ semConexao }: { semConexao: boolean }) {
  const [noApp, setNoApp] = useState(false);
  const [url, setUrl] = useState("");
  const [aberto, setAberto] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => { setNoApp(noAppNativo()); setUrl(servidor()); }, []);
  useEffect(() => { if (semConexao) setAberto(true); }, [semConexao]);
  if (!noApp) return null;

  async function testar(e: React.FormEvent) {
    e.preventDefault();
    const alvo = url.trim().replace(/\/$/, "");
    if (!/^https?:\/\//.test(alvo)) { setMsg({ ok: false, texto: "Comece com http:// ou https://" }); return; }
    try {
      const r = await fetch(`${alvo}/api/health`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error();
      definirServidor(alvo);
      setMsg({ ok: true, texto: "Conectado. Já pode analisar fotos." });
      setTimeout(() => location.reload(), 800);
    } catch {
      setMsg({ ok: false, texto: "Não consegui falar com esse servidor. Confira o endereço e se o aparelho está na mesma rede." });
    }
  }

  if (!aberto) {
    return <p className="small muted">Servidor: {servidor() || "não definido"} · <button className="btn-link" onClick={() => setAberto(true)}>trocar</button></p>;
  }
  return (
    <form className="panel" onSubmit={testar} style={{ marginTop: 14 }}>
      <p className="small" style={{ marginTop: 0 }}><b>Servidor do V.E.R.D.E.</b> A análise das fotos roda num servidor. Informe o
        endereço (o site público, o da sua escola ou um computador da mesma rede com o V.E.R.D.E. aberto). A busca, as dicas e as
        atividades funcionam sem ele.</p>
      <div className="perguntar-linha">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://... ou http://192.168.0.10:8000" inputMode="url" />
        <button className="btn btn-primary" type="submit">Conectar</button>
      </div>
      {msg && <p className={msg.ok ? "ok" : "error"}>{msg.texto}</p>}
    </form>
  );
}
