"""Camada curada do mapa (3.2 e 3.3): só entra com consentimento e com os dados válidos."""

import json

from scripts.importar_pontos import importar, main

CAB = "tipo;nome;lat;lon;endereco;horario;telefone;aceita;tipos;ultima_verificacao;fonte;consentimento"


def test_so_entra_quem_consentiu_e_valida_os_dados(tmp_path):
    arq = tmp_path / "coop.csv"
    arq.write_text("\n".join([
        CAB,
        "cooperativa;Coop Recicla;-23,55;-46,63;Rua A, 1;seg-sex 8h-17h;(11) 1234-5678;papel|latas;reciclaveis;2026-11-01;a própria cooperativa;sim",
        "cooperativa;Coop Discreta;-23.5;-46.6;;;;papel;reciclaveis;2026-11-01;cooperativa;prefiro não aparecer",
        "ecoponto;Ecoponto Trocado;-46.6;-23.5;;;;pilhas;pilhas;2026-11-01;prefeitura;sim",
        "pev;PEV Sem Tipo;-23.5;-46.6;;;;vidro;vidros;2026-11-01;prefeitura;sim",
        "pev;PEV Data;-23.5;-46.6;;;;vidro;reciclaveis;01/11/2026;prefeitura;sim",
    ]), encoding="utf-8")
    pontos, erros, fora = importar([arq])
    assert fora == 1 and len(pontos) == 1 and len(erros) == 3
    p = pontos[0]
    assert p["nome"] == "Coop Recicla" and p["lat"] == -23.55 and p["aceita"] == ["papel", "latas"]
    assert p["telefone"] == "(11) 1234-5678" and p["tipos"] == ["reciclaveis"]
    assert any("fora do Brasil" in e for e in erros) and any("AAAA-MM-DD" in e for e in erros)


def test_grava_o_json_do_mapa(tmp_path):
    arq, saida = tmp_path / "p.csv", tmp_path / "out.json"
    arq.write_text(CAB.replace(";", ",") + "\necoponto,Ecoponto Centro,-22.9,-43.2,,,,entulho,reciclaveis,2026-10-01,prefeitura,sim\n",
                   encoding="utf-8")
    assert main([str(arq), "--saida", str(saida)]) == 0
    assert json.loads(saida.read_text(encoding="utf-8"))[0]["fonte"] == "prefeitura"
    assert main(["--vazio", "--saida", str(saida)]) == 0 and saida.read_text(encoding="utf-8").strip() == "[]"
