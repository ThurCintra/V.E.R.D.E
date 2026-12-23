import json

from scripts.exportar_modelo_web import OUT, resumo


def test_resumo_sai_dos_relatorios():
    r = resumo()
    assert r["medicoes"], "o sistema atual precisa estar em reports/sistema_modos.json"
    for m in r["medicoes"]:
        assert 0 < m["acerto"] <= 1
        assert len(m["confusao"]) == len(m["labels"])
        assert all(len(linha) == len(m["previstos"]) for linha in m["confusao"])
    assert set(r["recortes"]) == {"TrashNet", "TrashBox", "TACO"}
    assert set(r["top"]) <= set(r)
    for m in r["top"]["medicoes"]:
        assert set(m) == set(r["medicoes"][0]) and all(len(linha) == len(m["previstos"]) for linha in m["confusao"])


def test_json_do_site_esta_em_dia():
    """web/public/modelo.json é gerado: se reports/ mudou, rode python -m scripts.exportar_modelo_web."""
    gravado = json.loads(OUT.read_text(encoding="utf-8"))
    atual = resumo()
    for chave in ("classificador", "medicoes", "recortes", "cenas_taco", "top"):
        assert gravado[chave] == atual[chave]
