"""Gera ``web/public/pontos-curados.json`` (a camada curada do mapa, itens 3.2 e 3.3) a partir de planilhas CSV:
a da prefeitura (ecopontos, PEVs) e a das cooperativas e catadores que **aceitaram aparecer**.

    python scripts/importar_pontos.py prefeitura.csv cooperativas.csv

Colunas (cabeçalho na 1ª linha, UTF-8, vírgula ou ponto e vírgula):

    tipo, nome, lat, lon, endereco, horario, telefone, aceita, tipos, ultima_verificacao, fonte, consentimento

- ``tipo``: cooperativa, catador, ecoponto, pev ou outro;
- ``aceita``: o que recebe, separado por ``|`` (ex.: ``papel|papelão|latas``);
- ``tipos``: para quais filtros do mapa ele aparece, separado por ``|``: reciclaveis, pilhas, eletronicos,
  lampadas, oleo;
- ``ultima_verificacao``: AAAA-MM-DD. Mais de 6 meses sem verificar, o mapa mostra "não confirmado";
- ``consentimento``: ``sim`` para entrar. Qualquer outra coisa ("prefiro não aparecer", vazio) fica de fora, e o
  script diz quantas ficaram. Para ponto público da prefeitura, use ``sim``.

As linhas com erro são listadas e não entram; o arquivo só é gravado se pelo menos uma linha for válida (ou com
``--vazio`` para zerar a camada).
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAIDA = ROOT / "web" / "public" / "pontos-curados.json"
TIPOS_PONTO = {"cooperativa", "catador", "ecoponto", "pev", "outro"}
TIPOS_MAPA = {"reciclaveis", "pilhas", "eletronicos", "lampadas", "oleo"}
BRASIL = (-34.0, 5.5, -74.5, -28.5)  # lat mín, lat máx, lon mín, lon máx


def _lista(texto: str) -> list[str]:
    return [x.strip() for x in (texto or "").split("|") if x.strip()]


def ler(caminho: Path) -> list[dict]:
    texto = caminho.read_text(encoding="utf-8-sig")
    dialeto = csv.Sniffer().sniff(texto.splitlines()[0], delimiters=",;")
    return [{(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
            for row in csv.DictReader(texto.splitlines(), dialect=dialeto)]


def validar(row: dict) -> dict:
    """A linha no formato do mapa; ValueError com o motivo se algo estiver errado."""
    tipo = row.get("tipo", "").lower()
    if tipo not in TIPOS_PONTO:
        raise ValueError(f"tipo '{tipo}' (use {', '.join(sorted(TIPOS_PONTO))})")
    if not row.get("nome"):
        raise ValueError("sem nome")
    try:
        lat, lon = float(row["lat"].replace(",", ".")), float(row["lon"].replace(",", "."))
    except (KeyError, ValueError):
        raise ValueError("lat/lon inválidos") from None
    if not (BRASIL[0] <= lat <= BRASIL[1] and BRASIL[2] <= lon <= BRASIL[3]):
        raise ValueError("lat/lon fora do Brasil (trocou lat por lon?)")
    tipos = [t.lower() for t in _lista(row.get("tipos", ""))]
    if not tipos or set(tipos) - TIPOS_MAPA:
        raise ValueError(f"tipos '{row.get('tipos', '')}' (use {', '.join(sorted(TIPOS_MAPA))}, separados por |)")
    try:
        verificado = date.fromisoformat(row.get("ultima_verificacao", ""))
    except ValueError:
        raise ValueError("ultima_verificacao precisa ser AAAA-MM-DD") from None
    if verificado > date.today():
        raise ValueError("ultima_verificacao no futuro")
    ponto = {
        "id": hashlib.sha1(f"{row['nome']}|{lat:.5f}|{lon:.5f}".encode()).hexdigest()[:12],
        "tipo": tipo, "nome": row["nome"][:120], "lat": round(lat, 6), "lon": round(lon, 6),
        "aceita": _lista(row.get("aceita", "")), "tipos": tipos,
        "ultima_verificacao": verificado.isoformat(), "fonte": row.get("fonte") or "não informada",
    }
    for campo in ("endereco", "horario", "telefone"):
        if row.get(campo):
            ponto[campo] = row[campo][:200]
    return ponto


def importar(arquivos: list[Path]) -> tuple[list[dict], list[str], int]:
    """(pontos válidos, erros, quantos ficaram de fora por não terem consentimento)."""
    pontos, erros, sem_consentimento = {}, [], 0
    for arq in arquivos:
        for i, row in enumerate(ler(arq), start=2):
            if row.get("consentimento", "").lower() != "sim":
                sem_consentimento += 1
                continue
            try:
                p = validar(row)
                pontos[p["id"]] = p
            except ValueError as err:
                erros.append(f"{arq.name}, linha {i}: {err}")
    return sorted(pontos.values(), key=lambda p: p["nome"]), erros, sem_consentimento


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("csv", nargs="*", type=Path)
    parser.add_argument("--saida", type=Path, default=SAIDA)
    parser.add_argument("--vazio", action="store_true", help="zera a camada curada")
    args = parser.parse_args(argv)
    if args.vazio:
        args.saida.write_text("[]\n", encoding="utf-8")
        print("Camada curada zerada.")
        return 0
    pontos, erros, fora = importar(args.csv)
    for e in erros:
        print(f"ERRO {e}")
    print(f"{len(pontos)} ponto(s) válido(s); {fora} sem consentimento (fora do mapa); {len(erros)} com erro.")
    if not pontos:
        print("Nada gravado.")
        return 1
    args.saida.write_text(json.dumps(pontos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Gravado em {args.saida}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
