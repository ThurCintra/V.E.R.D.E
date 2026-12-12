"""Grupos: turmas de escola, andares de condomínio, setores de empresa (itens 4.1, 4.6, 5.1 e 5.2 do plano).

Sem login e sem e-mail. Quem cria o grupo (professor, síndico, gestor) recebe:

- o **código** (``VERDE-7B-K3QX``), que entrega para quem vai participar;
- a **chave**, secreta, que só serve para ver o relatório e apagar o grupo. Fica guardada só como hash.

Quem participa entra com o código e um apelido. Os registros e os resultados das atividades são gravados **por
grupo**, nunca por pessoa: não existe ranking individual. O apelido só conta participação (quantos apelidos
diferentes) e fica guardado com hash, sem o texto.
"""

from __future__ import annotations

import hashlib
import json
import re
import secrets
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone

from src.database import Database

TIPOS = ("turma", "andar", "setor", "grupo")
ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sem 0/O e 1/I, que confundem quem digita
ATIVIDADES = ("quiz", "arraste", "pre", "pos", "treinamento", "controle")  # controle: fotos do gabarito (7.3)
METAS = {"itens": "itens separados", "entregas_kg": "kg entregues a quem recicla", "atividades": "atividades feitas"}
MAX_POR_DIA = 2000  # registros por grupo por dia: um aparelho com defeito não enche o banco

SCHEMA = """
CREATE TABLE IF NOT EXISTS grupos (
    codigo     TEXT PRIMARY KEY,
    nome       TEXT NOT NULL,
    tipo       TEXT NOT NULL,
    chave_hash TEXT NOT NULL,
    criado_em  TEXT NOT NULL,
    regiao     TEXT  -- bairro/região da lista fechada do painel (src/painel.py); nunca endereço
);
CREATE TABLE IF NOT EXISTS grupo_atividades (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    grupo     TEXT NOT NULL REFERENCES grupos (codigo) ON DELETE CASCADE,
    ts        TEXT NOT NULL,
    tipo      TEXT NOT NULL,
    acertos   INTEGER NOT NULL,
    total     INTEGER NOT NULL,
    erros     TEXT NOT NULL  -- JSON: ids do catálogo (web/lib/descarte.ts) que o grupo errou
);
CREATE TABLE IF NOT EXISTS grupo_auditorias (  -- conferência de um lote: quantos itens estavam na lixeira errada
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    grupo    TEXT NOT NULL REFERENCES grupos (codigo) ON DELETE CASCADE,
    ts       TEXT NOT NULL,
    lixeira  TEXT NOT NULL,
    itens    INTEGER NOT NULL,
    errados  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS grupo_metas (  -- meta coletiva (melhoria 7): nunca individual, nunca ranking
    grupo     TEXT PRIMARY KEY REFERENCES grupos (codigo) ON DELETE CASCADE,
    tipo      TEXT NOT NULL,     -- itens | entregas_kg | atividades
    alvo      REAL NOT NULL,
    prazo     TEXT,              -- AAAA-MM-DD (opcional)
    descricao TEXT,
    criada_em TEXT NOT NULL,
    desde     TEXT NOT NULL      -- JSON: último id de cada tabela quando a meta foi criada (conta só o que vem depois)
);
CREATE TABLE IF NOT EXISTS grupo_participantes (
    grupo       TEXT NOT NULL REFERENCES grupos (codigo) ON DELETE CASCADE,
    apelido_hash TEXT NOT NULL,
    PRIMARY KEY (grupo, apelido_hash)
);
"""


def _hash(texto: str) -> str:
    return hashlib.sha256(texto.encode("utf-8")).hexdigest()


def _agora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _sigla(nome: str) -> str:
    """'7º ano B' → '7B': até 3 letras/números do nome, para o código ser reconhecível."""
    ascii_ = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().upper()
    palavras = [p for p in re.findall(r"[A-Z0-9]+", ascii_) if p not in {"ANO", "DO", "DA", "DE", "E", "O", "A"}]
    sigla = "".join(p if p.isdigit() else p[0] for p in palavras)[:3]
    return sigla or "G"


def normalizar_codigo(codigo: str) -> str:
    return re.sub(r"\s+", "", codigo or "").upper()


class Grupos:
    def __init__(self, db: Database):
        self.db = db
        self._conn, self._lock = db._conn, db._lock
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._conn.executescript(SCHEMA)
        if "regiao" not in {row[1] for row in self._conn.execute("PRAGMA table_info(grupos)")}:
            self._conn.execute("ALTER TABLE grupos ADD COLUMN regiao TEXT")

    # ---------------------------------------------------------------- criar, achar, apagar
    def criar(self, nome: str, tipo: str = "turma", regiao: str | None = None, regioes: list[str] | None = None) -> dict:
        nome = (nome or "").strip()[:80]
        if not nome:
            raise ValueError("Dê um nome ao grupo (ex.: 7º ano B)")
        if tipo not in TIPOS:
            raise ValueError(f"Tipo desconhecido: {tipo}")
        regiao = (regiao or "").strip() or None
        if regiao and regiao not in (regioes or []):
            raise ValueError("Escolha o bairro/região da lista")
        chave = secrets.token_urlsafe(18)
        with self._lock, self._conn:
            for _ in range(20):
                codigo = f"VERDE-{_sigla(nome)}-{''.join(secrets.choice(ALFABETO) for _ in range(4))}"
                if not self._conn.execute("SELECT 1 FROM grupos WHERE codigo = ?", (codigo,)).fetchone():
                    break
            self._conn.execute(
                "INSERT INTO grupos (codigo, nome, tipo, chave_hash, criado_em, regiao) VALUES (?, ?, ?, ?, ?, ?)",
                (codigo, nome, tipo, _hash(chave), _agora(), regiao),
            )
        return {"codigo": codigo, "nome": nome, "tipo": tipo, "regiao": regiao, "chave": chave}

    def achar(self, codigo: str) -> dict | None:
        row = self._conn.execute(
            "SELECT codigo, nome, tipo, criado_em, regiao FROM grupos WHERE codigo = ?", (normalizar_codigo(codigo),)
        ).fetchone()
        return dict(zip(("codigo", "nome", "tipo", "criado_em", "regiao"), row)) if row else None

    def confere_chave(self, codigo: str, chave: str | None) -> bool:
        row = self._conn.execute("SELECT chave_hash FROM grupos WHERE codigo = ?", (normalizar_codigo(codigo),)).fetchone()
        return bool(row and chave and secrets.compare_digest(row[0], _hash(chave)))

    def apagar(self, codigo: str) -> None:
        """Apaga o grupo, as atividades, os participantes e os registros dele."""
        codigo = normalizar_codigo(codigo)
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM detections WHERE grupo = ?", (codigo,))
            self._conn.execute("DELETE FROM grupo_atividades WHERE grupo = ?", (codigo,))
            self._conn.execute("DELETE FROM grupo_participantes WHERE grupo = ?", (codigo,))
            self._conn.execute("DELETE FROM grupo_auditorias WHERE grupo = ?", (codigo,))
            self._conn.execute("DELETE FROM grupo_metas WHERE grupo = ?", (codigo,))
            if self._conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'entregas'").fetchone():
                self._conn.execute("DELETE FROM entregas WHERE grupo = ?", (codigo,))
            self._conn.execute("DELETE FROM grupos WHERE codigo = ?", (codigo,))

    # ---------------------------------------------------------------- participar
    def entrar(self, codigo: str, apelido: str) -> dict | None:
        grupo = self.achar(codigo)
        apelido = (apelido or "").strip().lower()
        if grupo and apelido:
            with self._lock, self._conn:
                self._conn.execute(
                    "INSERT OR IGNORE INTO grupo_participantes (grupo, apelido_hash) VALUES (?, ?)",
                    (grupo["codigo"], _hash(f"{grupo['codigo']}:{apelido}")),
                )
        return grupo

    def pode_registrar(self, codigo: str, n: int) -> bool:
        hoje = datetime.now(timezone.utc).date().isoformat()
        (feitos,) = self._conn.execute(
            "SELECT COUNT(*) FROM detections WHERE grupo = ? AND ts >= ?", (codigo, hoje)
        ).fetchone()
        return feitos + n <= MAX_POR_DIA

    def registrar_atividade(self, codigo: str, tipo: str, acertos: int, total: int, erros: list[str]) -> None:
        if tipo not in ATIVIDADES:
            raise ValueError(f"Atividade desconhecida: {tipo}")
        if not 0 <= acertos <= total <= 200:
            raise ValueError("Acertos e total inválidos")
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO grupo_atividades (grupo, ts, tipo, acertos, total, erros) VALUES (?, ?, ?, ?, ?, ?)",
                (normalizar_codigo(codigo), _agora(), tipo, acertos, total, json.dumps([str(e)[:60] for e in erros[:200]])),
            )

    def registrar_auditoria(self, codigo: str, lixeira: str, itens: int, errados: int) -> None:
        """Conferência manual de um lote (5.4): a taxa de contaminação é o que a indústria e a prefeitura pedem."""
        from src.recycling import BINS

        if lixeira not in BINS:
            raise ValueError(f"Lixeira desconhecida: {lixeira}")
        if not 0 <= errados <= itens <= 100000 or itens == 0:
            raise ValueError("Itens e errados inválidos")
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO grupo_auditorias (grupo, ts, lixeira, itens, errados) VALUES (?, ?, ?, ?, ?)",
                (normalizar_codigo(codigo), _agora(), lixeira, itens, errados),
            )

    def contaminacao(self, codigo: str) -> dict:
        rows = self._conn.execute(
            "SELECT lixeira, COUNT(*), SUM(itens), SUM(errados) FROM grupo_auditorias WHERE grupo = ? GROUP BY lixeira",
            (normalizar_codigo(codigo),),
        ).fetchall()
        return {lx: {"lotes": n, "itens": i, "errados": e, "taxa": round(e / i, 4)} for lx, n, i, e in rows}

    # ---------------------------------------------------------------- meta coletiva (melhoria 7)
    def definir_meta(self, codigo: str, tipo: str, alvo: float, prazo: str | None = None,
                     descricao: str | None = None) -> dict:
        """Uma meta do grupo inteiro ("separar 500 itens até junho"). Substitui a anterior; o progresso conta a
        partir de agora. Não existe meta nem placar individual."""
        if tipo not in METAS:
            raise ValueError("Tipo de meta desconhecido")
        if not 0 < float(alvo) <= 1_000_000:
            raise ValueError("A meta precisa ser um número maior que zero")
        if prazo:
            try:
                datetime.strptime(prazo, "%Y-%m-%d")
            except ValueError as err:
                raise ValueError("Prazo no formato AAAA-MM-DD") from err
        codigo = normalizar_codigo(codigo)
        with self._lock, self._conn:
            desde = {t: self._conn.execute(f"SELECT COALESCE(MAX(id), 0) FROM {t}").fetchone()[0]
                     for t in self._tabelas_meta()}
            self._conn.execute(
                "INSERT OR REPLACE INTO grupo_metas (grupo, tipo, alvo, prazo, descricao, criada_em, desde)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (codigo, tipo, float(alvo), prazo or None, " ".join((descricao or "").split())[:120] or None, _agora(),
                 json.dumps(desde)))
        return self.meta(codigo)

    def _tabelas_meta(self) -> list[str]:
        """As tabelas que as metas contam (a de entregas só existe com src/entregas.py carregado)."""
        existentes = {r[0] for r in self._conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        return [t for t in ("detections", "grupo_atividades", "entregas") if t in existentes]

    def apagar_meta(self, codigo: str) -> None:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM grupo_metas WHERE grupo = ?", (normalizar_codigo(codigo),))

    def meta(self, codigo: str) -> dict | None:
        """A meta e quanto o grupo já fez desde que ela foi criada."""
        codigo = normalizar_codigo(codigo)
        row = self._conn.execute(
            "SELECT tipo, alvo, prazo, descricao, criada_em, desde FROM grupo_metas WHERE grupo = ?", (codigo,)
        ).fetchone()
        if not row:
            return None
        tipo, alvo, prazo, descricao, criada_em, desde = row
        desde = json.loads(desde)
        tabela, coluna = {"itens": ("detections", "COUNT(*)"), "atividades": ("grupo_atividades", "COUNT(*)"),
                          "entregas_kg": ("entregas", "COALESCE(SUM(peso_kg), 0)")}[tipo]
        feito = 0
        if tabela in self._tabelas_meta():
            (feito,) = self._conn.execute(f"SELECT {coluna} FROM {tabela} WHERE grupo = ? AND id > ?",
                                          (codigo, desde.get(tabela, 0))).fetchone()
        feito = round(float(feito), 2)
        return {"tipo": tipo, "nome": METAS[tipo], "alvo": alvo, "feito": feito, "prazo": prazo,
                "descricao": descricao, "criada_em": criada_em,
                "progresso": round(min(1.0, feito / alvo), 3), "cumprida": feito >= alvo}

    # ---------------------------------------------------------------- relatório (1 página)
    def relatorio(self, codigo: str) -> dict:
        from src.impact import compute_impact

        codigo = normalizar_codigo(codigo)
        grupo = self.achar(codigo)
        registros = self.db.records(grupo=codigo)
        por_mes: dict[str, Counter] = defaultdict(Counter)
        for r in registros:
            por_mes[r["ts"][:7]][r["category"]] += 1
        atividades = self._conn.execute(
            "SELECT tipo, acertos, total, erros, ts FROM grupo_atividades WHERE grupo = ? ORDER BY ts", (codigo,)
        ).fetchall()
        erros = Counter(e for *_, js, _ts in atividades for e in json.loads(js))
        por_tipo: dict[str, dict] = {}
        for tipo, acertos, total, _js, _ts in atividades:
            t = por_tipo.setdefault(tipo, {"vezes": 0, "acertos": 0, "total": 0})
            t["vezes"] += 1
            t["acertos"] += acertos
            t["total"] += total
        pre = [a for a in atividades if a[0] == "pre"]
        pos = [a for a in atividades if a[0] == "pos"]
        media = lambda xs: round(sum(a[1] for a in xs) / sum(a[2] for a in xs), 3) if xs and sum(a[2] for a in xs) else None
        (participantes,) = self._conn.execute(
            "SELECT COUNT(*) FROM grupo_participantes WHERE grupo = ?", (codigo,)
        ).fetchone()
        return {
            "grupo": grupo,
            "itens": len(registros),
            "por_categoria": dict(Counter(r["category"] for r in registros)),
            "por_mes": {mes: dict(c) for mes, c in sorted(por_mes.items())},
            "mais_confundidos": erros.most_common(5),
            "atividades": por_tipo,
            "pre_pos": {"pre": media(pre), "pos": media(pos)},
            "participantes": participantes,
            "contaminacao": self.contaminacao(codigo),
            "meta": self.meta(codigo),
            "impacto": compute_impact(self.db.totals_by_category(grupo=codigo)),
        }
