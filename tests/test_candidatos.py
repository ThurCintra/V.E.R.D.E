"""Histórico de candidatos a modelo (7.7): o antes e o depois de cada treino, aprovado ou não."""

import json
from types import SimpleNamespace

from fastapi.testclient import TestClient

from src import candidatos, community, paths
from src.api import create_app

RELATORIO = {"ts": "2026-12-01T03:00:00+00:00", "recebidas": 40, "aceitas": 30,
             "trashnet": {"atual": 0.9, "novo": 0.91}, "correcoes": {"atual": 0.5, "novo": 0.7, "separadas": 6},
             "recomendado": True}


def resultado(accepted):
    return SimpleNamespace(accepted=accepted, old_test_accuracy=0.9, new_test_accuracy=0.85 if not accepted else 0.92,
                           old_corrections_accuracy=0.4, new_corrections_accuracy=0.6, corrections_holdout=3)


def test_registrar_e_listar_do_mais_novo(tmp_path):
    arq = tmp_path / "c.jsonl"
    assert candidatos.listar(arq) == []
    candidatos.registrar(candidatos.do_retreino(resultado(False)), arq)
    candidatos.registrar(candidatos.do_retreino(resultado(True)), arq)
    lista = candidatos.listar(arq)
    assert [e["decisao"] for e in lista] == ["aprovado", "recusado"]
    assert lista[1]["teste"] == {"atual": 0.9, "novo": 0.85} and lista[1]["origem"] == "aplicativo"


def test_treino_do_site_vai_para_o_historico(monkeypatch):
    enviados = {}

    class FakeApi:
        def __init__(self, token=None):
            pass

        def create_repo(self, *a, **k):
            pass

        def upload_file(self, path_or_fileobj, path_in_repo, **k):
            enviados[path_in_repo] = path_or_fileobj

    import huggingface_hub

    monkeypatch.setattr(huggingface_hub, "HfApi", FakeApi)
    monkeypatch.setenv("HF_MODEL_REPO", "alguem/verde-modelo")
    community.upload_candidate(__file__, RELATORIO)
    entrada = json.loads(enviados["historico/2026-12-01T030000Z.json"])
    assert entrada["origem"] == "site" and entrada["decisao"] == "pendente"
    assert entrada["correcoes"]["novo"] == 0.7


def test_rota_junta_aplicativo_e_site(detector, db, tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "STORAGE_DIR", tmp_path)
    monkeypatch.setattr(paths, "PUBLIC", False)
    monkeypatch.setenv("HF_MODEL_REPO", "alguem/verde-modelo")
    monkeypatch.setattr(community, "historico", lambda: [candidatos.do_relatorio_site(RELATORIO, "aprovado")])
    candidatos.registrar({**candidatos.do_retreino(resultado(False)), "ts": "2026-12-05T10:00:00+00:00"})
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=None)) as c:
        lista = c.get("/api/model/candidates").json()
    assert [(e["origem"], e["decisao"]) for e in lista] == [("aplicativo", "recusado"), ("site", "aprovado")]
