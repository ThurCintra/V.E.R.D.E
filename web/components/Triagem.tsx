"use client";

import { useEffect, useState } from "react";
import { api, type Config, type DetectResult } from "@/lib/api";
import { CATEGORIAS, NAO_RESIDUO, categoria } from "@/lib/categorias";
import { cropBox, loadImage } from "@/lib/imagem";

type Props = { photoUrl: string; result: DetectResult; config: Config | null; onNew: () => void };

const FORA = { name: NAO_RESIDUO, bin: "fora", hex: "#8a938d", ink: "#ffffff" };
const LANES = [...CATEGORIAS, FORA];

function sessionId() {
  try {
    const id = sessionStorage.getItem("verde-sessao") ?? crypto.randomUUID();
    sessionStorage.setItem("verde-sessao", id);
    return id;
  } catch {
    return "web";
  }
}

/** O resultado como uma triagem: uma coluna por lixeira, cada objeto um cartão. Para corrigir, arraste o cartão
 * para outra coluna (ou escolha no menu do cartão). */
export default function Triagem({ photoUrl, result, config, onNew }: Props) {
  const dets = result.detections;
  const [place, setPlace] = useState<string[]>(() => dets.map((d) => d.category));
  const [crops, setCrops] = useState<{ blob: Blob; url: string }[]>([]);
  const [over, setOver] = useState<string | null>(null);
  const [donate, setDonate] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadImage(photoUrl).then(async (img) => {
      const pieces = await Promise.all(dets.map((d) => cropBox(img, d.box)));
      if (alive) setCrops(pieces);
    });
    return () => { alive = false; };
  }, [photoUrl, dets]);

  async function move(i: number, lane: string) {
    if (place[i] === lane) return;
    setPlace((p) => p.map((c, k) => (k === i ? lane : c)));
    setSaved(false);
    if (lane === dets[i].category || !crops[i]) return;
    try {
      await api.correct(crops[i].blob, dets[i], lane, donate, sessionId());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const kept = dets.map((d, i) => ({ ...d, category: place[i] })).filter((d) => d.category !== NAO_RESIDUO);
  const binsUsed = new Set(kept.map((d) => d.category)).size;

  async function register() {
    try {
      await api.register(kept.map(({ label, category, confidence, weight_g }) => ({ label, category, confidence, weight_g })));
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const W = result.image.width, H = result.image.height, s = Math.max(W, H) / 200;
  return (
    <>
      <div className="sort-head">
        <div>
          <h2>{dets.length ? `${kept.length} ${kept.length === 1 ? "item" : "itens"}, ${binsUsed} ${binsUsed === 1 ? "lixeira" : "lixeiras"}` : "Nenhum resíduo na foto"}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {dets.length ? "Algum no lugar errado? Arraste o cartão para a lixeira certa." : "Tente uma foto mais de perto, com boa luz."}
          </p>
        </div>
        <button className="btn" onClick={onNew}>Nova foto</button>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="sort">
        <div className="photo">
          <img src={photoUrl} alt="A foto analisada, com os itens numerados" />
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
            {dets.map((d, i) => {
              const lane = LANES.find((l) => l.name === place[i]) ?? FORA;
              const cx = d.box.x1 + s * 9, cy = d.box.y1 + s * 9;
              return (
                <g key={i} opacity={place[i] === NAO_RESIDUO ? 0.35 : 1}>
                  <rect x={d.box.x1} y={d.box.y1} width={d.box.x2 - d.box.x1} height={d.box.y2 - d.box.y1}
                    fill="none" stroke={lane.hex} strokeWidth={s * 1.2} rx={s * 3} />
                  <circle cx={cx} cy={cy} r={s * 7} fill={lane.hex} />
                  <text x={cx} y={cy + s * 2.6} fontSize={s * 8} fontWeight={800} textAnchor="middle" fill={lane.ink}>{i + 1}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lanes">
          {LANES.map((lane) => {
            const here = dets.map((d, i) => ({ d, i })).filter(({ i }) => place[i] === lane.name);
            return (
              <section key={lane.name} className={`lane ${here.length ? "" : "empty"} ${over === lane.name ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(lane.name); }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); move(Number(e.dataTransfer.getData("text/plain")), lane.name); }}
                aria-label={lane === FORA ? "Não é resíduo" : `Lixeira ${lane.bin}: ${lane.name}`}>
                <div className="lane-head" style={{ background: lane.hex, color: lane.ink }}>
                  <span>{lane === FORA ? "Não é resíduo" : <>Lixeira {lane.bin}<br /><small style={{ fontWeight: 500 }}>{lane.name}</small></>}</span>
                  <span className="n">{here.length || ""}</span>
                </div>
                <div className="lane-body">
                  {here.length === 0 && <div className="none">vazia</div>}
                  {here.map(({ d, i }) => {
                    const top = Math.max(...Object.values(d.probs ?? { x: d.confidence }));
                    return (
                      <div key={i} className="obj" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}>
                        {crops[i] ? <img src={crops[i].url} alt="" /> : <div className="ph" />}
                        <div>
                          <b><span className="num" style={{ background: lane.hex, color: lane.ink }}>{i + 1}</span>
                            {d.name.charAt(0).toUpperCase() + d.name.slice(1)}</b>
                          <span className="muted small">{Math.round(top * 100)}% de certeza</span>
                          <select aria-label={`Mover o item ${i + 1} para outra lixeira`} value={place[i]}
                            onChange={(e) => move(i, e.target.value)}>
                            {LANES.map((l) => <option key={l.name} value={l.name}>{l === FORA ? "Não é resíduo" : `Lixeira ${l.bin}`}</option>)}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {kept.length > 0 && (
        <div className="footer-bar">
          {config?.donations ? (
            <label className="small muted" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={donate} onChange={(e) => setDonate(e.target.checked)} />
              Doar as minhas correções para ensinar o V.E.R.D.E. (só o recorte do objeto)
            </label>
          ) : <span className="muted small">Ao registrar, os itens entram no seu impacto.</span>}
          {saved ? <span style={{ fontWeight: 650 }}>Registrado no seu impacto</span>
            : <button className="btn btn-primary" onClick={register}>Registrar {kept.length} {kept.length === 1 ? "item" : "itens"}</button>}
        </div>
      )}
    </>
  );
}
