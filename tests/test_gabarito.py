"""Gabarito aberto (7.1): conferir a estrutura e medir com erro crítico × inofensivo."""

from types import SimpleNamespace

from src import gabarito


def montar(raiz, regiao, fotos_por_pasta, fontes=True):
    pasta = raiz / regiao
    linhas = ["foto,cooperativa,data,observacao"]
    for nome, n in fotos_por_pasta.items():
        (pasta / nome).mkdir(parents=True)
        for i in range(n):
            (pasta / nome / f"{i}.jpg").write_bytes(b"x")
            linhas.append(f"{nome}/{i}.jpg,Coop Teste,2026-12-01,")
    if fontes:
        (pasta / "fontes.csv").write_text("\n".join(linhas), encoding="utf-8")


def test_conferir_aponta_os_problemas(tmp_path):
    montar(tmp_path, "centro", {"papel": 3, "plastico": 0})
    montar(tmp_path, "norte", {"vidro": 1}, fontes=False)
    (tmp_path / "norte" / "isopor").mkdir()
    res = gabarito.conferir(tmp_path)
    assert res["contagem"]["centro"]["papel"] == 3
    texto = "\n".join(res["problemas"])
    assert "LICENCA.txt" in texto and "centro/papel: 3 fotos (mínimo 100)" in texto
    assert "norte: falta fontes.csv" in texto and "isopor" in texto
    assert "centro/plastico" not in texto  # pasta vazia não é problema


class Falso:
    """Diz 'Plástico' para tudo, menos para o que está na pasta de vidro (nada reconhecido)."""

    description = "falso"

    def detect(self, foto, **_):
        if foto.parent.name == "vidro":
            return []
        return [SimpleNamespace(category="Plástico", confidence=0.9)]


def test_medir_separa_critico_de_inofensivo(tmp_path):
    montar(tmp_path, "centro", {"plastico": 2, "papel": 1, "organico": 1, "vidro": 1})
    res = gabarito.medir(Falso(), tmp_path)
    t = res["total"]
    assert t["n"] == 5 and t["accuracy"] == 0.4
    assert t["erros"] == {"critico": 1, "inofensivo": 1, "nao_reconhecido": 1, "total": 5}
    assert "Erros críticos (contaminam o lote): **1**" in gabarito.markdown(res)


def test_amostra_do_grupo_de_controle_nao_entrega_a_resposta(tmp_path):
    import json

    montar(tmp_path / "g", "centro", {"plastico": 6, "vidro": 2})
    saida = tmp_path / "controle"
    fotos = gabarito.exportar_controle(tmp_path / "g", saida, por_lixeira=4)
    assert sorted(f["lixeira"] for f in fotos) == ["Plástico"] * 4 + ["Vidro"] * 2
    assert all("plastico" not in f["arquivo"] and "vidro" not in f["arquivo"] for f in fotos)
    assert json.loads((saida / "fotos.json").read_text(encoding="utf-8")) == fotos
    assert len(list(saida.glob("*.jpg"))) == 6
