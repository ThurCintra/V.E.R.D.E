// Fila de registros feitos sem internet: ficam no aparelho e vão para a API quando a conexão voltar.
import { api } from "./api";

type Item = Parameters<typeof api.register>[0][number];
type Lote = { itens: Item[]; grupo: string | null };
const CHAVE = "verde-fila";

function ler(): Lote[] {
  try {
    const lotes = JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as (Lote | Item[])[];
    return lotes.map((l) => (Array.isArray(l) ? { itens: l, grupo: null } : l));  // formato antigo: só os itens
  } catch {
    return [];
  }
}

function gravar(lotes: Lote[]) {
  try {
    if (lotes.length) localStorage.setItem(CHAVE, JSON.stringify(lotes));
    else localStorage.removeItem(CHAVE);
  } catch { /* sem localStorage: o registro se perde, como antes */ }
}

export function pendentes() {
  return ler().reduce((n, lote) => n + lote.itens.length, 0);
}

/** Registra; sem conexão, guarda na fila. Devolve "enviado" ou "na fila". */
export async function registrar(itens: Item[], grupo: string | null = null): Promise<"enviado" | "na fila"> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    gravar([...ler(), { itens, grupo }]);
    return "na fila";
  }
  try {
    await api.register(itens, grupo);
    return "enviado";
  } catch (e) {
    if (e instanceof TypeError) {  // fetch falhou na rede (não foi a API que recusou)
      gravar([...ler(), { itens, grupo }]);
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
      await api.register(lotes[0].itens, lotes[0].grupo);
      lotes = lotes.slice(1);
      gravar(lotes);
    }
  } catch { /* fica para depois */ } finally {
    enviando = false;
  }
}
