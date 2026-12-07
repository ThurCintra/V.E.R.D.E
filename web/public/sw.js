// Service worker do V.E.R.D.E.: guarda as páginas e os arquivos do site para funcionarem sem internet.
// - Páginas (HTML): rede primeiro; sem rede, a cópia guardada.
// - Arquivos do Next (/_next/static, com hash no nome) e imagens: cópia guardada primeiro.
// - /api nunca é guardada (a análise da foto precisa do servidor).
// Ao instalar, baixa todas as páginas e os arquivos que elas usam, então a busca "Onde jogar?" funciona offline
// mesmo que a pessoa nunca a tenha aberto. Mude VERSAO para forçar a limpeza do cache antigo.
const VERSAO = "verde-v6";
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
