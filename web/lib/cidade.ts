// "Reciclável onde?": o destino de alguns itens (isopor, copo de papel, embalagem de salgadinho…) depende do
// município e de quem compra o material da cooperativa. A pessoa escolhe a cidade (guardada só no aparelho) e as
// fichas marcadas com `varia` mostram a regra local, quando houver.
//
// REGRAS_LOCAIS começa vazio de propósito: só entra regra com fonte (prefeitura ou cooperativa) e data de
// verificação. Formato: chave = cidade normalizada ("sao paulo-sp"), valor = { fonte, verificado, itens: { id: texto } },
// com os ids de lib/descarte.ts.

export type RegraLocal = {
  /** Quem informou (prefeitura, cooperativa) e onde conferir */
  fonte: string;
  /** Data da última verificação (AAAA-MM-DD) */
  verificado: string;
  itens: Record<string, string>;
};

export const REGRAS_LOCAIS: Record<string, RegraLocal> = {};

const CHAVE = "verde-cidade";

export function normalizarCidade(nome: string) {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s*[/,-]\s*/g, "-")
    .replace(/\s+/g, " ").trim();
}

export function cidadeSalva(): string {
  try {
    return localStorage.getItem(CHAVE) ?? "";
  } catch {
    return "";
  }
}

export function salvarCidade(nome: string) {
  try {
    if (nome.trim()) localStorage.setItem(CHAVE, nome.trim());
    else localStorage.removeItem(CHAVE);
  } catch { /* sem localStorage: vale só nesta visita */ }
}

/** A regra da cidade para um item, ou undefined se não houver. */
export function regraLocal(cidade: string, itemId: string): { texto: string; regra: RegraLocal } | undefined {
  const regra = REGRAS_LOCAIS[normalizarCidade(cidade)];
  const texto = regra?.itens[itemId];
  return texto && regra ? { texto, regra } : undefined;
}

/** "Descobrir minha cidade" (melhoria 9): a localização do aparelho vira o nome do município pelo OpenStreetMap
 *  (Nominatim), direto do aparelho; o V.E.R.D.E. não recebe a localização. Só roda quando a pessoa pede. */
export function cidadeDoEndereco(a: Record<string, string> | undefined): string | null {
  if (!a) return null;
  const nome = a.city || a.town || a.village || a.municipality || a.city_district;
  if (!nome) return null;
  const uf = (a["ISO3166-2-lvl4"] ?? "").replace(/^BR-/, "");
  return uf && uf.length === 2 ? `${nome} - ${uf}` : nome;
}

export function detectarCidade(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Este aparelho não informa a localização. Digite a cidade."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=pt-BR&lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`;
          const r = await fetch(url);
          if (!r.ok) throw new Error();
          const nome = cidadeDoEndereco((await r.json()).address);
          if (nome) resolve(nome);
          else reject(new Error("Não reconheci a cidade desse lugar. Digite o nome."));
        } catch {
          reject(new Error("Sem conexão com o OpenStreetMap. Digite a cidade."));
        }
      },
      () => reject(new Error("Não consegui a localização (permissão negada ou sem sinal). Digite a cidade.")),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  });
}
