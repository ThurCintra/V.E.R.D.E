"""Gera ``web/public/modelo.json``: o resumo do modelo que a página *Sobre o modelo* do site mostra.

Sai dos relatórios medidos em ``reports/`` (nada é inventado aqui) e do histórico do git dos pesos do classificador.
Rode de novo sempre que um modelo novo for aprovado ou os relatórios forem refeitos::

    python -m scripts.exportar_modelo_web
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPORTS = ROOT / "reports"
OUT = ROOT / "web" / "public" / "modelo.json"

# O sistema de hoje no relatório de modos (COCO + detector do TACO, caixas com 55% ou mais, classificador atual)
SISTEMA_ATUAL = "taco|coco+taco@0.55"
CONJUNTOS = {
    "test_trashnet": "TrashNet: um objeto sobre fundo branco, de perto",
    "test_trashbox": "TrashBox: fotos variadas da internet (fundo, luz e ângulo diferentes)",
}
MODOS = {"lixeira": "um objeto por foto", "normal": "vários objetos (modo normal)"}


def _load(name: str) -> dict:
    return json.loads((REPORTS / name).read_text(encoding="utf-8"))


def _historico(path: str = "models/material_cls.pt", n: int = 10) -> list[dict]:
    """Cada commit que trocou os pesos do classificador: data e descrição (o changelog do modelo)."""
    try:
        out = subprocess.run(
            ["git", "log", f"-{n}", "--format=%ad%x09%s", "--date=short", "--", path],
            cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError):
        return []
    return [{"data": d, "mudanca": s} for d, s in (line.split("\t", 1) for line in out.splitlines() if "\t" in line)]


def _medicao(conjunto: str, modo: str, r: dict) -> dict:
    """Uma medição no formato da página, a partir de ``src.evaluate.metrics``."""
    return {"conjunto": conjunto, "modo": modo, "fotos": r["n"], "acerto": r["accuracy"],
            "por_lixeira": {c: v["recall"] for c, v in r["per_class"].items()}, "labels": r["labels"],
            "previstos": r["predicted_labels"], "confusao": r["confusion_matrix"]}


def resumo_top() -> dict:
    """O mesmo resumo para o classificador top. A página mostra este quando o servidor está usando ele. Os números são
    de ``reports/material_top.json``; o TrashBox não foi medido com ele neste projeto (fica ``None``)."""
    t = _load("material_top.json")
    cenas = t["cenas"]
    return {
        "classificador": "material_top",
        "medicoes": [_medicao(CONJUNTOS["test_trashnet"], nome, t["sistema"][modo]) for modo, nome in MODOS.items()],
        "recortes": {"TrashNet": t["recortes"]["TrashNet"]["accuracy"], "TrashBox": None,
                     "TACO": t["recortes"]["TACO"]["accuracy"]},
        "cenas_taco": {"fotos": cenas["images"], "objetos": cenas["objects"], "achados": cenas["found"],
                       "acerto_dos_achados": cenas["category_accuracy"]},
        "como_separado": "Fotos de teste separadas antes do treino e nunca usadas nele: 379 do TrashNet e 300 cenas do "
                         "TACO (640 objetos).",
    }


def resumo() -> dict:
    modos = _load("sistema_modos.json")
    sistema = []
    for conjunto, descricao in CONJUNTOS.items():
        for modo, nome_modo in MODOS.items():
            r = modos.get(f"{SISTEMA_ATUAL}|{conjunto}|{modo}")
            if not r:
                continue
            sistema.append({
                "conjunto": descricao, "modo": nome_modo, "fotos": r["n"], "acerto": r["accuracy"],
                "por_lixeira": r["recall"], "labels": r["labels"], "previstos": r["predicted_labels"],
                "confusao": r["confusion"],
            })

    taco = _load("material_taco.json")["atual"]
    cenas = taco["cenas_teste"][0] if taco.get("cenas_teste") else None
    return {
        "classificador": _load("material.json")["model"],
        "sistema": "detector COCO + detector do TACO (onde o COCO não achou nada) + classificador de material",
        "medicoes": sistema,
        "recortes": {"TrashNet": taco["trashnet_teste"], "TrashBox": taco["trashbox_teste"], "TACO": taco["taco_teste"]},
        "cenas_taco": (
            {"fotos": cenas["images"], "objetos": cenas["objects"], "achados": cenas["found"],
             "acerto_dos_achados": cenas["category_accuracy"]} if cenas else None
        ),
        "como_separado": (
            "Fotos de teste separadas antes do treino e nunca usadas nele: 379 do TrashNet, 1.793 do TrashBox e "
            "300 cenas do TACO (640 objetos)."
        ),
        "historico": _historico(),
        "top": resumo_top(),
    }


def main() -> None:
    OUT.write_text(json.dumps(resumo(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Gravado {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
