"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Config, type Retrain, type Summary } from "@/lib/api";

/** Anel com quantos exemplos já existem (ou o andamento do treino). */
function Ring({ value, label, sub }: { value: number; label: string; sub: string }) {
  const R = 100, C = 2 * Math.PI * R;
  return (
    <svg className="ring" viewBox="0 0 240 240" role="img" aria-label={`${label} ${sub}`}>
      <circle cx={120} cy={120} r={R} fill="none" stroke="currentColor" opacity={0.1} strokeWidth={18} />
      <circle cx={120} cy={120} r={R} fill="none" stroke="var(--accent)" strokeWidth={18} strokeLinecap="round"
        strokeDasharray={`${Math.min(1, value) * C} ${C}`} transform="rotate(-90 120 120)" />
      <text x={120} y={122} textAnchor="middle" fontSize={44} fontWeight={800} fill="currentColor">{label}</text>
      <text x={120} y={152} textAnchor="middle" fontSize={14} fill="currentColor" opacity={0.6}>{sub}</text>
    </svg>
  );
}

export default function Ensinar() {
  const [config, setConfig] = useState<Config | null>(null);
  const [s, setS] = useState<Summary | null>(null);
  const [job, setJob] = useState<Retrain | null>(null);
  const [models, setModels] = useState<{ model: string; detector: string; texture: string | null } | null>(null);
  const [review, setReview] = useState<{ enabled: boolean; count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);

  const refresh = useCallback(() => {
    api.summary().then(setS).catch((e) => setError(e.message));
    api.retrainStatus().then(setJob).catch(() => undefined);
  }, []);

  useEffect(() => {
    api.config().then(setConfig).catch((e) => setError(e.message));
    api.health().then(setModels).catch(() => undefined);
    api.review().then(setReview).catch(() => undefined);
    refresh();
  }, [refresh]);

  useEffect(() => {  // acompanha o treino enquanto ele roda
    if (!job?.running) return;
    const id = setInterval(() => api.retrainStatus().then((j) => { setJob(j); if (!j.running) refresh(); }), 2000);
    return () => clearInterval(id);
  }, [job?.running, refresh]);

  if (config?.public) {
    return (
      <div className="teach">
        <Ring value={0} label="—" sub="no site" />
        <div>
          <h1 style={{ fontSize: "2.4rem" }}>Ensinar o V.E.R.D.E.</h1>
          <p className="muted" style={{ fontSize: "1.1rem" }}>No site, as correções só ajudam se você marcar a doação ao
            registrar. Para treinar com as suas próprias correções, use o{" "}
            <a href={config.desktop_app_url}>aplicativo para Windows</a>.</p>
        </div>
      </div>
    );
  }

  const ready = s ? s.usable >= s.minimum : false;
  return (
    <div className="teach">
      {job?.running
        ? <Ring value={job.epoch / Math.max(1, job.total)} label={`${job.epoch}/${job.total}`} sub="aprendendo" />
        : <Ring value={s ? s.usable / Math.max(1, s.minimum) : 0} label={`${s?.usable ?? 0}`}
            sub={ready ? "exemplos: pode treinar" : `de ${s?.minimum ?? 5} para treinar`} />}
      <div>
        <h1 style={{ fontSize: "2.4rem" }}>Ensinar o V.E.R.D.E.</h1>
        <p className="muted" style={{ fontSize: "1.1rem", maxWidth: "36rem" }}>Cada vez que você move um item para a
          lixeira certa, isso vira um exemplo. Com eles, o sistema aprende a acertar mais na sua câmera.</p>
        {error && <p className="error">{error}</p>}
        {s && (
          <div className="facts">
            <span><b>{s.errors}</b><span className="muted">erros corrigidos</span></span>
            <span><b>{s.total - s.errors}</b><span className="muted">acertos confirmados</span></span>
          </div>
        )}
        {!job?.running && (
          <button className="btn btn-primary btn-big" disabled={!ready} onClick={async () => {
            setError(null);
            try { setJob(await api.retrain()); } catch (e) { setError((e as Error).message); }
          }}>Treinar agora</button>
        )}
        {job && !job.running && job.error && <p className="error">Não foi possível treinar: {job.error}</p>}
        {job && !job.running && job.result && (
          <p style={{ fontWeight: 650 }}>{job.result.accepted
            ? `Pronto: o sistema agora usa o que você ensinou (${(job.result.new_test_accuracy * 100).toFixed(1)}% de acerto de referência).`
            : "O modelo novo não ficou melhor, então o atual foi mantido. Corrija mais exemplos e tente de novo."}</p>
        )}
        {s?.can_undo && !job?.running && (
          <p>{undone ? <span className="muted">Modelo anterior restaurado.</span>
            : <button className="btn-link" onClick={async () => {
                try { await api.undo(); setUndone(true); refresh(); } catch (e) { setError((e as Error).message); }
              }}>Voltar ao modelo anterior</button>}</p>
        )}
        <details style={{ marginTop: 28 }}>
          <summary>Detalhes técnicos</summary>
          <div className="muted small" style={{ marginTop: 10, display: "grid", gap: 6 }}>
            {models && <span>Detector: <code>{models.model}</code> ({models.detector}) · textura: <code>{models.texture ?? "desligado"}</code></span>}
            {review?.enabled && <span>{review.count} foto(s) duvidosa(s) guardada(s){review.count > 0 && <> ·{" "}
              <a href={api.url("/review/export")}>baixar (.zip)</a></>}</span>}
          </div>
        </details>
        <p className="muted small" style={{ marginTop: 18 }}>
          Fichas e embalagens que os visitantes ensinaram: <a href="/revisar/">revisar contribuições</a>.
        </p>
      </div>
    </div>
  );
}
