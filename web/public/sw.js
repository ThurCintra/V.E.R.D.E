// Service worker do V.E.R.D.E.: guarda as páginas e os arquivos do site para funcionarem sem internet.
// - Páginas (HTML): rede primeiro; sem rede, a cópia guardada.
// - Arquivos do Next (/_next/static, com hash no nome) e imagens: cópia guardada primeiro.
// - /api nunca é guardada (a análise da foto precisa do servidor).
// Ao instalar, baixa todas as páginas e os arquivos que elas usam, então a busca "Onde jogar?" funciona offline
// mesmo que a pessoa nunca a tenha aberto. Mude VERSAO para forçar a limpeza do cache antigo.
const VERSAO = "verde-v8";
const PAGINAS = ["/", "/onde-jogar/", "/impacto/", "/ensinar/", "/metodologia/", "/modelo/", "/privacidade/",
  "/atividades/", "/atividades/etiquetas/", "/mapa/",
  "/grupo/", "/grupo/relatorio/", "/painel/"];
const EXTRAS = ["/icone.svg", "/icone.png", "/logo.svg", "/logo_escuro.svg", "/manifest.webmanifest", "/modelo.json"];

async function precache() {
  const cache = await caches.open(VERSAO);
  const urls = new Set(EXTRAS);
  for (const pagina of PAGINAS) {
    try {
      const resp = await fetch(pagina, { cache: "no-cache" });
      if (!resp.ok) continue;
      const html = await resp.clone().text();
      await cache.put(pagina, resp);
      urls.add(`${pagina}index.txt`);  // o que o <Link> do Next busca ao trocar de página
      for (const m of html.matchAll(/["'(](\/_next\/static\/[^"'()\s]+)/g)) urls.add(m[1]);
    } catch {
      /* sem rede na instalação: fica para a próxima visita */
    }
  }
  await Promise.all([...urls].map((u) => cache.add(u).catch(() => undefined)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("verde-") && k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // "Compartilhar" do celular (share_target do manifesto): guarda a foto e abre a tela de separar com ela
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/compartilhar/") {
    event.respondWith((async () => {
      try {
        const dados = await req.formData();
        const foto = dados.get("foto");
        if (foto && typeof foto !== "string") {
          await (await caches.open("compartilhado")).put("/__foto-compartilhada", new Response(foto, { headers: { "Content-Type": foto.type || "image/jpeg" } }));
          return Response.redirect("/?compartilhado=1", 303);
        }
      } catch { /* sem foto: abre a tela normal */ }
      return Response.redirect("/", 303);
    })());
    return;
  }
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp.ok) caches.open(VERSAO).then((c) => c.put(req, resp.clone()));
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(VERSAO);
          const path = url.pathname.endsWith("/") ? url.pathname : url.pathname + "/";
          return (await cache.match(req, { ignoreSearch: true })) ?? (await cache.match(path)) ?? (await cache.match("/"));
        }),
    );
    return;
  }

  // index.txt (o que o <Link> do Next busca ao trocar de página) vem com ?_rsc=… diferente a cada build:
  // rede primeiro; sem rede, a cópia guardada pelo caminho
  if (url.pathname.endsWith("/index.txt")) {
    event.respondWith(fetch(req).catch(async () => (await caches.match(url.pathname)) ?? Response.error()));
    return;
  }

  event.respondWith(
    caches.match(req).then((guardado) => guardado ?? fetch(req).then((resp) => {
      if (resp.ok && (url.pathname.startsWith("/_next/static/") || /\.(svg|png|jpg|json|webmanifest)$/.test(url.pathname))) {
        const copia = resp.clone();
        caches.open(VERSAO).then((c) => c.put(req, copia));
      }
      return resp;
    })),
  );
});

// ---------------------------------------------------------------- aviso da coleta (melhoria 8)
// A página manda os dias da coleta; com o site instalado (Chrome/Edge), o "periodicsync" acorda o service worker de
// tempos em tempos e ele avisa na véspera à noite ou no dia. Mesma regra de web/lib/aviso.ts.
const CACHE_AVISO = "aviso-coleta";  // fora do prefixo "verde-", que é limpo a cada versão
const JS_DIA = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

async function lerAviso() {
  const r = await (await caches.open(CACHE_AVISO)).match("/__aviso.json");
  return r ? r.json() : { aviso: null, ultimo: null };
}

async function gravarAviso(dados) {
  await (await caches.open(CACHE_AVISO)).put("/__aviso.json", new Response(JSON.stringify(dados)));
}

function avisoDevido(a, agora, ultimo) {
  const [h, m] = a.hora.split(":").map(Number);
  let coleta = null;
  for (let i = 0; i <= 7 && !coleta; i++) {
    const d = new Date(agora);
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d > agora && a.dias.some((x) => JS_DIA[x] === d.getDay())) coleta = d;
  }
  if (!coleta) return null;
  const inicio = new Date(coleta);
  if (a.quando === "vespera") { inicio.setDate(inicio.getDate() - 1); inicio.setHours(19, 0, 0, 0); }
  else inicio.setTime(coleta.getTime() - 2 * 3600 * 1000);
  const chave = `${coleta.getFullYear()}-${coleta.getMonth() + 1}-${coleta.getDate()}`;
  return agora >= inicio && ultimo !== chave ? chave : null;
}

async function conferirAviso() {
  const dados = await lerAviso();
  if (!dados.aviso) return;
  const chave = avisoDevido(dados.aviso, new Date(), dados.ultimo);
  if (!chave) return;
  await gravarAviso({ ...dados, ultimo: chave });
  const texto = dados.aviso.quando === "vespera"
    ? `Amanhã tem coleta seletiva às ${dados.aviso.hora}. Separe o reciclável limpo e seco.`
    : `Hoje tem coleta seletiva às ${dados.aviso.hora}. Ponha o reciclável para fora antes do caminhão passar.`;
  await self.registration.showNotification("Coleta seletiva", { body: texto, icon: "/icone.png", tag: "verde-coleta", lang: "pt-BR" });
}

self.addEventListener("message", (event) => {
  if (event.data?.tipo === "aviso-coleta") {
    event.waitUntil(lerAviso().then((d) => gravarAviso({ aviso: event.data.aviso, ultimo: d.ultimo })));
  }
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "verde-coleta") event.waitUntil(conferirAviso());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow("/mapa/"))));
});
