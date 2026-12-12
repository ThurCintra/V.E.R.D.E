// Aviso da coleta neste aparelho (melhoria 8). Sem servidor de notificações: o próprio aparelho decide.
// - Com o site instalado no Chrome/Edge, o service worker confere de tempos em tempos (Periodic Background Sync)
//   e avisa mesmo com o site fechado; o navegador escolhe o momento exato (pode atrasar algumas horas).
// - Em qualquer navegador, a página confere ao abrir e avisa se estiver na hora.
// Para hora certa, o .ics ou o Google Agenda continuam sendo o caminho mais confiável.

export type Aviso = { dias: string[]; hora: string; quando: "vespera" | "dia" };

const CHAVE = "verde-aviso-coleta";
const ULTIMO = "verde-aviso-ultimo";
export const JS_DIA: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const HORA_VESPERA = 19; // na véspera, avisa a partir das 19h
const ANTES_NO_DIA_H = 2; // no dia, avisa a partir de 2 h antes

const dataCurta = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** A próxima coleta (hoje ainda por vir, ou nos próximos 7 dias). */
export function proximaColeta(a: Aviso, agora = new Date()): Date | null {
  const [h, m] = a.hora.split(":").map(Number);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(agora);
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d > agora && a.dias.some((x) => JS_DIA[x] === d.getDay())) return d;
  }
  return null;
}

/** O aviso devido agora (a coleta a que ele se refere) ou null. */
export function avisoDevido(a: Aviso, agora = new Date(), ultimo: string | null = null): Date | null {
  const coleta = proximaColeta(a, agora);
  if (!coleta) return null;
  const inicio = new Date(coleta);
  if (a.quando === "vespera") {
    inicio.setDate(inicio.getDate() - 1);
    inicio.setHours(HORA_VESPERA, 0, 0, 0);
  } else {
    inicio.setTime(coleta.getTime() - ANTES_NO_DIA_H * 3600 * 1000);
  }
  return agora >= inicio && ultimo !== dataCurta(coleta) ? coleta : null;
}

export function textoAviso(a: Aviso, coleta: Date) {
  const hora = a.hora;
  return a.quando === "vespera"
    ? `Amanhã tem coleta seletiva às ${hora}. Separe o reciclável limpo e seco.`
    : `Hoje tem coleta seletiva às ${hora}. Ponha o reciclável para fora antes do caminhão passar.`;
}

export function avisoSalvo(): Aviso | null {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? "null");
  } catch {
    return null;
  }
}

async function mandarAoServiceWorker(aviso: Aviso | null) {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  reg.active?.postMessage({ tipo: "aviso-coleta", aviso });
  const sync = (reg as unknown as { periodicSync?: { register(t: string, o: object): Promise<void>; unregister(t: string): Promise<void> } }).periodicSync;
  if (!sync) return;
  try {
    if (aviso) await sync.register("verde-coleta", { minInterval: 4 * 3600 * 1000 });
    else await sync.unregister("verde-coleta");
  } catch { /* só funciona com o site instalado: a página continua conferindo ao abrir */ }
}

/** Liga o aviso: pede permissão de notificação e guarda os dias. Devolve se o aparelho deixou. */
export async function ligarAviso(a: Aviso): Promise<"ok" | "negado" | "sem-suporte"> {
  if (typeof Notification === "undefined") return "sem-suporte";
  const permissao = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permissao !== "granted") return "negado";
  localStorage.setItem(CHAVE, JSON.stringify(a));
  await mandarAoServiceWorker(a);
  return "ok";
}

export async function desligarAviso() {
  localStorage.removeItem(CHAVE);
  await mandarAoServiceWorker(null);
}

/** Chamado ao abrir o site: se estiver na hora, avisa (uma vez por coleta). */
export async function conferirAviso(agora = new Date()) {
  const a = avisoSalvo();
  if (!a || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const coleta = avisoDevido(a, agora, localStorage.getItem(ULTIMO));
  if (!coleta) return;
  localStorage.setItem(ULTIMO, dataCurta(coleta));
  const opcoes = { body: textoAviso(a, coleta), icon: "/icone.png", tag: "verde-coleta", lang: "pt-BR" };
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) await reg.showNotification("Coleta seletiva", opcoes);
    else new Notification("Coleta seletiva", opcoes);
  } catch {
    new Notification("Coleta seletiva", opcoes);
  }
}

/** Link do Google Agenda: evento semanal; a própria agenda avisa por e-mail ou no celular, como a pessoa configurar. */
export function linkGoogleAgenda(dias: string[], hora: string, agora = new Date()): string {
  const a: Aviso = { dias, hora, quando: "dia" };
  const ini = proximaColeta(a, agora) ?? agora;
  const fim = new Date(ini.getTime() + 3600 * 1000);
  const f = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}T` +
    `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: "Coleta seletiva",
    details: "Separe o reciclável (limpo e seco) e ponha para fora antes do caminhão passar. Lembrete criado no V.E.R.D.E.",
    dates: `${f(ini)}/${f(fim)}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${dias.join(",")}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
