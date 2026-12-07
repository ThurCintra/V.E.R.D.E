"""Pesquisa com quem vai usar, versão 2 (fase 8 do plano; perguntas em docs/pesquisa/questionario-v2.md).

As respostas ficam só no SQLite da API. Regras, decididas por quem mantém o projeto em 7/12/2026:

- quem escolhe "não usar" não tem nada gravado; menores de 12 não respondem;
- de 12 a 17 anos, nada de texto livre nem município (o servidor descarta, mesmo que chegue);
- cada envio gera um **código de 6 letras** (guardado só como hash) com que a própria pessoa apaga as respostas;
- o servidor apaga sozinho: 12 meses depois do envio, ou 90 dias para quem escolheu "só nesta análise";
- o resultado público só mostra um bloco com **20 respostas ou mais** (``MINIMO``), e nunca o texto livre.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
from collections import Counter
from datetime import datetime, timedelta, timezone

from src.database import Database

USOS = ("melhorar", "so_analise")  # "não usar" não chega a ser gravado
IDADES = ("12-17", "18+")
BLOCOS = ("A", "B", "C", "D", "E")  # quem é você, o app na prática, escola, cooperativas, prefeituras/empresas
MINIMO = 20
GUARDA_DIAS = {"melhorar": 365, "so_analise": 90}
ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ"

SCHEMA = """
CREATE TABLE IF NOT EXISTS pesquisa_respostas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ts          TEXT NOT NULL,
    uso         TEXT NOT NULL,
    idade       TEXT NOT NULL,
    respostas   TEXT NOT NULL,  -- JSON: {bloco: {pergunta: opção ou [opções]}}
    textos      TEXT NOT NULL,  -- JSON: {pergunta: texto livre}; vazio para 12–17
    codigo_hash TEXT NOT NULL
);
"""


def _hash(codigo: str) -> str:
    return hashlib.sha256(codigo.strip().upper().encode()).hexdigest()


def _curto(valor, n: int = 80) -> str:
    return str(valor)[:n]


class Pesquisa:
    def __init__(self, db: Database, minimo: int = MINIMO):
        self._conn, self._lock = db._conn, db._lock
        self.minimo = minimo
        self._conn.executescript(SCHEMA)

    def limpar(self, agora: datetime | None = None) -> int:
        agora = agora or datetime.now(timezone.utc)
        apagadas = 0
        with self._lock, self._conn:
            for uso, dias in GUARDA_DIAS.items():
                limite = (agora - timedelta(days=dias)).isoformat(timespec="seconds")
                apagadas += self._conn.execute(
                    "DELETE FROM pesquisa_respostas WHERE uso = ? AND ts < ?", (uso, limite)).rowcount
        return apagadas

    def enviar(self, uso: str, idade: str, respostas: dict, textos: dict | None = None) -> str:
        """Grava e devolve o código para apagar. ValueError se algo não vale."""
        if uso not in USOS:
            raise ValueError("Escolha o que podemos fazer com as respostas")
        if idade not in IDADES:
            raise ValueError("Esta pesquisa é para quem tem 12 anos ou mais")
        limpas: dict[str, dict] = {}
        for bloco, perguntas in (respostas or {}).items():
            if bloco not in BLOCOS or not isinstance(perguntas, dict):
                raise ValueError(f"Bloco desconhecido: {bloco}")
            limpas[bloco] = {}
            for pid, valor in list(perguntas.items())[:30]:
                if idade == "12-17" and pid == "municipio":
                    continue
                if isinstance(valor, list):
                    limpas[bloco][_curto(pid, 20)] = [_curto(v) for v in valor[:15]]
                elif isinstance(valor, str):
                    limpas[bloco][_curto(pid, 20)] = _curto(valor)
        if not limpas:
            raise ValueError("Nenhuma resposta")
        textos_ok = {} if idade == "12-17" else {
            _curto(k, 20): _curto(v, 1000) for k, v in list((textos or {}).items())[:10] if isinstance(v, str) and v.strip()}
        codigo = "".join(secrets.choice(ALFABETO) for _ in range(6))
        self.limpar()
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO pesquisa_respostas (ts, uso, idade, respostas, textos, codigo_hash) VALUES (?, ?, ?, ?, ?, ?)",
                (datetime.now(timezone.utc).isoformat(timespec="seconds"), uso, idade,
                 json.dumps(limpas, ensure_ascii=False), json.dumps(textos_ok, ensure_ascii=False), _hash(codigo)),
            )
        return codigo

    def apagar(self, codigo: str) -> bool:
        with self._lock, self._conn:
            return self._conn.execute(
                "DELETE FROM pesquisa_respostas WHERE codigo_hash = ?", (_hash(codigo or ""),)).rowcount > 0

    def resultado(self) -> dict:
        """Contagem de cada opção por bloco; blocos com menos de ``minimo`` respostas saem sem números."""
        self.limpar()
        linhas = [json.loads(r) for (r,) in self._conn.execute("SELECT respostas FROM pesquisa_respostas")]
        blocos = {}
        for bloco in BLOCOS:
            daqui = [r[bloco] for r in linhas if bloco in r]
            item = {"respostas": len(daqui), "suficiente": len(daqui) >= self.minimo}
            if item["suficiente"]:
                contagem: dict[str, Counter] = {}
                for r in daqui:
                    for pid, valor in r.items():
                        if pid == "municipio":
                            continue
                        contagem.setdefault(pid, Counter()).update(valor if isinstance(valor, list) else [valor])
                item["perguntas"] = {pid: dict(c.most_common()) for pid, c in sorted(contagem.items())}
            blocos[bloco] = item
        return {"total": len(linhas), "minimo": self.minimo, "blocos": blocos}

    def exportar(self) -> list[dict]:
        """Tudo, para quem mantém o projeto analisar (inclui o texto livre). Só com a chave da pesquisa."""
        self.limpar()
        cols = ("ts", "uso", "idade", "respostas", "textos")
        rows = self._conn.execute(f"SELECT {', '.join(cols)} FROM pesquisa_respostas ORDER BY ts").fetchall()
        return [{**dict(zip(cols, r)), "respostas": json.loads(r[3]), "textos": json.loads(r[4])} for r in rows]


def chave_ok(chave: str | None) -> bool:
    certa = os.environ.get("WASTE_PESQUISA_CHAVE", "")
    return bool(certa and chave and secrets.compare_digest(certa, chave))
