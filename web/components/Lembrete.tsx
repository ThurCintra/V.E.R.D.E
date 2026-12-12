"use client";

import { useEffect, useState } from "react";
import { avisoSalvo, desligarAviso, ligarAviso, linkGoogleAgenda } from "@/lib/aviso";

const DIAS = [
  { id: "MO", nome: "segunda" }, { id: "TU", nome: "terça" }, { id: "WE", nome: "quarta" }, { id: "TH", nome: "quinta" },
  { id: "FR", nome: "sexta" }, { id: "SA", nome: "sábado" }, { id: "SU", nome: "domingo" },
];
const JS_DIA: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

const dois = (n: number) => String(n).padStart(2, "0");

/** Data/hora local no formato do iCalendar (sem fuso: o calendário usa o do aparelho). */
function ical(d: Date) {
  return `${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}T${dois(d.getHours())}${dois(d.getMinutes())}00`;
}

/** O arquivo .ics: um evento semanal, com aviso 12 horas antes (na noite anterior) para separar o reciclável. */
export function gerarIcs(dias: string[], hora: string, agora = new Date()): string {
  const [h, m] = hora.split(":").map(Number);
  const primeiro = new Date(agora);
  primeiro.setHours(h, m, 0, 0);
  // a próxima ocorrência: um dos dias escolhidos, a partir de agora (no máximo 2 semanas à frente)
  const escolhido = () => dias.some((d) => JS_DIA[d] === primeiro.getDay());
  for (let i = 0; i < 14 && (primeiro < agora || !escolhido()); i++) primeiro.setDate(primeiro.getDate() + 1);
  const fim = new Date(primeiro.getTime() + 60 * 60 * 1000);
  const uid = `coleta-${dias.join("")}-${hora.replace(":", "")}@verde`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//V.E.R.D.E.//Lembrete da coleta//PT-BR", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${agora.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, `DTSTART:${ical(primeiro)}`, `DTEND:${ical(fim)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${dias.join(",")}`,
    "SUMMARY:Coleta seletiva",
    "DESCRIPTION:Separe o reciclável (limpo e seco) e ponha para fora antes do caminhão passar.",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Amanhã tem coleta seletiva", "TRIGGER:-PT12H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

/** Lembrete do dia da coleta. O V.E.R.D.E. não sabe o calendário do seu bairro: a pessoa informa o que a prefeitura
 * divulga, e o app só gera o lembrete. */
export default function Lembrete() {
  const [dias, setDias] = useState<string[]>([]);
  const [hora, setHora] = useState("08:00");
  const [quando, setQuando] = useState<"vespera" | "dia">("vespera");
  const [avisoLigado, setAvisoLigado] = useState(false);
  const [msgAviso, setMsgAviso] = useState<string | null>(null);

  useEffect(() => {
    const a = avisoSalvo();
    if (a) { setDias(a.dias); setHora(a.hora); setQuando(a.quando); setAvisoLigado(true); }
  }, []);

  async function avisar() {
    setMsgAviso(null);
    const r = await ligarAviso({ dias, hora, quando });
    if (r === "ok") { setAvisoLigado(true); setMsgAviso("Pronto: este aparelho vai avisar. Com o site instalado, avisa mesmo com ele fechado."); }
    else if (r === "negado") setMsgAviso("O navegador não deixou mostrar notificações. Libere nas configurações do site ou use o calendário.");
    else setMsgAviso("Este navegador não mostra notificações. Use o calendário (.ics ou Google Agenda).");
  }

  function baixar() {
    const blob = new Blob([gerarIcs(dias, hora)], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "coleta-seletiva.ics";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <h2 className="subtitulo" style={{ marginTop: 0 }}>Lembrete do dia da coleta</h2>
      <p className="small muted">
        O V.E.R.D.E. não sabe o calendário do seu bairro e não inventa o dia. Confira com a prefeitura em que dias e a
        que horas a coleta seletiva passa e marque abaixo: o lembrete vai para o calendário do seu celular ou computador.
      </p>
      <fieldset className="dias">
        <legend className="small">Dias da coleta seletiva</legend>
        {DIAS.map((d) => (
          <label key={d.id}>
            <input type="checkbox" checked={dias.includes(d.id)}
              onChange={(e) => setDias(e.target.checked ? [...dias, d.id] : dias.filter((x) => x !== d.id))} />
            {d.nome}
          </label>
        ))}
      </fieldset>
      <div className="form-linha">
        <label>Horário<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} required /></label>
        <button className="btn btn-primary" disabled={!dias.length || !hora} onClick={baixar}>Baixar lembrete (.ics)</button>
      </div>
      <p className="small muted">Avisa 12 horas antes. Se a prefeitura mudar o dia, apague o lembrete do calendário e gere outro.</p>

      <h3 className="small" style={{ margin: "16px 0 6px" }}>Outros jeitos de ser lembrado</h3>
      <div className="form-linha">
        <a className={`btn${dias.length ? "" : " desligado"}`} aria-disabled={!dias.length}
          href={dias.length ? linkGoogleAgenda(dias, hora) : undefined} target="_blank" rel="noreferrer">
          Pôr no Google Agenda (avisa por e-mail ou celular)</a>
      </div>
      <div className="form-linha" style={{ marginTop: 10 }}>
        <label>Avisar neste aparelho<select value={quando} onChange={(e) => setQuando(e.target.value as "vespera" | "dia")}>
          <option value="vespera">na véspera, à noite</option>
          <option value="dia">no dia, 2 horas antes</option>
        </select></label>
        <button className="btn" disabled={!dias.length || !hora} onClick={avisar}>{avisoLigado ? "Atualizar o aviso" : "Ligar o aviso"}</button>
        {avisoLigado && <button className="btn-link small" onClick={async () => { await desligarAviso(); setAvisoLigado(false); setMsgAviso("Aviso desligado."); }}>
          desligar</button>}
      </div>
      {msgAviso && <p className="small" role="status">{msgAviso}</p>}
      <p className="small muted">
        O aviso deste aparelho não passa por servidor nenhum: o próprio navegador confere a hora. Com o site instalado no
        Chrome ou no Edge ele avisa mesmo fechado, mas o navegador pode atrasar algumas horas; nos outros, avisa quando você
        abre o V.E.R.D.E. Para hora exata, prefira o calendário. O Google Agenda manda e-mail ou notificação conforme as
        configurações da sua conta Google (site externo). Lembrete por SMS ainda não existe: precisaria de um serviço pago.
      </p>
    </section>
  );
}
