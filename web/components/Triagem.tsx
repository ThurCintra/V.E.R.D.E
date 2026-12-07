"use client";

import { useEffect, useState } from "react";
import { api, type Config, type DetectResult, type Detection } from "@/lib/api";
import { FORA, LIXEIRAS, NAO_RESIDUO, OPCOES, certeza, falaLixeira, type Lixeira } from "@/lib/categorias";
import { alertaPara, dicaPara } from "@/lib/descarte";
import { cropBox, loadImage } from "@/lib/imagem";
import { Icone, fundo } from "@/components/Lixeira";
import Doacao from "@/components/Doacao";
import { falar, podeFalar } from "@/lib/voz";
import { registrar } from "@/lib/fila";
import { grupoAtual, type GrupoAtual } from "@/lib/grupo";

type Props = { photoUrl: string; result: DetectResult; config: Config | null; onNew: () => void; segundos?: number; grupo?: boolean };

const LANES: Lixeira[] = [...LIXEIRAS, FORA];

function sessionId() {
  try {
    const id = sessionStorage.getItem("verde-sessao") ?? crypto.randomUUID();
    sessionStorage.setItem("verde-sessao", id);
    return id;
  } catch {
    return "web";
  }
}

const certezaDe = (d: Detection) => Math.max(...Object.values(d.probs ?? { x: d.confidence }));
const nomeDe = (d: Detection) => d.name.charAt(0).toUpperCase() + d.name.slice(1);
const laneDe = (name: string) => LANES.find((l) => l.name === name) ?? FORA;

/** O resultado como uma triagem: uma coluna por lixeira, cada objeto um cartão. Para corrigir, arraste o cartão
 * para outra coluna (ou escolha no menu do cartão). */
export default function Triagem({ photoUrl, result, config, onNew, segundos, grupo = false }: Props) {
  const dets = result.detections;
  const [place, setPlace] = useState<string[]>(() => dets.map((d) => d.category));
  const [crops, setCrops] = useState<{ blob: Blob; url: string }[]>([]);
  const [over, setOver] = useState<string | null>(null);
  const [donate, setDonate] = useState(false);
  const [saved, setSaved] = useState<false | "enviado" | "na fila">(false);
  const [error, setError] = useState<string | null>(null);
  const [grupoReg, setGrupoReg] = useState<GrupoAtual | null>(null);
  useEffect(() => setGrupoReg(grupoAtual()), []);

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
    // Só as classes que o modelo aprende viram correção (o Descarte especial é decidido pelo nome do objeto)
    if (lane === dets[i].category || !crops[i] || !OPCOES.includes(lane) || !OPCOES.includes(dets[i].category)) return;
    try {
      await api.correct(crops[i].blob, dets[i], lane, donate, sessionId());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const kept = dets.map((d, i) => ({ ...d, category: place[i] })).filter((d) => d.category !== NAO_RESIDUO);
  const binsUsed = new Set(kept.map((d) => d.category)).size;
  const duvidas = dets.filter((d, i) => place[i] === d.category && place[i] !== NAO_RESIDUO && certeza(certezaDe(d)).nivel === "baixa").length;

  async function register() {
    try {
      setSaved(await registrar(kept.map(({ label, category, confidence, weight_g }) => ({ label, category, confidence, weight_g })),
        grupoReg?.codigo ?? null));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function ouvir() {
    const partes = dets.map((d, i) => {
      if (place[i] === NAO_RESIDUO) return null;
      const lane = laneDe(place[i]);
      const c = certeza(certezaDe(d));
      const dica = dicaPara(d.label, place[i]);
      return `Item ${i + 1}, ${d.name}: ${falaLixeira(lane)}${c.nivel === "baixa" ? ", mas não tenho certeza" : ""}.`
        + (dica?.antes ? ` ${dica.antes}` : "");
    }).filter(Boolean);
    falar(partes.length ? partes.join(" ") : "Não achei nenhum resíduo na foto.");
  }

  const W = result.image.width, H = result.image.height, s = Math.max(W, H) / 200;
  return (
    <>
      <div className="sort-head">
        <div>
          <h2>{dets.length ? `${kept.length} ${kept.length === 1 ? "item" : "itens"}, ${binsUsed} ${binsUsed === 1 ? "lixeira" : "lixeiras"}` : "Nenhum resíduo na foto"}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {segundos !== undefined && <>Analisado em {segundos.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s. </>}
            {dets.length ? "Algum no lugar errado? Arraste o cartão para a lixeira certa ou use o menu do cartão." : "Tente uma foto mais de perto, com boa luz."}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {podeFalar() && <button className="btn" onClick={ouvir}>Ouvir o resultado</button>}
          <button className={`btn ${grupo ? "btn-primary btn-big" : ""}`} onClick={onNew}>{grupo ? "Próximo item" : "Nova foto"}</button>
        </div>
      </div>
      {duvidas > 0 && (
        <p className="aviso" role="status">
          <b>Não tenho certeza de {duvidas === 1 ? "1 item" : `${duvidas} itens`}.</b> Na dúvida, não jogue: confira a
          dica do cartão, procure em <a href="/onde-jogar/">Onde jogar?</a> ou pergunte. Um item na lixeira errada pode
          estragar o lote inteiro.
        </p>
      )}
      {error && <p className="error">{error}</p>}

      <div className="sort">
        <div className="photo">
          <img src={photoUrl} alt="A foto analisada, com os itens numerados" />
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
            {dets.map((d, i) => {
              const lane = laneDe(place[i]);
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
            if (lane === FORA && !here.length) return null;
            return (
              <section key={lane.name} className={`lane ${here.length ? "" : "empty"} ${over === lane.name ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(lane.name); }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); move(Number(e.dataTransfer.getData("text/plain")), lane.name); }}
                aria-label={`${falaLixeira(lane)}: ${here.length} ${here.length === 1 ? "item" : "itens"}`}>
                <div className="lane-head" style={fundo(lane)}>
                  <Icone l={lane} />
                  <span>{lane === FORA ? "Não é resíduo" : <>Lixeira {lane.bin}<br /><small style={{ fontWeight: 500 }}>{lane.name}</small></>}</span>
                  <span className="n">{here.length || ""}</span>
                </div>
                <div className="lane-body">
                  {here.length === 0 && <div className="none">vazia</div>}
                  {here.map(({ d, i }) => {
                    const c = certeza(certezaDe(d));
                    const corrigido = place[i] !== d.category;
                    const dica = lane === FORA ? undefined : dicaPara(d.label, lane.name);
                    return (
                      <div key={i} className={`obj ${!corrigido && c.nivel === "baixa" ? "duvida" : ""}`} draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}>
                        {crops[i] ? <img src={crops[i].url} alt="" /> : <div className="ph" />}
                        <div>
                          <b><span className="num" style={{ background: lane.hex, color: lane.ink }}>{i + 1}</span>
                            {nomeDe(d)}</b>
                          <span className={`certeza ${corrigido ? "" : c.nivel}`}>
                            {corrigido ? "você corrigiu" : c.nivel === "baixa" ? "Não tenho certeza" : c.texto}
                          </span>
                          {lane !== FORA && alertaPara(d.label, lane.name) && (
                            <span className="dica alerta"><b>Atenção:</b> {alertaPara(d.label, lane.name)}</span>)}
                          {dica?.antes && <span className="dica">{dica.antes}</span>}
                          {dica?.partes && <span className="dica"><b>Separe as partes:</b> {dica.partes}</span>}
                          {dica?.varia && <span className="dica muted">Pode variar na sua cidade.</span>}
                          <select aria-label={`Mover o item ${i + 1}, ${d.name}, para outra lixeira`} value={place[i]}
                            onChange={(e) => move(i, e.target.value)}>
                            {LANES.map((l) => <option key={l.name} value={l.name}>{l === FORA ? "Não é resíduo" : `Lixeira ${l.bin} (${l.name})`}</option>)}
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
          {config?.donations && !grupo ? <Doacao checked={donate} onChange={setDonate} />
            : <span className="muted small">{grupoReg ? <>Ao registrar, os itens contam para <b>{grupoReg.nome}</b>.</>
              : "Ao registrar, os itens entram no seu impacto."}</span>}
          {saved ? <span style={{ fontWeight: 650 }} role="status">
            {saved === "enviado" ? "Registrado no seu impacto" : "Sem internet: guardado, envio quando a conexão voltar"}</span>
            : <button className="btn btn-primary" onClick={register}>Registrar {kept.length} {kept.length === 1 ? "item" : "itens"}</button>}
        </div>
      )}
    </>
  );
}
