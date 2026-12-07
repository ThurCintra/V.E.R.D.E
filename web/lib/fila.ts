// Fila de registros feitos sem internet: ficam no aparelho e vão para a API quando a conexão voltar.
import { api } from "./api";

type Item = Parameters<typeof api.register>[0][number];
const CHAVE = "verde-fila";

function ler(): Item[][] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
  } catch {
    return [];
  }
}

function gravar(lotes: Item[][]) {
  try {
    if (lotes.length) localStorage.setItem(CHAVE, JSON.stringify(lotes));
    else localStorage.removeItem(CHAVE);
  } catch { /* sem localStorage: o registro se perde, como antes */ }
}

export function pendentes() {
  return ler().reduce((n, lote) => n + lote.length, 0);
}

/** Registra; sem conexão, guarda na fila. Devolve "enviado" ou "na fila". */
export async function registrar(itens: Item[]): Promise<"enviado" | "na fila"> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    gravar([...ler(), itens]);
    return "na fila";
  }
  try {
    await api.register(itens);
    return "enviado";
  } catch (e) {
    if (e instanceof TypeError) {  // fetch falhou na rede (não foi a API que recusou)
      gravar([...ler(), itens]);
      return "na fila";
    }
    throw e;
  }
}

let enviando = false;

/** Manda o que estiver na fila. Para no primeiro erro e tenta de novo na próxima vez. */
export async function esvaziarFila() {
  if (enviando || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  enviando = true;
  try {
    let lotes = ler();
    while (lotes.length) {
      await api.register(lotes[0]);
      lotes = lotes.slice(1);
      gravar(lotes);
    }
  } catch { /* fica para depois */ } finally {
    enviando = false;
  }
}
