"""Gabarito aberto (item 7.1 do plano): fotos reais, separadas por quem faz a triagem, para medir o acerto do sistema
por lixeira e por região. As fotos vêm **das cooperativas**, com consentimento; este módulo só confere e mede.

Formato (uma pasta por região, uma subpasta por lixeira):

    gabarito/
      LICENCA.txt                  # licença das fotos (ex.: CC BY 4.0) e quem cedeu
      sao-paulo-zona-leste/
        fontes.csv                 # foto,cooperativa,data,observacao
        papel/  plastico/  vidro/  metal/  organico/  especial/

Uso:

    python -m src.gabarito conferir --pasta gabarito   # estrutura, contagem por lixeira, fontes e licença
    python -m src.gabarito medir --pasta gabarito      # acerto por lixeira e por região (reports/gabarito.*)
    python -m src.gabarito controle --pasta gabarito   # amostra para o grupo de controle humano (7.3)

O relatório separa **erro crítico** (orgânico/rejeito ou descarte especial numa lixeira de reciclável: contamina o
lote) de **erro inofensivo** (reciclável na lixeira de outro reciclável: a triagem corrige).
"""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

from src.evaluate import IMAGE_SUFFIXES, NONE, REPORTS_DIR, metrics
from src.recycling import ESPECIAL, METAL, ORGANICO, PAPEL, PLASTICO, VIDRO

PASTAS = {"papel": PAPEL.name, "plastico": PLASTICO.name, "vidro": VIDRO.name, "metal": METAL.name,
          "organico": ORGANICO.name, "especial": ESPECIAL.name}
RECICLAVEIS = {PAPEL.name, PLASTICO.name, VIDRO.name, METAL.name}
MINIMO, MAXIMO = 100, 300  # fotos por lixeira e região, como pede o plano


def fotos(pasta: Path) -> list[tuple[str, Path, str]]:
    """(região, foto, lixeira) de todo o gabarito."""
    out = []
    for regiao in sorted(p for p in Path(pasta).iterdir() if p.is_dir()):
        for nome, categoria in PASTAS.items():
            sub = regiao / nome
            if sub.is_dir():
                out += [(regiao.name, f, categoria) for f in sorted(sub.iterdir()) if f.suffix.lower() in IMAGE_SUFFIXES]
    return out


def conferir(pasta: str | Path) -> dict:
    """Problemas de estrutura (pastas desconhecidas, poucas fotos, foto sem fonte, sem licença) e as contagens."""
    pasta = Path(pasta)
    if not pasta.is_dir():
        raise FileNotFoundError(f"{pasta} não existe")
    problemas: list[str] = []
    if not (pasta / "LICENCA.txt").is_file():
        problemas.append("Falta LICENCA.txt (licença das fotos e quem cedeu)")
    contagem: dict[str, dict[str, int]] = {}
    for regiao in sorted(p for p in pasta.iterdir() if p.is_dir()):
        extras = sorted(p.name for p in regiao.iterdir() if p.is_dir() and p.name not in PASTAS)
        if extras:
            problemas.append(f"{regiao.name}: pastas desconhecidas {extras} (use {sorted(PASTAS)})")
        fontes = set()
        if (regiao / "fontes.csv").is_file():
            with (regiao / "fontes.csv").open(encoding="utf-8-sig", newline="") as f:
                fontes = {row["foto"] for row in csv.DictReader(f) if row.get("foto")}
        else:
            problemas.append(f"{regiao.name}: falta fontes.csv (foto,cooperativa,data,observacao)")
        contagem[regiao.name] = {}
        for nome in PASTAS:
            n = [f for f in (regiao / nome).glob("*") if f.suffix.lower() in IMAGE_SUFFIXES] if (regiao / nome).is_dir() else []
            contagem[regiao.name][nome] = len(n)
            if n and len(n) < MINIMO:
                problemas.append(f"{regiao.name}/{nome}: {len(n)} fotos (mínimo {MINIMO})")
            if len(n) > MAXIMO:
                problemas.append(f"{regiao.name}/{nome}: {len(n)} fotos (o plano sugere até {MAXIMO})")
            if fontes:
                sem = [f.name for f in n if f"{nome}/{f.name}" not in fontes and f.name not in fontes]
                if sem:
                    problemas.append(f"{regiao.name}/{nome}: {len(sem)} foto(s) sem linha no fontes.csv")
    return {"problemas": problemas, "contagem": contagem}


def tipos_de_erro(verdade: list[str], previsto: list[str]) -> dict:
    critico = sum(v not in RECICLAVEIS and p in RECICLAVEIS for v, p in zip(verdade, previsto))
    inofensivo = sum(v in RECICLAVEIS and p in RECICLAVEIS and v != p for v, p in zip(verdade, previsto))
    return {"critico": critico, "inofensivo": inofensivo, "nao_reconhecido": previsto.count(NONE), "total": len(verdade)}


def medir(detector, pasta: str | Path) -> dict:
    """Passa cada foto pelo sistema (como a API decide) e mede por região e no total."""
    from src.detector import best_waste

    por_regiao: dict[str, tuple[list[str], list[str]]] = {}
    for regiao, foto, categoria in fotos(Path(pasta)):
        best = best_waste(detector.detect(foto, waste_only=True, single_item=True))
        v, p = por_regiao.setdefault(regiao, ([], []))
        v.append(categoria)
        p.append(best.category if best else NONE)

    def resumo(v: list[str], p: list[str]) -> dict:
        labels = [c for c in PASTAS.values() if c in set(v)]
        return {**metrics(v, p, labels), "erros": tipos_de_erro(v, p)}

    todas_v = [x for v, _ in por_regiao.values() for x in v]
    todas_p = [x for _, p in por_regiao.values() for x in p]
    return {
        "modo": getattr(detector, "description", type(detector).__name__),
        "total": resumo(todas_v, todas_p) if todas_v else None,
        "regioes": {r: resumo(v, p) for r, (v, p) in por_regiao.items()},
        "contagem": {r: dict(Counter(v)) for r, (v, _) in por_regiao.items()},
    }


def exportar_controle(pasta: str | Path, saida: str | Path, por_lixeira: int = 4, semente: int = 7) -> list[dict]:
    """Sorteia ``por_lixeira`` fotos de cada lixeira (todas as regiões) para a atividade /atividades/controle: as
    mesmas fotos em que o sistema é medido, para comparar pessoas sem ajuda e o sistema (7.3)."""
    import random
    import shutil

    saida = Path(saida)
    shutil.rmtree(saida, ignore_errors=True)
    saida.mkdir(parents=True)
    sorteio = random.Random(semente)
    por_categoria: dict[str, list[tuple[str, Path]]] = {}
    for regiao, foto, categoria in fotos(Path(pasta)):
        por_categoria.setdefault(categoria, []).append((regiao, foto))
    escolhidas = []
    for categoria, lista in por_categoria.items():
        for regiao, foto in sorteio.sample(lista, min(por_lixeira, len(lista))):
            nome = f"{len(escolhidas) + 1:03d}{foto.suffix.lower()}"  # sem o nome da pasta: não entrega a resposta
            shutil.copyfile(foto, saida / nome)
            escolhidas.append({"arquivo": nome, "lixeira": categoria, "regiao": regiao})
    sorteio.shuffle(escolhidas)
    (saida / "fotos.json").write_text(json.dumps(escolhidas, ensure_ascii=False, indent=1), encoding="utf-8")
    return escolhidas


def markdown(res: dict) -> str:
    linhas = [f"# Gabarito aberto: {res['modo']}", ""]
    for nome, r in [("Total", res["total"])] + sorted(res["regioes"].items()):
        if not r:
            continue
        e = r["erros"]
        linhas += [f"## {nome}", "", f"- Acerto: **{r['accuracy']:.1%}** em {r['n']} fotos",
                   f"- Erros críticos (contaminam o lote): **{e['critico']}**; inofensivos: {e['inofensivo']};"
                   f" não reconhecidos: {e['nao_reconhecido']}", "",
                   "| Lixeira | Revocação | Precisão | Fotos |", "| --- | --- | --- | --- |"]
        linhas += [f"| {c} | {m['recall']:.1%} | {m['precision']:.1%} | {m['support']} |" for c, m in r["per_class"].items()]
        linhas.append("")
    return "\n".join(linhas)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="o_que", required=True)
    for nome in ("conferir", "medir", "controle"):
        sub.add_parser(nome).add_argument("--pasta", default="gabarito")
    sub.choices["controle"].add_argument("--saida", default="web/public/controle")
    sub.choices["controle"].add_argument("--por-lixeira", type=int, default=4)
    args = parser.parse_args(argv)
    if args.o_que == "controle":
        n = len(exportar_controle(args.pasta, args.saida, args.por_lixeira))
        print(f"{n} fotos em {args.saida} (faça commit para o site publicar)")
        return
    if args.o_que == "conferir":
        res = conferir(args.pasta)
        for regiao, c in res["contagem"].items():
            print(f"{regiao}: " + ", ".join(f"{k} {v}" for k, v in c.items()))
        print("\n".join(["", "Problemas:"] + [f"- {p}" for p in res["problemas"]]) if res["problemas"] else "\nTudo certo.")
        return
    from src.detector import Detector

    res = medir(Detector.from_env(), args.pasta)
    REPORTS_DIR.mkdir(exist_ok=True)
    (REPORTS_DIR / "gabarito.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    (REPORTS_DIR / "gabarito.md").write_text(markdown(res), encoding="utf-8")
    print(markdown(res))


if __name__ == "__main__":
    main()
