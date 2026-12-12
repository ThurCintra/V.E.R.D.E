"""Fichas sugeridas pelos visitantes para o catálogo "Onde jogar?" (melhoria 4: biblioteca colaborativa).

Quem não acha um item na busca pode sugerir a ficha: nome, lixeira, o que fazer antes de jogar e o porquê. A
sugestão fica **pendente** até alguém do projeto aprovar (no aplicativo local ou com a chave ``WASTE_ADMIN_KEY``).
As aprovadas aparecem na busca com o selo "sugerida pela comunidade". Nada de quem sugeriu é guardado.
"""

from __future__ import annotations

from datetime import datetime, timezone

from src.database import Database
from src.embalagens import LIXEIRAS

SCHEMA = """
CREATE TABLE IF NOT EXISTS sugestoes_fichas (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    nome    TEXT NOT NULL,
    outros  TEXT,              -- outros nomes, separados por vírgula
    lixeira TEXT NOT NULL,
    antes   TEXT,
    porque  TEXT,
    cidade  TEXT,              -- se a regra vale só numa cidade
    status  TEXT NOT NULL,     -- pendente | aprovada | recusada
    ts      TEXT NOT NULL
);
"""
MAX_PENDENTES = 500
CAMPOS = ("id", "nome", "outros", "lixeira", "antes", "porque", "cidade", "ts")


def _texto(valor, n: int) -> str | None:
    t = " ".join(str(valor or "").split())[:n]
    return t or None


class Sugestoes:
    def __init__(self, db: Database):
        self._conn, self._lock = db._conn, db._lock
        self._conn.executescript(SCHEMA)

    def sugerir(self, nome: str, lixeira: str, antes: str | None = None, porque: str | None = None,
                outros: str | None = None, cidade: str | None = None) -> int:
        nome_ = _texto(nome, 80)
        if not nome_ or len(nome_) < 2:
            raise ValueError("Diga o nome do item")
        if lixeira not in LIXEIRAS:
            raise ValueError("Escolha uma das lixeiras")
        with self._lock, self._conn:
            if self._conn.execute("SELECT COUNT(*) FROM sugestoes_fichas WHERE status = 'pendente'").fetchone()[0] \
                    >= MAX_PENDENTES:
                raise ValueError("A fila de revisão está cheia. Tente de novo em alguns dias.")
            cur = self._conn.execute(
                "INSERT INTO sugestoes_fichas (nome, outros, lixeira, antes, porque, cidade, status, ts)"
                " VALUES (?, ?, ?, ?, ?, ?, 'pendente', ?)",
                (nome_, _texto(outros, 160), lixeira, _texto(antes, 300), _texto(porque, 300), _texto(cidade, 60),
                 datetime.now(timezone.utc).isoformat(timespec="seconds")))
            return cur.lastrowid

    def _listar(self, status: str) -> list[dict]:
        rows = self._conn.execute(
            f"SELECT {', '.join(CAMPOS)} FROM sugestoes_fichas WHERE status = ? ORDER BY id", (status,))
        return [dict(zip(CAMPOS, r)) for r in rows]

    def pendentes(self) -> list[dict]:
        return self._listar("pendente")

    def aprovadas(self) -> list[dict]:
        return self._listar("aprovada")

    def decidir(self, id_: int, aprovar: bool) -> bool:
        with self._lock, self._conn:
            return self._conn.execute(
                "UPDATE sugestoes_fichas SET status = ? WHERE id = ? AND status = 'pendente'",
                ("aprovada" if aprovar else "recusada", id_)).rowcount == 1
