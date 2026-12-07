"""Painel público e dados abertos (itens 6.1 e 6.2 do plano).

Só números agregados por **bairro/região de uma lista fechada** (``paths.REGIOES_PATH``), nunca endereço. A região
vem do grupo (turma, andar, setor) que registrou; registro sem grupo entra como "não informada". Toda célula com
menos de ``minimo`` itens (``WASTE_MINIMO_CELULA``, padrão 10) some: não dá para saber o que uma casa ou uma pessoa
separou. Os números de impacto são estimativas, não medições.
"""

from __future__ import annotations

import csv
import io
import json
import os
from collections import Counter
from pathlib import Path

from src import paths
from src.database import Database

SEM_REGIAO = "não informada"

DICIONARIO = [  # (coluna, tipo, descrição): a mesma tabela de docs/DADOS-ABERTOS.md
    ("regiao", "texto", "Bairro/região da lista fechada do servidor; 'não informada' = registro sem grupo ou grupo sem região"),
    ("mes", "texto AAAA-MM", "Mês do registro (UTC)"),
    ("categoria", "texto", "Lixeira: Papel, Plástico, Vidro, Metal, Orgânico ou Descarte especial"),
    ("itens", "inteiro", "Itens registrados (confirmados pela pessoa) na célula; células abaixo do mínimo são omitidas"),
    ("peso_kg_estimado", "decimal", "Soma dos pesos médios por tipo de item: estimativa, não pesagem"),
]


def ler_regioes(path: Path | None = None) -> list[str]:
    path = path or paths.REGIOES_PATH
    if not path.is_file():
        return []
    linhas = (l.strip() for l in path.read_text(encoding="utf-8").splitlines())
    return list(dict.fromkeys(l for l in linhas if l and not l.startswith("#")))


class Painel:
    def __init__(self, db: Database, minimo: int | None = None):
        from src.grupos import Grupos

        Grupos(db)  # garante as tabelas dos grupos num banco novo
        self.db = db
        self.minimo = int(os.environ.get("WASTE_MINIMO_CELULA", 10)) if minimo is None else minimo

    def _celulas(self) -> list[tuple[str, str, str, int, float]]:
        """(região, mês, categoria, itens, kg) de todos os registros, antes de esconder as células pequenas."""
        rows = self.db._conn.execute(
            "SELECT COALESCE(g.regiao, ?), substr(d.ts, 1, 7), d.category, COUNT(*), SUM(d.weight_g) / 1000.0"
            " FROM detections d LEFT JOIN grupos g ON g.codigo = d.grupo"
            " GROUP BY 1, 2, 3 ORDER BY 1, 2, 3",
            (SEM_REGIAO,),
        ).fetchall()
        return [(r, m, c, n, kg or 0.0) for r, m, c, n, kg in rows]

    def resumo(self) -> dict:
        k = self.minimo
        celulas = self._celulas()
        por_regiao: dict[str, Counter] = {}
        por_mes: Counter = Counter()
        for regiao, mes, cat, n, _kg in celulas:
            por_regiao.setdefault(regiao, Counter())[cat] += n
            por_mes[mes] += n
        grupos = self.db._conn.execute(
            "SELECT COALESCE(regiao, ?), tipo, COUNT(*) FROM grupos GROUP BY 1, 2", (SEM_REGIAO,)
        ).fetchall()
        participantes: dict[str, dict[str, int]] = {}
        for regiao, tipo, n in grupos:
            participantes.setdefault(regiao, {})[tipo] = n
        erros: Counter = Counter()
        for (js,) in self.db._conn.execute("SELECT erros FROM grupo_atividades"):
            erros.update(json.loads(js))

        def mostra(n: int) -> int | None:  # None = "menos que o mínimo"
            return n if n >= k else None

        regioes = []
        for regiao in sorted(set(por_regiao) | set(participantes)):
            cats = por_regiao.get(regiao, Counter())
            regioes.append({
                "regiao": regiao,
                "itens": mostra(sum(cats.values())),
                "por_categoria": {c: n for c, n in cats.items() if n >= k},
                "grupos": participantes.get(regiao, {}),
            })
        return {
            "minimo": k,
            "regioes": regioes,
            "por_mes": {m: mostra(n) for m, n in sorted(por_mes.items())},
            "mais_erros": [(item, n) for item, n in erros.most_common(10) if n >= k],
            "total_itens": mostra(sum(por_mes.values())),
        }

    def csv_aberto(self) -> str:
        """Dados abertos (CC BY 4.0): uma linha por região × mês × categoria, sem as células pequenas."""
        out = io.StringIO()
        w = csv.writer(out, lineterminator="\n")
        w.writerow([c for c, *_ in DICIONARIO])
        for regiao, mes, cat, n, kg in self._celulas():
            if n >= self.minimo:
                w.writerow([regiao, mes, cat, n, f"{kg:.2f}"])
        return out.getvalue()

    @staticmethod
    def dicionario_csv() -> str:
        out = io.StringIO()
        w = csv.writer(out, lineterminator="\n")
        w.writerow(["coluna", "tipo", "descricao"])
        w.writerows(DICIONARIO)
        return out.getvalue()
