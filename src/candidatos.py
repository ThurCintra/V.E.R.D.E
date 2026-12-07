"""Histórico dos candidatos a modelo: o antes e o depois de cada treino, aprovado ou não (item 7.7 do plano).

Cada entrada tem o mesmo formato, venha do re-treino do aplicativo ou do treino semanal do site:

    {"ts", "origem": "aplicativo" | "site", "teste": {"atual", "novo"},
     "correcoes": {"atual", "novo", "separadas"}, "recomendado", "decisao": "aprovado" | "recusado" | "pendente"}

No aplicativo fica em ``storage/candidatos.jsonl``; no site, em ``historico/`` no repositório de modelo do Hugging
Face (``src.community``). A página "Sobre o modelo" mostra as últimas entradas: inclusive as que **não** entraram.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from src import paths

MAX = 30


def _arquivo() -> Path:
    return paths.STORAGE_DIR / "candidatos.jsonl"


def do_retreino(result) -> dict:
    """Uma entrada a partir do ``RetrainResult`` do re-treino local (decisão automática: só entra se não piorar)."""
    return {
        "ts": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "origem": "aplicativo",
        "teste": {"atual": result.old_test_accuracy, "novo": result.new_test_accuracy},
        "correcoes": {"atual": result.old_corrections_accuracy, "novo": result.new_corrections_accuracy,
                      "separadas": result.corrections_holdout},
        "recomendado": result.accepted,
        "decisao": "aprovado" if result.accepted else "recusado",
    }


def do_relatorio_site(report: dict, decisao: str = "pendente") -> dict:
    """Uma entrada a partir do relatório do treino semanal (``src.community.train``)."""
    return {
        "ts": report["ts"],
        "origem": "site",
        "teste": report.get("trashnet"),
        "correcoes": report.get("correcoes"),
        "recomendado": report.get("recomendado"),
        "decisao": decisao,
    }


def registrar(entrada: dict, arquivo: Path | None = None) -> None:
    arquivo = arquivo or _arquivo()
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    with arquivo.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entrada, ensure_ascii=False) + "\n")


def listar(arquivo: Path | None = None) -> list[dict]:
    """As últimas entradas, da mais nova para a mais antiga."""
    arquivo = arquivo or _arquivo()
    if not arquivo.is_file():
        return []
    linhas = [l for l in arquivo.read_text(encoding="utf-8").splitlines() if l.strip()]
    return [json.loads(l) for l in reversed(linhas[-MAX:])]
