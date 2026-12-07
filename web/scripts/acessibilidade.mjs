// Teste automático de acessibilidade (WCAG 2.2 AA) com o axe, em cada página do site já gerado (out/).
// Uso: npm run build && npx playwright install chromium && npm run a11y
// Sai com erro se alguma página tiver violação séria ou crítica; as moderadas só aparecem no relatório.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const OUT = fileURLToPath(new URL("../out/", import.meta.url));
const PAGINAS = ["/", "/onde-jogar/", "/impacto/", "/ensinar/", "/metodologia/", "/modelo/", "/privacidade/",
  "/atividades/", "/atividades/etiquetas/", "/mapa/",
  "/grupo/", "/grupo/relatorio/", "/painel/", "/atividades/controle/", "/pesquisa/"];
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".txt": "text/plain", ".ico": "image/x-icon" };
const GRAVES = new Set(["serious", "critical"]);

// Servidor estático do out/; a API não existe aqui (/api responde 404 e as páginas mostram o estado sem dados)
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  if (!extname(path)) path = join(path, "index.html");
  try {
    const body = await readFile(join(OUT, path));
    res.writeHead(200, { "Content-Type": TIPOS[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
let falhas = 0;
for (const esquema of ["light", "dark"]) {
  const context = await browser.newContext({ colorScheme: esquema });  // o axe exige uma página de um contexto
  const page = await context.newPage();
  for (const rota of PAGINAS) {
    await page.goto(base + rota, { waitUntil: "networkidle" });
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const graves = violations.filter((v) => GRAVES.has(v.impact));
    const status = graves.length ? "FALHOU" : "ok";
    console.log(`${status.padEnd(6)} ${esquema.padEnd(5)} ${rota}${violations.length ? ` (${violations.length} regra(s))` : ""}`);
    for (const v of violations) {
      console.log(`   [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}x)`);
      for (const n of v.nodes.slice(0, 3)) console.log(`      ${n.target.join(" ")}`);
    }
    falhas += graves.length;
  }
  await context.close();
}
await browser.close();
server.close();
if (falhas) {
  console.error(`\n${falhas} violação(ões) séria(s) ou crítica(s).`);
  process.exit(1);
}
console.log("\nNenhuma violação séria ou crítica.");
