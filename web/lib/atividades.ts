// Atividades para a escola (e para quem quiser treinar): quiz, jogo de arrastar e pré/pós-teste.
// Tudo sai do catálogo de descarte (lib/descarte.ts) e funciona sem internet. Nada é enviado: o placar fica no
// aparelho, e nunca há ranking individual.
import { DESCARTE, type ItemDescarte } from "./descarte";

// Itens com uma lixeira clara (sem "varia"): os que entram nos jogos
export const ITENS_JOGO = DESCARTE.filter((it) => !it.varia && it.id !== "rejeito-geral");

// Pré e pós-teste: as mesmas 10 perguntas, na mesma ordem, antes e depois do projeto. Metade são itens que
// confundem (pegadinhas), para medir aprendizagem e não só o que todo mundo já sabe.
export const TESTE_IDS = [
  "garrafa-pet", "papel-engordurado", "lata-aluminio", "ceramica", "caixa-leite",
  "pilha", "papel-toalha", "pote-vidro", "lampada", "resto-comida",
];

/** Treinamento de equipe: todos os itens que confundem e não variam por cidade, sempre na mesma ordem. */
export function itensTreinamento(): ItemDescarte[] {
  return ITENS_JOGO.filter((it) => it.pegadinha);
}

export function itensDoTeste(): ItemDescarte[] {
  return TESTE_IDS.map((id) => DESCARTE.find((it) => it.id === id)).filter((it): it is ItemDescarte => !!it);
}

/** n itens sorteados (sem repetir), com as pegadinhas mais prováveis: são o que a turma mais confunde. */
export function sortear(n: number, semente = Math.random): ItemDescarte[] {
  const peso = (it: ItemDescarte) => (it.pegadinha ? 2 : 1) * semente();
  return [...ITENS_JOGO].sort((a, b) => peso(b) - peso(a)).slice(0, n);
}

// ---------------------------------------------------------------- pré/pós-teste guardado no aparelho
export type Resultado = { quando: string; acertos: number; total: number; erros: string[] };
type Registro = { antes?: Resultado; depois?: Resultado };
const CHAVE = "verde-teste";

export function lerTeste(): Registro {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? "{}");
  } catch {
    return {};
  }
}

export function gravarTeste(momento: "antes" | "depois", r: Resultado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...lerTeste(), [momento]: r }));
  } catch { /* sem localStorage: mostra o resultado só agora */ }
}

export function apagarTeste() {
  try { localStorage.removeItem(CHAVE); } catch { /* idem */ }
}
