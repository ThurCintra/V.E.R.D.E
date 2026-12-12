"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { TIPOS, buscarPontos, geocodificar, type Ponto, type Tipo } from "@/lib/pontos";
import { br } from "@/lib/categorias";
import Lembrete from "@/components/Lembrete";
import { RegistrarEntrega } from "@/components/Entregas";
import { curadosPerto, linkPontoErrado } from "@/lib/curados";

const Mapa = dynamic(() => import("@/components/Mapa"), { ssr: false, loading: () => <div className="mapa" /> });

/** Onde entregar: ecopontos, PEVs e coletores de pilha, eletrônico, lâmpada e óleo, do OpenStreetMap. */
export default function PaginaMapa() {
  const [tipo, setTipo] = useState<Tipo>(TIPOS[0]);
  const [endereco, setEndereco] = useState("");
  const [lugar, setLugar] = useState<{ lat: number; lon: number; nome: string } | null>(null);
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [raio, setRaio] = useState(5);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => { setOnline(navigator.onLine); }, []);

  useEffect(() => {
    if (!lugar) return;
    let vivo = true;
    setBusy(true);
    setErro(null);
    // os curados (cooperativas e pontos oficiais) vêm primeiro; se o OpenStreetMap falhar, eles continuam
    Promise.allSettled([curadosPerto(tipo, lugar, raio), buscarPontos(tipo, lugar, raio)])
      .then(([curados, osm]) => {
        if (!vivo) return;
        setPontos([...(curados.status === "fulfilled" ? curados.value : []), ...(osm.status === "fulfilled" ? osm.value : [])]);
        setSelecionado(null);
        if (osm.status === "rejected") {
          const e = osm.reason;
          setErro(e instanceof TypeError ? "Sem conexão com o OpenStreetMap." : (e as Error).message);
        }
      })
      .finally(() => vivo && setBusy(false));
    return () => { vivo = false; };
  }, [tipo, lugar, raio]);

  async function procurar(e: React.FormEvent) {
    e.preventDefault();
    if (!endereco.trim()) return;
    setErro(null);
    try {
      const achado = await geocodificar(endereco);
      if (achado) setLugar(achado);
      else setErro("Não achei esse endereço. Tente com o bairro e a cidade.");
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  function pertoDeMim() {
    setErro(null);
    if (!("geolocation" in navigator)) { setErro("Este aparelho não informa a localização. Digite um endereço."); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => setLugar({ lat: pos.coords.latitude, lon: pos.coords.longitude, nome: "sua localização" }),
      () => setErro("Não consegui a sua localização (permissão negada ou sem sinal). Digite um endereço."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  return (
    <>
      <h1 className="titulo">Onde entregar</h1>
      <p className="lead muted">Ecopontos, PEVs e coletores de pilha, eletrônico, lâmpada e óleo perto de você.</p>
      <p className="aviso">
        <b>Entregar direto na cooperativa gera renda para quem faz a triagem.</b> Se houver uma cooperativa ou catador
        perto de você, prefira. Remédios vencidos: farmácias com coletor (raramente aparecem no mapa).
      </p>

      {!online ? (
        <p className="offline">O mapa precisa de internet. As dicas de <a href="/onde-jogar/">Onde jogar?</a> funcionam sem.</p>
      ) : (
        <>
          <div className="mapa-filtros">
            <label className="small">O que você quer entregar?{" "}
              <select value={tipo.id} onChange={(e) => setTipo(TIPOS.find((t) => t.id === e.target.value) ?? TIPOS[0])}>
                {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </label>
            <label className="small">Raio{" "}
              <select value={raio} onChange={(e) => setRaio(Number(e.target.value))}>
                {[2, 5, 10, 20].map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </label>
          </div>
          <form className="mapa-busca" onSubmit={procurar}>
            <label className="sr-only" htmlFor="endereco">Endereço, bairro ou cidade</label>
            <input id="endereco" value={endereco} onChange={(e) => setEndereco(e.target.value)}
              placeholder="Endereço, bairro ou cidade" autoComplete="street-address" />
            <button className="btn btn-primary" type="submit">Procurar</button>
            <button className="btn" type="button" onClick={pertoDeMim}>Perto de mim</button>
          </form>
          <p className="muted small">
            A busca vai direto do seu aparelho para os serviços do OpenStreetMap; o V.E.R.D.E. não recebe nem guarda a
            sua localização.
          </p>
          {erro && <p className="error">{erro}</p>}

          {lugar && (
            <div className="mapa-area">
              <Mapa centro={lugar} pontos={pontos} selecionado={selecionado} onSelecionar={setSelecionado} />
              <div className="mapa-lista" aria-live="polite">
                <p className="small" style={{ margin: "0 0 8px" }}>
                  {busy ? "Procurando..." : `${pontos.length} ${pontos.length === 1 ? "ponto" : "pontos"} em ${raio} km de ${lugar.nome.split(",")[0]}`}
                </p>
                {!busy && pontos.length === 0 && (
                  <p className="muted small">Nenhum ponto cadastrado aqui. Aumente o raio, pergunte à prefeitura ou cadastre
                    um ponto que você conhece no <a href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">OpenStreetMap</a>.</p>
                )}
                <ol>
                  {pontos.slice(0, 50).map((p) => (
                    <li key={p.id} className={p.id === selecionado ? "on" : ""}>
                      <button className="mapa-ponto" onClick={() => setSelecionado(p.id)} aria-pressed={p.id === selecionado}>
                        <b>{p.nome}</b> <span className="muted small">· {br(p.distanciaKm, 1)} km</span>
                        {p.curado && <span className={`selo-ponto${p.curado.naoConfirmado ? " velho" : ""}`}>
                          {p.curado.tipo}{p.curado.naoConfirmado ? " · não confirmado" : ""}</span>}
                      </button>
                      {p.id === selecionado && (
                        <div className="small">
                          {p.endereco && <p>{p.endereco}</p>}
                          {p.aceita.length > 0 && <p><b>Aceita:</b> {p.aceita.join(", ")}</p>}
                          {p.horario && <p><b>Horário:</b> {p.horario}</p>}
                          {p.curado?.telefone && <p><b>Telefone:</b> <a href={`tel:${p.curado.telefone.replace(/[^\d+]/g, "")}`}>{p.curado.telefone}</a></p>}
                          {p.curado && (
                            <p className="muted">Verificado em {new Date(`${p.curado.verificadoEm}T12:00:00`).toLocaleDateString("pt-BR")} ({p.curado.fonte})
                              {p.curado.naoConfirmado && <>: faz mais de 6 meses, ligue antes de ir</>}.</p>
                          )}
                          <p><a href={`https://www.openstreetmap.org/directions?to=${p.lat},${p.lon}`} target="_blank" rel="noreferrer">Como chegar</a>
                            {" · "}{p.curado
                              ? <a href={linkPontoErrado(p)} target="_blank" rel="noreferrer">este ponto fechou ou está errado</a>
                              : <a href={p.url} target="_blank" rel="noreferrer">ver ou corrigir no OpenStreetMap</a>}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
          <Lembrete />
          <p className="muted small" style={{ marginTop: 18 }}>
            Pontos em azul: cooperativas, catadores e pontos oficiais que aceitaram aparecer, com a data da última
            verificação. Dados © colaboradores do OpenStreetMap (licença ODbL). Um ponto fechou ou está errado? Corrija no OpenStreetMap:
            vale para todo mundo. Horários e o que cada ponto aceita podem estar desatualizados; na dúvida, ligue antes.
          </p>
        </>
      )}

      <div className="panel cataki">
        <h2 className="subtitulo" style={{ marginTop: 0 }}>Não dá para levar? Chame um catador</h2>
        <p className="small">O <b>Cataki</b> é um aplicativo brasileiro e gratuito que liga quem tem material reciclável a
          catadores e catadoras da sua região, que buscam em casa. O catador combina o valor direto com você, e o app não
          cobra comissão.</p>
        <p className="small"><a className="btn" href="https://www.cataki.org/" target="_blank" rel="noreferrer">Abrir o Cataki</a>
          <span className="muted"> · site externo, que não é do V.E.R.D.E.</span></p>
      </div>

      <RegistrarEntrega lugarSugerido={pontos.find((p) => p.id === selecionado)?.nome} />
    </>
  );
}
