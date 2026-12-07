// O grupo (turma, andar, setor) em que este aparelho está, e as chaves dos grupos que ele criou.
// Tudo fica só no navegador. A chave nunca sai daqui, a não ser para pedir o relatório.
import { api, type Grupo } from "./api";

const ATUAL = "verde-grupo-atual";
const MEUS = "verde-grupos-meus";

export type GrupoAtual = Grupo & { apelido: string };
export type MeuGrupo = Grupo & { chave: string };

function ler<T>(chave: string, padrao: T): T {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? "null") ?? padrao;
  } catch {
    return padrao;
  }
}

function gravar(chave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(valor));
  } catch { /* sem localStorage */ }
}

export const grupoAtual = () => ler<GrupoAtual | null>(ATUAL, null);
export const sairDoGrupo = () => gravar(ATUAL, null);

export async function entrar(codigo: string, apelido: string): Promise<GrupoAtual> {
  const g = await api.entrarGrupo(codigo.trim().toUpperCase(), apelido.trim());
  const atual = { ...g, apelido: apelido.trim() };
  gravar(ATUAL, atual);
  return atual;
}

export const meusGrupos = () => ler<MeuGrupo[]>(MEUS, []);

export function guardarMeu(g: MeuGrupo) {
  gravar(MEUS, [g, ...meusGrupos().filter((x) => x.codigo !== g.codigo)]);
}

export function esquecerMeu(codigo: string) {
  gravar(MEUS, meusGrupos().filter((x) => x.codigo !== codigo));
}

/** Manda o resultado de uma atividade para o grupo atual, se houver (sem internet, não manda). */
export async function enviarAtividade(tipo: string, acertos: number, total: number, erros: string[]) {
  const g = grupoAtual();
  if (!g) return false;
  try {
    await api.atividadeGrupo(g.codigo, tipo, acertos, total, erros);
    return true;
  } catch {
    return false;
  }
}
