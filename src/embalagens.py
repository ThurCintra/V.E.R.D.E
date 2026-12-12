"""Embalagens pelo código de barras (melhorias 1, 4 e 6 da pesquisa de projetos semelhantes).

Três fontes, nesta ordem:

1. **Biblioteca da comunidade**: embalagens que visitantes descreveram (parte por parte) e que alguém do projeto
   aprovou. Funciona como o Scrapp: cada embalagem nova ensinada fica para todo mundo.
2. **Open Food Facts** (base aberta, ODbL): quando o produto tem as embalagens cadastradas (``packagings``).
   No Brasil isso é raro; a resposta fica em memória por 1 dia para não repetir a consulta.
3. **O nome do produto**: "lata", "garrafa", "vidro", "caixa"… dão uma pista, marcada como palpite.

Sem nenhuma das três, a resposta diz que não sabe e pede para a pessoa ensinar (vai para a fila de revisão).

Cada consulta é registrada **sem nada de quem consultou** (só código, marca, de onde veio a resposta e as lixeiras),
para o relatório de embalagens que mais geram dúvida, por marca (melhoria 6).
"""

from __future__ import annotations

import json
import logging
import re
import time
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Callable

import numpy as np

from src.database import Database

log = logging.getLogger(__name__)

PLASTICO, PAPEL, METAL, VIDRO, REJEITO, ESPECIAL = (
    "Plástico", "Papel", "Metal", "Vidro", "Orgânico/Rejeito", "Descarte especial")
LIXEIRAS = (PLASTICO, PAPEL, METAL, VIDRO, REJEITO, ESPECIAL)
OFF_URL = "https://world.openfoodfacts.org/api/v2/product/{codigo}.json"
OFF_CAMPOS = "product_name,product_name_pt,brands,packagings,packaging_materials_tags"
USER_AGENT = "VERDE/1.2 (detector de residuos, projeto educativo)"
CACHE_SEGUNDOS = 24 * 3600
MINIMO_MARCA = 3  # o relatório só mostra uma marca com pelo menos 3 consultas

SCHEMA = """
CREATE TABLE IF NOT EXISTS embalagens_comunidade (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo  TEXT NOT NULL,
    nome    TEXT NOT NULL,
    marca   TEXT,
    partes  TEXT NOT NULL,          -- JSON: [{"parte": "garrafa", "lixeira": "Plástico"}, ...]
    status  TEXT NOT NULL,          -- pendente | aprovada | recusada
    ts      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_emb_codigo ON embalagens_comunidade (codigo, status);
CREATE TABLE IF NOT EXISTS embalagens_consultas (  -- sem IP, sem sessão: só o produto e o que respondemos
    ts       TEXT NOT NULL,
    codigo   TEXT NOT NULL,
    marca    TEXT,
    nome     TEXT,
    fonte    TEXT NOT NULL,         -- comunidade | openfoodfacts | nome | nenhuma
    lixeiras TEXT NOT NULL          -- JSON: lixeiras das partes
);
"""

# Material do Open Food Facts (en:...) -> lixeira. A ordem importa: "carton" antes de "plastic".
_MATERIAIS = [
    (("tetra", "liquid-beverage-carton", "beverage-carton", "carton"), PAPEL),
    (("multilayer", "mixed", "composite", "metallised", "metallized"), REJEITO),
    (("polystyrene", "eps", "styrofoam"), PLASTICO),
    (("aluminium", "aluminum", "steel", "metal", "tin"), METAL),
    (("glass",), VIDRO),
    (("paper", "cardboard", "kraft", "corrugated"), PAPEL),
    (("plastic", "pet", "hdpe", "ldpe", "pp-", "polypropylene", "polyethylene", "pvc", "bioplastic"), PLASTICO),
    (("wood", "cork", "fabric", "textile", "ceramic", "porcelain"), REJEITO),
]
_FORMAS = {
    "bottle": "garrafa", "cap": "tampa", "lid": "tampa", "jar": "pote", "pot": "pote", "tub": "pote", "can": "lata",
    "box": "caixa", "case": "caixa", "bag": "embalagem", "sachet": "sachê", "film": "filme", "wrapper": "embalagem",
    "wrap": "embalagem", "tray": "bandeja", "label": "rótulo", "seal": "lacre", "brick": "caixa", "pouch": "embalagem",
    "cup": "copo", "blister": "cartela", "packet": "pacote", "capsule": "cápsula", "straw": "canudo",
}
# Pistas no nome do produto (sem acento, minúsculo) -> (parte, lixeira). A primeira que bater vale.
_PISTAS_NOME = [
    (r"\blat(a|inha)\b|\bsachet?\b de aluminio", ("lata", METAL)),
    (r"\bvidro\b|\blong ?neck\b|\bgarrafa de vidro\b", ("garrafa ou pote de vidro", VIDRO)),
    (r"\bcaixa\b.*\b(leite|suco|creme)\b|\btetra ?pak\b|\blonga vida\b|\bcaixinha\b", ("caixa longa vida", PAPEL)),
    (r"\bpet\b|\bgarrafa\b|\b\d+([.,]\d+)? ?(l|lt|litros?)\b|\brefrigerante\b|\bagua mineral\b",
     ("garrafa plástica", PLASTICO)),
    (r"\bpote\b|\biogurte\b|\bmargarina\b", ("pote plástico", PLASTICO)),
    (r"\bsalgadinho\b|\bbatata (frita|chips)\b|\bchips\b|\bwafer\b|\bbiscoito recheado\b",
     ("pacote metalizado", REJEITO)),
    (r"\bcaixa\b|\bcereal\b|\bpapelao\b", ("caixa de papel", PAPEL)),
    (r"\bpilha\b|\bbateria\b|\blampada\b", ("o próprio produto", ESPECIAL)),
]


def _sem_acento(s: str) -> str:
    return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower().strip()


def _agora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def codigo_valido(codigo: str) -> bool:
    """EAN-8, UPC-A (12), EAN-13 ou GTIN-14, com o dígito verificador certo."""
    if not re.fullmatch(r"\d{8}|\d{12,14}", codigo or ""):
        return False
    digitos = [int(c) for c in codigo]
    soma = sum(d * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(digitos[:-1])))
    return (10 - soma % 10) % 10 == digitos[-1]


def limpar_codigo(codigo: str) -> str:
    return re.sub(r"\D", "", codigo or "")


# Larguras (em módulos) dos 4 trechos de cada dígito do EAN-13: L e G na metade esquerda, R na direita
_EAN_L = {(3, 2, 1, 1): 0, (2, 2, 2, 1): 1, (2, 1, 2, 2): 2, (1, 4, 1, 1): 3, (1, 1, 3, 2): 4,
          (1, 2, 3, 1): 5, (1, 1, 1, 4): 6, (1, 3, 1, 2): 7, (1, 2, 1, 3): 8, (3, 1, 1, 2): 9}
_EAN_G = {tuple(reversed(k)): v for k, v in _EAN_L.items()}
_EAN_PRIMEIRO = {"LLLLLL": 0, "LLGLGG": 1, "LLGGLG": 2, "LLGGGL": 3, "LGLLGG": 4, "LGGLLG": 5, "LGGGLL": 6,
                 "LGLGLG": 7, "LGLGGL": 8, "LGGLGL": 9}


def _digito(trechos: list[float]) -> tuple[int, str] | None:
    modulo = sum(trechos) / 7
    chave = tuple(max(1, min(4, round(t / modulo))) for t in trechos)
    if chave in _EAN_L:
        return _EAN_L[chave], "L"
    if chave in _EAN_G:
        return _EAN_G[chave], "G"
    return None


def _ean13_na_linha(linha: np.ndarray) -> str | None:
    """Lê um EAN-13 numa linha da imagem: barras escuras viram trechos, e as larguras viram dígitos."""
    lo, hi = float(linha.min()), float(linha.max())
    if hi - lo < 40:
        return None
    escuro = linha < (lo + hi) / 2
    muda = np.flatnonzero(np.diff(escuro.astype(np.int8))) + 1
    limites = np.concatenate(([0], muda, [len(linha)]))
    larguras = np.diff(limites).astype(float)
    cores = escuro[limites[:-1]]
    for i in range(1, len(larguras) - 59):
        if not cores[i]:
            continue
        t = larguras[i : i + 59]
        modulo = t.sum() / 95
        guardas = list(t[:3]) + list(t[27:32]) + list(t[56:59])
        if any(abs(g / modulo - 1) > 0.6 for g in guardas) or larguras[i - 1] < 3 * modulo:
            continue  # sem as guardas finas (ou sem margem branca), não é o início de um EAN-13
        digitos, paridade = [], ""
        for k in range(6):
            d = _digito(list(t[3 + 4 * k : 7 + 4 * k]))
            if d is None:
                break
            digitos.append(d[0])
            paridade += d[1]
        else:
            for k in range(6):
                d = _digito(list(t[32 + 4 * k : 36 + 4 * k]))
                if d is None or d[1] != "L":  # o R tem as mesmas larguras do L
                    break
                digitos.append(d[0])
            else:
                if paridade in _EAN_PRIMEIRO:
                    codigo = str(_EAN_PRIMEIRO[paridade]) + "".join(map(str, digitos))
                    if codigo_valido(codigo):
                        return codigo
    return None


def _ler_por_linhas(cinza: np.ndarray) -> str | None:
    import cv2

    for img in (cinza, cv2.rotate(cinza, cv2.ROTATE_90_CLOCKWISE)):
        h = img.shape[0]
        for frac in np.linspace(0.2, 0.8, 13):
            linha = cv2.GaussianBlur(img[int(h * frac)].reshape(1, -1), (3, 1), 0).ravel()
            for sentido in (linha, linha[::-1]):
                if codigo := _ean13_na_linha(sentido):
                    return codigo
    return None


def ler_codigo(imagem: np.ndarray) -> str | None:
    """Lê o código de barras de uma foto. O detector do OpenCV acha códigos pequenos e inclinados; a leitura por
    linhas (EAN-13) acha os grandes, de perto, que ele perde. Só aceita código com dígito verificador certo."""
    import cv2

    cinza = cv2.cvtColor(imagem, cv2.COLOR_BGR2GRAY) if imagem.ndim == 3 else imagem
    leitor = cv2.barcode.BarcodeDetector()
    tentativas = [cinza]
    if max(cinza.shape[:2]) < 1200:
        tentativas.append(cv2.resize(cinza, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC))
    for img in tentativas:
        try:
            texto, _pontos, _ = leitor.detectAndDecode(img)
        except cv2.error:
            texto = ""
        if codigo_valido(codigo := limpar_codigo(texto)):
            return codigo
    return _ler_por_linhas(cinza)


def lixeira_do_material(material: str) -> str | None:
    m = (material or "").lower()
    for chaves, lixeira in _MATERIAIS:
        if any(c in m for c in chaves):
            return lixeira
    return None


_MATERIAL_PT = [  # nome do material em português, do mais específico para o mais geral
    ("pet", "PET (1)"), ("hdpe", "PEAD (2)"), ("pvc", "PVC (3)"), ("ldpe", "PEBD (4)"), ("pp-5", "PP (5)"),
    ("polypropylene", "PP (5)"), ("polystyrene", "isopor/PS (6)"), ("liquid-beverage-carton", "longa vida"),
    ("tetra", "longa vida"), ("carton", "longa vida"), ("aluminium", "alumínio"), ("aluminum", "alumínio"),
    ("steel", "aço"), ("tin", "lata de aço"), ("metal", "metal"), ("glass", "vidro"), ("cardboard", "papelão"),
    ("paper", "papel"), ("multilayer", "multicamada"), ("composite", "multicamada"), ("plastic", "plástico"),
    ("wood", "madeira"), ("ceramic", "cerâmica"),
]


def _material_pt(material: str) -> str:
    m = (material or "").lower().removeprefix("en:")
    for chave, nome in _MATERIAL_PT:
        if chave in m:
            return nome
    return m.replace("-", " ")


def _forma(shape: str) -> str:
    s = (shape or "").lower().removeprefix("en:")
    for chave, nome in _FORMAS.items():
        if chave in s:
            return nome
    return s.replace("-", " ") or "embalagem"


def partes_do_off(produto: dict) -> list[dict]:
    """As partes da embalagem a partir dos ``packagings`` do Open Food Facts; partes sem material ficam de fora."""
    partes = []
    for p in produto.get("packagings") or []:
        lixeira = lixeira_do_material(p.get("material", ""))
        if lixeira:
            partes.append({"parte": _forma(p.get("shape", "")), "lixeira": lixeira,
                           "material": _material_pt(p.get("material", ""))})
    if not partes:  # às vezes só há a lista de materiais, sem as partes
        for m in produto.get("packaging_materials_tags") or []:
            if lixeira := lixeira_do_material(m):
                partes.append({"parte": "embalagem", "lixeira": lixeira, "material": _material_pt(m)})
    vistos, unicas = set(), []
    for p in partes:
        if (p["parte"], p["lixeira"]) not in vistos:
            vistos.add((p["parte"], p["lixeira"]))
            unicas.append(p)
    return unicas


def partes_do_nome(nome: str) -> list[dict]:
    n = _sem_acento(nome)
    for padrao, (parte, lixeira) in _PISTAS_NOME:
        if re.search(padrao, n):
            return [{"parte": parte, "lixeira": lixeira}]
    return []


def _http_get_json(url: str, params: dict) -> dict | None:
    import requests

    r = requests.get(url, params=params, headers={"User-Agent": USER_AGENT}, timeout=8)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    return r.json()


class Embalagens:
    def __init__(self, db: Database, http_get: Callable[[str, dict], dict | None] | None | str = "padrao"):
        """``http_get=None``: sem consulta ao Open Food Facts (só comunidade e palpite pelo nome)."""
        self._conn, self._lock = db._conn, db._lock
        self._conn.executescript(SCHEMA)
        self._http_get = _http_get_json if http_get == "padrao" else http_get
        self._cache: dict[str, tuple[float, dict | None]] = {}

    # ------------------------------------------------------------ consulta
    def _off(self, codigo: str) -> dict | None:
        agora = time.monotonic()
        if (achado := self._cache.get(codigo)) and agora - achado[0] < CACHE_SEGUNDOS:
            return achado[1]
        produto = None
        if self._http_get is not None:
            try:
                dados = self._http_get(OFF_URL.format(codigo=codigo), {"fields": OFF_CAMPOS})
                if dados and dados.get("status") == 1:
                    produto = dados.get("product") or {}
            except Exception as err:  # sem internet, fora do ar: segue para o palpite pelo nome
                log.info("Open Food Facts indisponível: %s", err)
                return None  # não guarda no cache: tenta de novo na próxima
        self._cache[codigo] = (agora, produto)
        return produto

    def _da_comunidade(self, codigo: str) -> dict | None:
        row = self._conn.execute(
            "SELECT nome, marca, partes FROM embalagens_comunidade WHERE codigo = ? AND status = 'aprovada'"
            " ORDER BY id DESC LIMIT 1", (codigo,)).fetchone()
        return {"nome": row[0], "marca": row[1], "partes": json.loads(row[2])} if row else None

    def consultar(self, codigo: str) -> dict:
        """O que fazer com a embalagem do produto. ``fonte`` diz de onde veio; ``palpite`` pede para conferir."""
        codigo = limpar_codigo(codigo)
        if not codigo_valido(codigo):
            raise ValueError("Código de barras inválido: confira os números (8, 12, 13 ou 14 dígitos)")
        resp = {"codigo": codigo, "nome": None, "marca": None, "partes": [], "fonte": "nenhuma", "palpite": False}
        if comunidade := self._da_comunidade(codigo):
            resp.update(comunidade, fonte="comunidade")
        else:
            produto = self._off(codigo)
            if produto is not None:
                resp["nome"] = produto.get("product_name_pt") or produto.get("product_name") or None
                resp["marca"] = (produto.get("brands") or "").split(",")[0].strip() or None
                if partes := partes_do_off(produto):
                    resp.update(partes=partes, fonte="openfoodfacts")
            if not resp["partes"] and resp["nome"] and (partes := partes_do_nome(resp["nome"])):
                resp.update(partes=partes, fonte="nome", palpite=True)
        self._registrar(resp)
        return resp

    def _registrar(self, resp: dict) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO embalagens_consultas (ts, codigo, marca, nome, fonte, lixeiras) VALUES (?, ?, ?, ?, ?, ?)",
                (_agora(), resp["codigo"], resp["marca"], resp["nome"], resp["fonte"],
                 json.dumps(sorted({p["lixeira"] for p in resp["partes"]}), ensure_ascii=False)))

    # ------------------------------------------------------------ biblioteca da comunidade
    def ensinar(self, codigo: str, nome: str, marca: str | None, partes: list[dict]) -> int:
        """Uma pessoa descreve a embalagem, parte por parte. Fica pendente até alguém do projeto aprovar."""
        codigo = limpar_codigo(codigo)
        if not codigo_valido(codigo):
            raise ValueError("Código de barras inválido")
        nome = (nome or "").strip()[:120]
        if len(nome) < 2:
            raise ValueError("Diga o nome do produto")
        limpas = []
        for p in partes[:8]:
            parte = str(p.get("parte", "")).strip()[:40]
            if parte and p.get("lixeira") in LIXEIRAS:
                limpas.append({"parte": parte, "lixeira": p["lixeira"]})
        if not limpas:
            raise ValueError("Diga pelo menos uma parte da embalagem e a lixeira dela")
        with self._lock, self._conn:
            pendentes = self._conn.execute(
                "SELECT COUNT(*) FROM embalagens_comunidade WHERE status = 'pendente'").fetchone()[0]
            if pendentes >= 500:
                raise ValueError("A fila de revisão está cheia. Tente de novo em alguns dias.")
            cur = self._conn.execute(
                "INSERT INTO embalagens_comunidade (codigo, nome, marca, partes, status, ts) VALUES (?, ?, ?, ?, 'pendente', ?)",
                (codigo, nome, (marca or "").strip()[:60] or None, json.dumps(limpas, ensure_ascii=False), _agora()))
            return cur.lastrowid

    def pendentes(self) -> list[dict]:
        rows = self._conn.execute(
            "SELECT id, codigo, nome, marca, partes, ts FROM embalagens_comunidade WHERE status = 'pendente' ORDER BY id")
        return [{"id": r[0], "codigo": r[1], "nome": r[2], "marca": r[3], "partes": json.loads(r[4]), "ts": r[5]}
                for r in rows]

    def decidir(self, id_: int, aprovar: bool) -> bool:
        with self._lock, self._conn:
            return self._conn.execute(
                "UPDATE embalagens_comunidade SET status = ? WHERE id = ? AND status = 'pendente'",
                ("aprovada" if aprovar else "recusada", id_)).rowcount == 1

    # ------------------------------------------------------------ relatório para marcas (melhoria 6)
    def relatorio(self, minimo: int = MINIMO_MARCA) -> dict:
        """Por marca: quantas consultas, quantas sem informação da embalagem e quantas com parte que vai no rejeito
        (embalagem difícil de reciclar). Marcas com menos de ``minimo`` consultas ficam de fora."""
        por_marca: dict[str, Counter] = defaultdict(Counter)
        sem_info: Counter = Counter()
        fontes: Counter = Counter()
        for marca, nome, codigo, fonte, lixeiras in self._conn.execute(
                "SELECT marca, nome, codigo, fonte, lixeiras FROM embalagens_consultas"):
            fontes[fonte] += 1
            lx = json.loads(lixeiras)
            c = por_marca[marca or "(marca desconhecida)"]
            c["consultas"] += 1
            if fonte == "nenhuma":
                c["sem_informacao"] += 1
                sem_info[(codigo, nome or "")] += 1
            if REJEITO in lx:
                c["com_rejeito"] += 1
            if len(lx) > 1:
                c["varias_lixeiras"] += 1
        marcas = []
        for marca, c in por_marca.items():
            if c["consultas"] >= minimo:
                n = c["consultas"]
                marcas.append({"marca": marca, "consultas": n, "sem_informacao": c["sem_informacao"],
                               "com_rejeito": c["com_rejeito"], "varias_lixeiras": c["varias_lixeiras"],
                               "taxa_duvida": round((c["sem_informacao"] + c["com_rejeito"]) / n, 3)})
        marcas.sort(key=lambda m: (-m["taxa_duvida"], -m["consultas"]))
        return {
            "minimo": minimo,
            "total": sum(fontes.values()),
            "fontes": dict(fontes),
            "marcas": marcas,
            "sem_informacao": [{"codigo": k[0], "nome": k[1], "consultas": n} for k, n in sem_info.most_common(20)],
        }
