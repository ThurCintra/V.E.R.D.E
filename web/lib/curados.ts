// Camada curada do mapa (itens 3.2 e 3.3 do plano): cooperativas, catadores e pontos oficiais da prefeitura que
// **deram consentimento** para aparecer. Vem de public/pontos-curados.json, gerado por scripts/importar_pontos.py.
// Quem prefere não aparecer simplesmente não está no arquivo. Licença dos dados: ODbL (como o OpenStreetMap).

import { distanciaKm, type Ponto, type Tipo } from "./pontos";

export type PontoCurado = {
  id: string;
  tipo: "cooperativa" | "catador" | "ecoponto" | "pev" | "outro";
  nome: string;
  lat: number;
  lon: number;
  endereco?: string;
  horario?: string;
  telefone?: string;
  aceita: string[];
  tipos: string[]; // ids de TIPOS (lib/pontos.ts) que o ponto recebe
  ultima_verificacao: string; // AAAA-MM-DD
  fonte: string; // quem informou: a própria cooperativa, a prefeitura...
};

export const MESES_VALIDADE = 6;
const NOME_TIPO: Record<PontoCurado["tipo"], string> = {
  cooperativa: "Cooperativa", catador: "Catador(a)", ecoponto: "Ecoponto", pev: "PEV", outro: "Ponto de entrega",
};

/** Sem verificação há mais de 6 meses: aparece como "não confirmado". */
export function naoConfirmado(data: string, hoje = new Date()): boolean {
  const limite = new Date(hoje);
  limite.setMonth(limite.getMonth() - MESES_VALIDADE);
  return !(new Date(`${data}T12:00:00`) >= limite);
}

let cache: Promise<PontoCurado[]> | null = null;
export function carregarCurados(): Promise<PontoCurado[]> {
  cache ??= fetch("/pontos-curados.json").then((r) => (r.ok ? r.json() : [])).catch(() => []);
  return cache;
}

/** Os pontos curados do tipo escolhido, no raio, já no formato do mapa. */
export async function curadosPerto(tipo: Tipo, lugar: { lat: number; lon: number }, raioKm: number): Promise<Ponto[]> {
  const todos = await carregarCurados();
  return todos
    .filter((c) => c.tipos.includes(tipo.id))
    .map((c): Ponto => ({
      id: `curado/${c.id}`, lat: c.lat, lon: c.lon, nome: c.nome, aceita: c.aceita, horario: c.horario,
      endereco: c.endereco, distanciaKm: distanciaKm(lugar, c), url: "",
      curado: { tipo: NOME_TIPO[c.tipo], telefone: c.telefone, verificadoEm: c.ultima_verificacao, fonte: c.fonte,
        naoConfirmado: naoConfirmado(c.ultima_verificacao) },
    }))
    .filter((p) => p.distanciaKm <= raioKm)
    .sort((a, b) => a.distanciaKm - b.distanciaKm);
}

/** Link para avisar que um ponto curado fechou ou está errado (Issue no GitHub, modelo "Ponto errado"). */
export function linkPontoErrado(p: Ponto): string {
  const titulo = `Ponto errado: ${p.nome}`;
  return `https://github.com/ThurCintra/V.E.R.D.E/issues/new?template=ponto-errado.yml&title=${encodeURIComponent(titulo)}`;
}
