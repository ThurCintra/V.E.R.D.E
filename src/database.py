"""Histórico das detecções em SQLite."""

from __future__ import annotations

import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from src.paths import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS detections (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ts          TEXT    NOT NULL,  -- ISO 8601 em UTC
    source      TEXT    NOT NULL,  -- api, imagem, video, ao-vivo
    label       TEXT    NOT NULL,  -- classe do modelo (bottle, banana…)
    category    TEXT    NOT NULL,  -- categoria da coleta seletiva
    confidence  REAL    NOT NULL,
    weight_g    REAL    NOT NULL,  -- peso médio estimado do item
    track_id    INTEGER,           -- id da trilha no vídeo (NULL em imagens)
    grupo       TEXT               -- código da turma/andar/setor (src/grupos.py); NULL = uso individual
);
CREATE INDEX IF NOT EXISTS idx_detections_ts ON detections (ts);
-- Só contagens das correções (sem foto, sem quem corrigiu): quantas vezes o sistema disse X e a pessoa disse Y
CREATE TABLE IF NOT EXISTS correction_counts (
    predicted TEXT NOT NULL,
    correct   TEXT NOT NULL,
    n         INTEGER NOT NULL,
    PRIMARY KEY (predicted, correct)
);
"""

COLUMNS = ("id", "ts", "source", "label", "category", "confidence", "weight_g", "track_id", "grupo")


def _iso(value: datetime | str | None) -> str | None:
    if value is None or isinstance(value, str):
        return value
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat(timespec="seconds")


class Database:
    def __init__(self, path: str | Path = DB_PATH):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # A API e o dashboard usam o banco de várias threads; o lock serializa as escritas
        self._conn = sqlite3.connect(self.path, check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.executescript(SCHEMA)
        # Bancos antigos (antes dos grupos) ganham a coluna
        if "grupo" not in {row[1] for row in self._conn.execute("PRAGMA table_info(detections)")}:
            self._conn.execute("ALTER TABLE detections ADD COLUMN grupo TEXT")
        self._conn.execute("CREATE INDEX IF NOT EXISTS idx_detections_grupo ON detections (grupo)")
        self._lock = threading.Lock()

    def close(self) -> None:
        self._conn.close()

    def add(
        self,
        label: str,
        category: str,
        confidence: float,
        weight_g: float,
        source: str = "api",
        track_id: int | None = None,
        ts: datetime | str | None = None,
        grupo: str | None = None,
    ) -> int:
        with self._lock, self._conn:
            cur = self._conn.execute(
                "INSERT INTO detections (ts, source, label, category, confidence, weight_g, track_id, grupo)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (_iso(ts or datetime.now(timezone.utc)), source, label, category, confidence, weight_g, track_id,
                 grupo),
            )
            return cur.lastrowid

    def add_detections(self, detections, source: str = "api") -> int:
        """Grava as detecções que são resíduo (com categoria). Devolve quantas gravou."""
        rows = [d for d in detections if d.category]
        for d in rows:
            self.add(d.label, d.category, d.confidence, d.weight_g, source)
        return len(rows)

    def records(self, start: datetime | str | None = None, end: datetime | str | None = None,
                grupo: str | None = None) -> list[dict]:
        where, params = self._period(start, end, grupo)
        cur = self._conn.execute(f"SELECT {', '.join(COLUMNS)} FROM detections{where} ORDER BY ts, id", params)
        return [dict(zip(COLUMNS, row)) for row in cur.fetchall()]

    def totals_by_category(self, start=None, end=None, grupo: str | None = None) -> dict[str, dict]:
        where, params = self._period(start, end, grupo)
        cur = self._conn.execute(
            f"SELECT category, COUNT(*), SUM(weight_g) FROM detections{where} GROUP BY category", params
        )
        return {cat: {"items": n, "weight_kg": (w or 0) / 1000} for cat, n, w in cur.fetchall()}

    def count_correction(self, predicted: str | None, correct: str) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO correction_counts (predicted, correct, n) VALUES (?, ?, 1)"
                " ON CONFLICT (predicted, correct) DO UPDATE SET n = n + 1",
                (predicted or "", correct),
            )

    def correction_rates(self) -> dict[str, dict]:
        """Por categoria que o sistema deu: quantos itens foram registrados, quantos a pessoa confirmou e quantos
        corrigiu (e para onde). A taxa é corrigidos / registrados: um sinal, não uma medição de acerto."""
        registered = {cat: n for cat, n in self._conn.execute("SELECT category, COUNT(*) FROM detections GROUP BY category")}
        out: dict[str, dict] = {}
        for predicted, correct, n in self._conn.execute("SELECT predicted, correct, n FROM correction_counts"):
            if not predicted:
                continue
            row = out.setdefault(predicted, {"registrados": registered.get(predicted, 0), "confirmados": 0,
                                             "corrigidos": 0, "para": {}})
            if predicted == correct:
                row["confirmados"] += n
            else:
                row["corrigidos"] += n
                row["para"][correct] = row["para"].get(correct, 0) + n
        for row in out.values():
            row["taxa"] = round(row["corrigidos"] / row["registrados"], 4) if row["registrados"] else None
        return out

    def clear(self) -> None:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM detections")

    @staticmethod
    def _period(start, end, grupo: str | None = None) -> tuple[str, list]:
        clauses, params = [], []
        if grupo is not None:
            clauses.append("grupo = ?")
            params.append(grupo)
        if start is not None:
            clauses.append("ts >= ?")
            params.append(_iso(start))
        if end is not None:
            clauses.append("ts < ?")
            params.append(_iso(end))
        return (" WHERE " + " AND ".join(clauses) if clauses else ""), params
