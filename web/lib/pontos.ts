// Pontos de entrega do OpenStreetMap (ecopontos, PEVs, coletores de pilha, eletrônico, óleo, lâmpada).
// A busca vai direto do navegador para os serviços públicos do OSM (Overpass e Nominatim), não para o V.E.R.D.E.
// Licença dos dados: ODbL, © colaboradores do OpenStreetMap.

export type Tipo = { id: string; nome: string; filtros: string[] };

// Cada filtro é uma condição do Overpass; um ponto entra se casar com qualquer uma
export const TIPOS: Tipo[] = [
  { id: "reciclaveis", nome: "Recicláveis (ecoponto, PEV, cooperativa)", filtros: ['["amenity"="recycling"]'] },
  { id: "pilhas", nome: "Pilhas e baterias", filtros: ['["recycling:batteries"="yes"]', '["recycling:car_batteries"="yes"]'] },
  { id: "eletronicos", nome: "Eletrônicos", filtros: ['["recycling:electrical_appliances"="yes"]', '["recycling:small_appliances"="yes"]',
    '["recycling:computers"="yes"]', '["recycling:mobile_phones"="yes"]'] },
  { id: "lampadas", nome: "Lâmpadas", filtros: ['["recycling:light_bulbs"="yes"]', '["recycling:low_energy_bulbs"="yes"]'] },
  { id: "oleo", nome: "Óleo de cozinha", filtros: ['["recycling:cooking_oil"="yes"]'] },
];

const ACEITA: Record<string, string> = {
  paper: "papel", cardboard: "papelão", plastic: "plástico", plastic_bottles: "garrafa PET", plastic_packaging: "embalagem plástica",
  glass: "vidro", glass_bottles: "garrafa de vidro", cans: "latas", scrap_metal: "sucata", aluminium: "alumínio",
  batteries: "pilhas", car_batteries: "baterias de carro", electrical_appliances: "eletrônicos", small_appliances: "eletrônicos pequenos",
  computers: "computadores", mobile_phones: "celulares", light_bulbs: "lâmpadas", low_energy_bulbs: "lâmpadas",
  cooking_oil: "óleo de cozinha", engine_oil: "óleo de motor", clothes: "roupas", shoes: "sapatos", green_waste: "poda e folhas",
  organic: "orgânico", tyres: "pneus", wood: "madeira", rubble: "entulho", furniture: "móveis", beverage_cartons: "caixas longa vida",
};

export type Ponto = {
  id: string;
  lat: number;
  lon: number;
  nome: string;
  aceita: string[];
  horario?: string;
  endereco?: string;
  operador?: string;
  distanciaKm: number;
  url: string; // no OpenStreetMap; vazio nos pontos curados
  curado?: { tipo: string; telefone?: string; verificadoEm: string; fonte: string; naoConfirmado: boolean };
};

type Elemento = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

export function distanciaKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function paraPonto(e: Elemento, origem: { lat: number; lon: number }): Ponto | null {
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  const t = e.tags ?? {};
  const aceita = [...new Set(Object.entries(t)
    .filter(([k, v]) => k.startsWith("recycling:") && v === "yes")
    .map(([k]) => ACEITA[k.slice(10)] ?? k.slice(10).replace(/_/g, " ")))];
  const rua = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(", ");
  const tipo = t.recycling_type === "centre" ? "Ecoponto / centro de reciclagem" : t.amenity === "recycling" ? "Ponto de entrega (PEV)" : "Ponto de coleta";
  return {
    id: `${e.type}/${e.id}`, lat, lon,
    nome: t.name ?? t.operator ?? tipo,
    aceita, horario: t.opening_hours, operador: t.operator,
    endereco: [rua, t["addr:suburb"], t["addr:city"]].filter(Boolean).join(" · ") || undefined,
    distanciaKm: distanciaKm(origem, { lat, lon }),
    url: `https://www.openstreetmap.org/${e.type}/${e.id}`,
  };
}

/** Pontos do tipo escolhido num raio (km) em volta de um lugar, do mais perto ao mais longe. */
export async function buscarPontos(tipo: Tipo, lugar: { lat: number; lon: number }, raioKm = 5): Promise<Ponto[]> {
  const around = `(around:${Math.round(raioKm * 1000)},${lugar.lat},${lugar.lon})`;
  const consulta = `[out:json][timeout:25];(${tipo.filtros.map((f) => `nwr${f}${around};`).join("")});out center 300;`;
  const r = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: new URLSearchParams({ data: consulta }),
  });
  if (!r.ok) throw new Error("O serviço de mapas do OpenStreetMap está ocupado. Tente de novo em alguns segundos.");
  const { elements } = (await r.json()) as { elements: Elemento[] };
  return elements.map((e) => paraPonto(e, lugar)).filter((p): p is Ponto => !!p)
    .sort((a, b) => a.distanciaKm - b.distanciaKm);
}

/** Endereço, bairro ou cidade → coordenadas (Nominatim, só no Brasil). */
export async function geocodificar(texto: string): Promise<{ lat: number; lon: number; nome: string } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=br&limit=1&accept-language=pt-BR&q=${encodeURIComponent(texto)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Não consegui procurar esse endereço agora.");
  const [achado] = (await r.json()) as { lat: string; lon: string; display_name: string }[];
  return achado ? { lat: Number(achado.lat), lon: Number(achado.lon), nome: achado.display_name } : null;
}
