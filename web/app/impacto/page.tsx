"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type Impact, type Record_ } from "@/lib/api";
import { LIXEIRAS, br } from "@/lib/categorias";
import { Icone } from "@/components/Lixeira";
import { ResumoDeEntregas } from "@/components/Entregas";

const PERIODS = [
  { label: "7 dias", days: 7 },
  { label: "30 dias", days: 30 },
  { label: "Este ano", days: 0 },
  { label: "Tudo", days: undefined },
] as const;

function daysThisYear() {
  const now = new Date();
  return Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 86400000) || 1;
}

/** Itens por dia, empilhados pela cor da lixeira. */
function PorDia({ records }: { records: Record_[] }) {
  const days = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    for (const r of records) {
      const day = new Date(r.ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      const row = map.get(day) ?? {};
      row[r.category] = (row[r.category] ?? 0) + 1;
      map.set(day, row);
    }
    return [...map.entries()];
  }, [records]);
  const max = Math.max(1, ...days.map(([, row]) => Object.values(row).reduce((a, b) => a + b, 0)));
  const W = 900, H = 180, gap = 8, bw = Math.min(48, (W - gap * days.length) / Math.max(1, days.length));
  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} width="100%" role="img" aria-label="Itens separados por dia">
      {days.map(([day, row], i) => {
        let y = H;
        const x = i * (bw + gap);
        return (
          <g key={day}>
            {LIXEIRAS.map((c) => {
              const n = row[c.name] ?? 0;
              if (!n) return null;
              const h = (n / max) * (H - 6);
              y -= h;
              return <rect key={c.name} x={x} y={y} width={bw} height={h - 1} rx={3} fill={c.hex}><title>{`${day}: ${n} de ${c.name}`}</title></rect>;
            })}
            <text x={x + bw / 2} y={H + 16} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.6}>{day}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Impacto() {
  const [period, setPeriod] = useState(1);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [records, setRecords] = useState<Record_[]>([]);
  const [error, setError] = useState<string | null>(null);
  const p = PERIODS[period];
  const days = p.days === 0 ? daysThisYear() : p.days;

  useEffect(() => {
    setError(null);
    Promise.all([api.impact(days), api.history(days)])
      .then(([i, r]) => { setImpact(i); setRecords(r); })
      .catch((e) => setError(e.message));
  }, [days]);

  const t = impact?.total, eq = impact?.equivalents;
  const parts = LIXEIRAS.map((c) => ({ ...c, n: records.filter((r) => r.category === c.name).length })).filter((c) => c.n);
  return (
    <>
      <div className="periods">
        {PERIODS.map((x, i) => (
          <button key={x.label} className={i === period ? "on" : ""} onClick={() => setPeriod(i)}>{x.label}</button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {t && eq && (t.items === 0 ? (
        <>
          <p className="headline">Nada registrado ainda.</p>
          <p className="muted" style={{ fontSize: "1.1rem" }}>Separe uma foto e toque em <b>Registrar</b>: o que você separar aparece aqui.</p>
        </>
      ) : (
        <>
          <p className="headline">Você separou {t.items} {t.items === 1 ? "item" : "itens"} e evitou cerca de <em>{br(t.co2_kg, 2)} kg de CO₂</em>.</p>
          <p className="estimativa"><b>Estimativa (ordem de grandeza), não medição.</b> O peso de cada item é uma média e
            os fatores vêm de referências; o valor real pode ser metade ou o dobro. <a href="/metodologia/#impacto">Como é calculado</a></p>
          <div className="split" aria-label="Itens por lixeira">
            {parts.map((c) => <span key={c.name} title={`${c.name}: ${c.n}`} style={{ width: `${(c.n / t.items) * 100}%`, background: c.hex }} />)}
          </div>
          <div className="legend">
            {parts.map((c) => <span key={c.name}><span className="dot" style={{ background: c.hex }} /><Icone l={c} size={16} />{c.name} · {c.n}</span>)}
          </div>
          <div className="eqs">
            <div><div className="v">~{br(eq.car_km)} km</div><span className="muted">sem usar o carro <span className="tag">estimativa</span></span></div>
            <div><div className="v">~{br(t.energy_kwh, 2)} kWh</div><span className="muted">de energia, {br(eq.home_days)} dias de uma casa <span className="tag">estimativa</span></span></div>
            <div><div className="v">~{br(t.water_l)} L</div><span className="muted">de água, {br(eq.showers)} banhos de 8 minutos <span className="tag">estimativa</span></span></div>
          </div>
          <div className="panel">
            <p style={{ fontWeight: 650, margin: "0 0 14px" }}>Dia a dia</p>
            <PorDia records={records} />
          </div>
          <ResumoDeEntregas days={days || undefined} />
          <p style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 22 }}>
            <a className="btn btn-primary" href={api.url(`/report.pdf${days ? `?days=${days}` : ""}`)}>Baixar relatório (PDF)</a>
            <a className="btn" href={api.url(`/report.csv${days ? `?days=${days}` : ""}`)}>Planilha (CSV)</a>
          </p>
          <p className="muted small">Pesos e fatores são estimativas médias (EPA WARM e CEMPRE). <a href="/metodologia/">Metodologia</a> · <a href="/painel/">Painel público e dados abertos</a></p>
        </>
      ))}
    </>
  );
}
