"use client";

import { useEffect, useRef } from "react";
import type { Map as LMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Ponto } from "@/lib/pontos";

type Props = { centro: { lat: number; lon: number }; pontos: Ponto[]; selecionado: string | null; onSelecionar: (id: string) => void };

/** O mapa (Leaflet + OpenStreetMap). Carregado só no navegador; a lista ao lado tem a mesma informação, para quem
 * usa leitor de tela ou teclado. */
export default function Mapa({ centro, pontos, selecionado, onSelecionar }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<LMap | null>(null);
  const camada = useRef<LayerGroup | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);

  useEffect(() => {
    let vivo = true;
    import("leaflet").then((leaflet) => {
      if (!vivo || !div.current || mapa.current) return;
      L.current = leaflet;
      mapa.current = leaflet.map(div.current, { scrollWheelZoom: false }).setView([centro.lat, centro.lon], 14);
      leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores do OpenStreetMap</a>',
      }).addTo(mapa.current);
      camada.current = leaflet.layerGroup().addTo(mapa.current);
      desenhar();
    });
    return () => { vivo = false; mapa.current?.remove(); mapa.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function desenhar() {
    const leaflet = L.current, m = mapa.current, c = camada.current;
    if (!leaflet || !m || !c) return;
    c.clearLayers();
    leaflet.circleMarker([centro.lat, centro.lon], { radius: 7, color: "#16211B", fillColor: "#ffffff", fillOpacity: 1, weight: 3 })
      .bindTooltip("Você está aqui").addTo(c);
    pontos.forEach((p, i) => {
      const on = p.id === selecionado;
      leaflet.circleMarker([p.lat, p.lon], { radius: on ? 11 : 8, color: "#16211B", weight: 2, fillColor: on ? "#E8740C" : p.curado ? "#1D4ED8" : "#2A9D3A", fillOpacity: 0.95 })
        .bindTooltip(`${i + 1}. ${p.nome}`)
        .on("click", () => onSelecionar(p.id))
        .addTo(c);
    });
    const todos: [number, number][] = [[centro.lat, centro.lon], ...pontos.slice(0, 15).map((p) => [p.lat, p.lon] as [number, number])];
    if (todos.length > 1) m.fitBounds(todos, { padding: [30, 30], maxZoom: 16 });
    else m.setView([centro.lat, centro.lon], 14);
  }

  useEffect(desenhar, [centro, pontos, selecionado]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const p = pontos.find((x) => x.id === selecionado);
    if (p && mapa.current) mapa.current.panTo([p.lat, p.lon]);
  }, [selecionado, pontos]);

  return <div ref={div} className="mapa" role="img" aria-label="Mapa dos pontos de entrega (a lista abaixo tem os mesmos pontos)" />;
}
