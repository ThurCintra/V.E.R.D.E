// Fichas sugeridas pelos visitantes e aprovadas na revisão (melhoria 4). Ficam guardadas no aparelho para a busca
// "Onde jogar?" funcionar também sem internet.
import { api, type FichaSugerida } from "./api";
import type { ItemDescarte } from "./descarte";

const CHAVE = "verde-fichas-comunidade";

export function paraFicha(f: FichaSugerida): ItemDescarte {
  return {
    id: `c-${f.id}`,
    nome: f.nome,
    outros: f.outros?.split(",").map((o) => o.trim()).filter(Boolean),
    lixeira: f.lixeira,
    antes: f.antes ?? undefined,
    porque: f.porque ?? undefined,
    cidade: f.cidade ?? undefined,
    comunidade: true,
  };
}

export function fichasGuardadas(): ItemDescarte[] {
  try {
    return (JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as FichaSugerida[]).map(paraFicha);
  } catch {
    return [];
  }
}

/** As aprovadas mais recentes (do servidor; sem conexão, as guardadas). */
export async function fichasDaComunidade(): Promise<ItemDescarte[]> {
  try {
    const lista = await api.sugestoes();
    try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* sem localStorage */ }
    return lista.map(paraFicha);
  } catch {
    return fichasGuardadas();
  }
}
