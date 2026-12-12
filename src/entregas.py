"""Entregas registradas: "levei 3 kg de papel à cooperativa X" (melhoria 5, inspirada no check-in do Cataki).

O V.E.R.D.E. conta o que foi **separado**; a entrega mostra o que de fato **chegou** a quem recicla. Só fica o tipo
de destino, o nome do lugar (opcional), a lixeira e o peso estimado; nada de quem entregou. Com o código de um
grupo, a entrega entra no relatório da turma, do andar ou do setor.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone

from src.database import Database
from src.embalagens import LIXEIRAS

DESTINOS = {
    "cooperativa": "Cooperativa",
    "catador": "Catador(a) autônomo(a)",
    "ecoponto": "Ecoponto ou PEV",
    "loja": "Loja ou farmácia (logística reversa)",
    "outro": "Outro",
}
MAX_KG = 200.0  # mais que isso numa entrega só é quase sempre erro de digitação

SCHEMA = """
CREATE TABLE IF NOT EXISTS entregas (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    ts       TEXT NOT NULL,
    destino  TEXT NOT NULL,     -- chave de DESTINOS
    lugar    TEXT,              -- nome da cooperativa ou do ponto (opcional)
    lixeira  TEXT NOT NULL,
    peso_kg  REAL NOT NULL,
    grupo    TEXT
);
CREATE INDEX IF NOT EXISTS idx_entregas_ts ON entregas (ts);
"""


class Entregas:
    def __init__(self, db: Database):
        self._conn, self._lock = db._conn, db._lock
        self._conn.executescript(SCHEMA)

    def registrar(self, destino: str, lixeira: str, peso_kg: float, lugar: str | None = None,
                  grupo: str | None = None, ts: str | None = None) -> int:
        if destino not in DESTINOS:
            raise ValueError("Escolha para onde levou")
        if lixeira not in LIXEIRAS:
            raise ValueError("Escolha o material")
        if not 0 < float(peso_kg) <= MAX_KG:
            raise ValueError(f"O peso precisa ser maior que zero e até {MAX_KG:g} kg")
        lugar = " ".join(str(lugar or "").split())[:80] or None
        with self._lock, self._conn:
            cur = self._conn.execute(
                "INSERT INTO entregas (ts, destino, lugar, lixeira, peso_kg, grupo) VALUES (?, ?, ?, ?, ?, ?)",
                (ts or datetime.now(timezone.utc).isoformat(timespec="seconds"), destino, lugar, lixeira,
                 round(float(peso_kg), 2), grupo))
            return cur.lastrowid

    def resumo(self, desde: datetime | None = None, grupo: str | None = None) -> dict:
        sql, args = "SELECT ts, destino, lugar, lixeira, peso_kg FROM entregas WHERE 1 = 1", []
        if desde is not None:
            sql += " AND ts >= ?"
            args.append(desde.astimezone(timezone.utc).isoformat(timespec="seconds"))
        if grupo is not None:
            sql += " AND grupo = ?"
            args.append(grupo)
        rows = self._conn.execute(sql + " ORDER BY ts DESC", args).fetchall()
        por_lixeira: dict[str, float] = defaultdict(float)
        por_destino: dict[str, float] = defaultdict(float)
        for _ts, destino, _lugar, lixeira, peso in rows:
            por_lixeira[lixeira] += peso
            por_destino[destino] += peso
        return {
            "entregas": len(rows),
            "peso_kg": round(sum(r[4] for r in rows), 2),
            "por_lixeira": {k: round(v, 2) for k, v in por_lixeira.items()},
            "por_destino": {k: round(v, 2) for k, v in por_destino.items()},
            "para_cooperativas_kg": round(por_destino.get("cooperativa", 0) + por_destino.get("catador", 0), 2),
            "ultimas": [{"ts": r[0], "destino": r[1], "lugar": r[2], "lixeira": r[3], "peso_kg": r[4]}
                        for r in rows[:10]],
        }
