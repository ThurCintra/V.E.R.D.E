// Perguntas em texto livre ("posso jogar pote de margarina sujo no reciclável?"), melhoria 2.
// A resposta sai do catálogo, no próprio aparelho, sem internet: tira as palavras de ligação, acha as fichas e
// monta a frase. Quando o servidor tem o Gemini, a interface também mostra a resposta conversada dele, que usa
// só essas fichas como base.

import { buscar, lixeiraDe, type ItemDescarte } from "./descarte";

const PARADAS = new Set((
  "a o as os um uma uns umas de do da dos das no na nos nas em e ou que se eu posso pode podemos devo deve como " +
  "onde qual quais vai vao jogo jogar joga colocar coloco ponho por descartar descarto separar separo lixo lixeira " +
  "lixeiras reciclavel reciclaveis reciclar reciclagem coleta seletiva isso isto esse essa este esta aqui com sem " +
  "para pra pro meu minha seu sua tem ter e eh sim nao mesmo tambem tudo todo toda dentro fora junto certo certa " +
  "qual cor preciso precisa ser"
).split(" "));

const SUJO = /\b(suj[oa]s?|engordurad[oa]s?|gordura|oleos[oa]|com (comida|resto|oleo)|melad[oa]s?|molhad[oa]s?)\b/;

const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ")
  .replace(/\s+/g, " ").trim();

const singular = (p: string) => (p.length > 4 && p.endsWith("s") ? p.slice(0, -1) : p);

/** As fichas que combinam com a pergunta, da mais provável para a menos. */
export function fichasDaPergunta(pergunta: string, extras: ItemDescarte[] = [], max = 3): ItemDescarte[] {
  const q = normal(pergunta);
  if (q.length < 2) return [];
  const palavras = q.split(" ").filter((p) => p.length >= 3 && !PARADAS.has(p) && !SUJO.test(p)).map(singular);
  const achados: ItemDescarte[] = [];
  const junta = (lista: ItemDescarte[]) => { for (const it of lista) if (!achados.some((a) => a.id === it.id)) achados.push(it); };
  const tentar = (texto: string) => junta([...buscar(texto, max), ...buscarExtras(texto, extras)]);
  tentar(q);
  if (palavras.length) tentar(palavras.join(" "));
  // pares de palavras ("caixa pizza") e depois palavras soltas ("isopor")
  for (let i = 0; i + 1 < palavras.length && achados.length < max; i++) tentar(`${palavras[i]} ${palavras[i + 1]}`);
  for (const p of palavras) if (achados.length < max && p.length >= 4) tentar(p);
  return achados.slice(0, max);
}

function buscarExtras(texto: string, extras: ItemDescarte[]) {
  const q = normal(texto);
  return extras.filter((it) => [it.nome, ...(it.outros ?? [])].some((n) => normal(n).includes(q)));
}

/** A resposta montada a partir das fichas, em até 3 frases. */
export function respostaLocal(pergunta: string, fichas: ItemDescarte[]): string {
  if (!fichas.length) {
    return "Não achei esse item no catálogo. Na dúvida, não jogue no reciclável: um item errado pode estragar o lote. " +
      "Pergunte à cooperativa ou à prefeitura, ou tire uma foto do item.";
  }
  const it = fichas[0];
  const l = lixeiraDe(it);
  const frases = [`${it.nome}: lixeira ${l.bin} (${l.name}).`];
  let lavar = false;
  if (SUJO.test(normal(pergunta))) {
    if (l.name === "Papel") frases.push("Se estiver engordurado ou com comida, vai no rejeito: a gordura estraga o lote de papel.");
    else if (["Plástico", "Metal", "Vidro"].includes(l.name)) {
      frases.push("Sujo? Raspe a sobra e passe uma água rápida; não precisa ficar brilhando.");
      lavar = true;
    }
  }
  if (it.partes) frases.push(`Separe as partes: ${it.partes}`);
  else if (it.antes && !(lavar && /raspe|agua|água|enxágue/i.test(it.antes))) frases.push(it.antes);
  if (it.varia) frases.push("Isso pode variar na sua cidade: confira com a cooperativa ou a prefeitura.");
  else if (it.porque && frases.length < 3) frases.push(it.porque);
  return frases.slice(0, 3).join(" ");
}

/** O que vai para o servidor (só o necessário para o Gemini responder). */
export function fichasParaServidor(fichas: ItemDescarte[]) {
  return fichas.map(({ nome, lixeira, antes, porque, partes, varia }) => ({ nome, lixeira, antes, porque, partes, varia }));
}

// ---------------------------------------------------------------- voz (reconhecimento do navegador)
type Reconhecedor = {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
};

export function podeOuvir() {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Ouve uma frase em português. No Chrome e no Edge o áudio vai para o serviço de voz do navegador (precisa de
 *  internet); o V.E.R.D.E. só recebe o texto, e só se a pessoa enviar a pergunta. */
export function ouvir(): { promessa: Promise<string>; parar: () => void } {
  const w = window as unknown as Record<string, new () => Reconhecedor>;
  const R = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = new R();
  rec.lang = "pt-BR";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  const promessa = new Promise<string>((resolve, reject) => {
    let texto = "";
    rec.onresult = (e) => { texto = e.results[0]?.[0]?.transcript ?? ""; };
    rec.onerror = (e) => reject(new Error(e.error === "not-allowed"
      ? "O navegador não deixou usar o microfone. Permita o acesso ou digite a pergunta."
      : e.error === "no-speech" ? "Não ouvi nada. Tente de novo, mais perto do microfone."
        : "Não consegui ouvir (sem internet ou sem microfone). Digite a pergunta."));
    rec.onend = () => (texto ? resolve(texto) : reject(new Error("Não ouvi nada. Tente de novo.")));
  });
  rec.start();
  return { promessa, parar: () => rec.stop() };
}
