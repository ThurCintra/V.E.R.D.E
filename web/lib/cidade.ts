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
