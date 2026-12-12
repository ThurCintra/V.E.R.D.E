// Conversa com a API do V.E.R.D.E. (src/api.py). NEXT_PUBLIC_API_URL vazio = o mesmo endereço da página (app de
// Windows); no site da Vercel, o endereço do servidor da API.
const PADRAO = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const CHAVE_SERVIDOR = "verde-servidor";

/** O endereço do servidor da API. No app de Android (melhoria 10) a interface vai dentro do aplicativo, então a
 *  pessoa pode escolher o servidor (o da escola, da prefeitura ou um computador da rede); guardado no aparelho. */
export function servidor(): string {
  try {
    return (localStorage.getItem(CHAVE_SERVIDOR) ?? PADRAO).replace(/\/$/, "");
  } catch {
    return PADRAO;
  }
}

export function definirServidor(url: string | null) {
  try {
    if (url && url.trim()) localStorage.setItem(CHAVE_SERVIDOR, url.trim().replace(/\/$/, ""));
    else localStorage.removeItem(CHAVE_SERVIDOR);
  } catch { /* sem localStorage */ }
}

/** Rodando dentro do app nativo (Capacitor)? */
export function noAppNativo() {
  return typeof window !== "undefined" && "Capacitor" in window;
}

const base = () => servidor() + "/api";

export type Box = { x1: number; y1: number; x2: number; y2: number };
export type Detection = {
  label: string;
  name: string;
  category: string;
  confidence: number;
  box: Box;
  color: string;
  weight_g: number;
  probs: Record<string, number> | null;
};
export type DetectResult = { image: { width: number; height: number }; detections: Detection[] };
export type Config = { public: boolean; donations: boolean; retrain: boolean; desktop_app_url: string; assistant?: boolean };
export type ParteEmbalagem = { parte: string; lixeira: string; material?: string };
export type Embalagem = {
  codigo: string; nome: string | null; marca: string | null; partes: ParteEmbalagem[];
  fonte: "comunidade" | "openfoodfacts" | "nome" | "nenhuma"; palpite: boolean;
};
export type FichaSugerida = {
  id: number; nome: string; outros: string | null; lixeira: string; antes: string | null; porque: string | null;
  cidade: string | null; ts: string;
};
export type EmbalagemPendente = { id: number; codigo: string; nome: string; marca: string | null; partes: ParteEmbalagem[]; ts: string };
export type ResumoEntregas = {
  entregas: number; peso_kg: number; por_lixeira: Record<string, number>; por_destino: Record<string, number>;
  para_cooperativas_kg: number; ultimas: { ts: string; destino: string; lugar: string | null; lixeira: string; peso_kg: number }[];
};
export type Meta = {
  tipo: string; nome: string; alvo: number; feito: number; prazo: string | null; descricao: string | null;
  criada_em: string; progresso: number; cumprida: boolean;
};
export type RelatorioEmbalagens = {
  minimo: number; total: number; fontes: Record<string, number>;
  marcas: { marca: string; consultas: number; sem_informacao: number; com_rejeito: number; varias_lixeiras: number; taxa_duvida: number }[];
  sem_informacao: { codigo: string; nome: string; consultas: number }[];
};
export type Totals = { items: number; weight_kg: number; co2_kg: number; energy_kwh: number; water_l: number };
export type Impact = {
  total: Totals;
  equivalents: { car_km: number; home_days: number; showers: number };
  per_category: Record<string, Totals>;
};
export type Record_ = { ts: string; label: string; category: string; weight_g: number };
export type Summary = {
  total: number;
  errors: number;
  usable: number;
  minimum: number;
  can_undo: boolean;
  per_category: Record<string, number>;
};
export type Grupo = { codigo: string; nome: string; tipo: string; criado_em?: string; regiao?: string | null };
export type PainelPublico = {
  minimo: number;
  regioes: { regiao: string; itens: number | null; por_categoria: Record<string, number>; grupos: Record<string, number> }[];
  por_mes: Record<string, number | null>;
  mais_erros: [string, number][];
  total_itens: number | null;
};
export type RelatorioGrupo = {
  grupo: Grupo;
  itens: number;
  por_categoria: Record<string, number>;
  por_mes: Record<string, Record<string, number>>;
  mais_confundidos: [string, number][];
  atividades: Record<string, { vezes: number; acertos: number; total: number }>;
  pre_pos: { pre: number | null; pos: number | null };
  participantes: number;
  contaminacao: Record<string, { lotes: number; itens: number; errados: number; taxa: number }>;
  impacto: Impact;
  meta?: Meta | null;
};
export type Candidato = {
  ts: string; origem: "aplicativo" | "site";
  teste: { atual: number; novo: number } | null;
  correcoes: { atual: number | null; novo: number | null; separadas: number } | null;
  recomendado: boolean | null; decisao: "aprovado" | "recusado" | "pendente";
};
export type TaxasCorrecao = Record<string, {
  registrados: number; confirmados: number; corrigidos: number; para: Record<string, number>; taxa: number | null;
}>;

export type Retrain = {
  running: boolean;
  epoch: number;
  total: number;
  error: string | null;
  result: { accepted: boolean; new_test_accuracy: number; old_test_accuracy: number } | null;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(base() + path, init);
  if (!r.ok) {
    const detail = await r.json().then((b) => b.detail).catch(() => r.statusText);
    throw new Error(typeof detail === "string" ? detail : "Não foi possível falar com o V.E.R.D.E.");
  }
  return r.json();
}

export const api = {
  url: (path: string) => base() + path,
  config: () => call<Config>("/config"),
  health: () => call<{ model: string; detector: string; texture: string | null }>("/health"),
  ping: () => call("/ping", { method: "POST" }).catch(() => undefined),
  detect(file: Blob) {
    const body = new FormData();
    body.append("file", file, "foto.jpg");
    return call<DetectResult>("/detect?save=false&deep_scan=true", { method: "POST", body });
  },
  /** Um quadro da câmera ao vivo: sem Deep Scan (rápido) e sem gravar nada. */
  detectarQuadro(file: Blob) {
    const body = new FormData();
    body.append("file", file, "quadro.jpg");
    return call<DetectResult>("/detect?save=false&deep_scan=false", { method: "POST", body });
  },
  register: (items: Pick<Detection, "label" | "category" | "confidence" | "weight_g">[], grupo?: string | null) =>
    call<{ saved: number }>("/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, grupo: grupo || null }),
    }),
  criarGrupo: (nome: string, tipo: string, regiao?: string) =>
    call<Grupo & { chave: string }>("/grupos", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome, tipo, regiao: regiao || null }),
    }),
  regioes: () => call<string[]>("/regioes"),
  painel: () => call<PainelPublico>("/painel"),
  entrarGrupo: (codigo: string, apelido: string) =>
    call<Grupo>(`/grupos/${encodeURIComponent(codigo)}/entrar`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apelido }),
    }),
  atividadeGrupo: (codigo: string, tipo: string, acertos: number, total: number, erros: string[]) =>
    call<{ ok: boolean }>(`/grupos/${encodeURIComponent(codigo)}/atividades`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, acertos, total, erros }),
    }),
  relatorioGrupo: (codigo: string, chave: string) =>
    call<RelatorioGrupo>(`/grupos/${encodeURIComponent(codigo)}/relatorio`, { headers: { "X-Chave-Grupo": chave } }),
  async arquivoGrupo(codigo: string, chave: string, kind: "csv" | "pdf") {
    const r = await fetch(base() + `/grupos/${encodeURIComponent(codigo)}/relatorio.${kind}`, { headers: { "X-Chave-Grupo": chave } });
    if (!r.ok) throw new Error("Não consegui gerar o arquivo. Confira a chave do grupo.");
    return r.blob();
  },
  auditoriaGrupo: (codigo: string, chave: string, lixeira: string, itens: number, errados: number) =>
    call<{ ok: boolean }>(`/grupos/${encodeURIComponent(codigo)}/auditorias`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Chave-Grupo": chave },
      body: JSON.stringify({ lixeira, itens, errados }),
    }),
  candidatos: () => call<Candidato[]>("/model/candidates"),
  enviarPesquisa: (uso: string, idade: string, respostas: Record<string, Record<string, string | string[]>>, textos: Record<string, string>) =>
    call<{ codigo: string }>("/pesquisa", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uso, idade, respostas, textos }),
    }),
  apagarPesquisa: (codigo: string) =>
    call<{ apagado: boolean }>("/pesquisa/apagar", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo }),
    }),
  resultadoPesquisa: () => call<{ total: number; minimo: number; blocos: Record<string, {
    respostas: number; suficiente: boolean; perguntas?: Record<string, Record<string, number>> }> }>("/pesquisa/resultado"),
  taxasCorrecao: () => call<TaxasCorrecao>("/corrections/rates"),
  apagarGrupo: (codigo: string, chave: string) =>
    call<{ apagado: string }>(`/grupos/${encodeURIComponent(codigo)}`, { method: "DELETE", headers: { "X-Chave-Grupo": chave } }),
  // ---------------------------------------------------------------- melhorias (projetos semelhantes)
  embalagem: (codigo: string) => call<Embalagem>(`/embalagem/${encodeURIComponent(codigo)}`),
  lerEmbalagem(foto: Blob) {
    const body = new FormData();
    body.append("file", foto, "codigo.jpg");
    return call<Embalagem>("/embalagem/ler", { method: "POST", body });
  },
  ensinarEmbalagem: (codigo: string, nome: string, marca: string, partes: ParteEmbalagem[]) =>
    call<{ id: number; status: string }>("/embalagem/ensinar", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo, nome, marca: marca || null, partes }),
    }),
  relatorioEmbalagens: () => call<RelatorioEmbalagens>("/embalagens/relatorio"),
  pergunta: (pergunta: string, fichas: object[]) =>
    call<{ resposta: string | null; lixeira: string | null; fonte: string }>("/pergunta", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pergunta, fichas }),
    }),
  sugerir: (f: { nome: string; lixeira: string; antes?: string; porque?: string; outros?: string; cidade?: string }) =>
    call<{ id: number; status: string }>("/sugestoes", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f),
    }),
  sugestoes: () => call<FichaSugerida[]>("/sugestoes"),
  moderacao: (chave?: string) =>
    call<{ fichas: FichaSugerida[]; embalagens: EmbalagemPendente[] }>("/moderacao", { headers: chave ? { "X-Admin-Key": chave } : {} }),
  decidir: (tipo: "fichas" | "embalagens", id: number, aprovar: boolean, chave?: string) =>
    call<{ ok: boolean }>(`/moderacao/${tipo}/${id}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(chave ? { "X-Admin-Key": chave } : {}) },
      body: JSON.stringify({ aprovar }),
    }),
  destinos: () => call<Record<string, string>>("/entregas/destinos"),
  registrarEntrega: (e: { destino: string; lixeira: string; peso_kg: number; lugar?: string; grupo?: string | null }) =>
    call<{ id: number }>("/entregas", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...e, grupo: e.grupo || null }),
    }),
  entregas: (days?: number) => call<ResumoEntregas>(`/entregas${days ? `?days=${days}` : ""}`),
  meta: (codigo: string) => call<{ meta: Meta | null }>(`/grupos/${encodeURIComponent(codigo)}/meta`),
  definirMeta: (codigo: string, chave: string, m: { tipo: string; alvo: number; prazo?: string; descricao?: string }) =>
    call<{ meta: Meta }>(`/grupos/${encodeURIComponent(codigo)}/meta`, {
      method: "PUT", headers: { "Content-Type": "application/json", "X-Chave-Grupo": chave },
      body: JSON.stringify({ ...m, prazo: m.prazo || null, descricao: m.descricao || null }),
    }),
  apagarMeta: (codigo: string, chave: string) =>
    call<{ meta: null }>(`/grupos/${encodeURIComponent(codigo)}/meta`, { method: "DELETE", headers: { "X-Chave-Grupo": chave } }),
  history: (days?: number) => call<Record_[]>(`/history${days ? `?days=${days}` : ""}`),
  impact: (days?: number) => call<Impact>(`/impact${days ? `?days=${days}` : ""}`),
  correct(crop: Blob, d: Detection, correct: string, donate: boolean, session: string) {
    const body = new FormData();
    body.append("file", crop, "recorte.jpg");
    body.append("predicted", d.category);
    body.append("correct", correct);
    body.append("label", d.label);
    body.append("probs", JSON.stringify(d.probs ?? {}));
    body.append("donate", String(donate));
    body.append("session", session);
    return call<{ saved: boolean; donated: boolean }>("/corrections", { method: "POST", body });
  },
  summary: () => call<Summary>("/corrections"),
  retrain: () => call<Retrain>("/retrain", { method: "POST" }),
  retrainStatus: () => call<Retrain>("/retrain"),
  undo: () => call("/retrain/undo", { method: "POST" }),
  review: () => call<{ enabled: boolean; count: number }>("/review"),
};
