"""Pesquisa v2: guarda só o que pode, apaga com o código, prazo de guarda e mínimo de 20 por bloco."""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from src import paths
from src.api import create_app
from src.pesquisa import Pesquisa


@pytest.fixture
def client(detector, db, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", False)
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=None)) as c:
        c.app.state.limite_pesquisa.por_minuto = 0
        yield c


RESP = {"A": {"chegou": ["escola"], "coleta": "regular", "municipio": "Campinas"}, "B": {"testou": "sim", "acerto": "mais_metade"}}


def test_envia_e_apaga_com_o_codigo(client):
    r = client.post("/pesquisa", json={"uso": "melhorar", "idade": "18+", "respostas": RESP, "textos": {"parar": "lento"}})
    codigo = r.json()["codigo"]
    assert len(codigo) == 6 and codigo.isupper()
    assert client.post("/pesquisa/apagar", json={"codigo": "ZZZZZZ"}).status_code == 404
    assert client.post("/pesquisa/apagar", json={"codigo": codigo.lower()}).json() == {"apagado": True}
    assert client.get("/pesquisa/resultado").json()["total"] == 0


def test_menores_e_entradas_invalidas(client):
    assert client.post("/pesquisa", json={"uso": "melhorar", "idade": "<12", "respostas": RESP}).status_code == 400
    assert client.post("/pesquisa", json={"uso": "nao_usar", "idade": "18+", "respostas": RESP}).status_code == 400
    assert client.post("/pesquisa", json={"uso": "melhorar", "idade": "18+", "respostas": {"Z": {}}}).status_code == 400
    client.post("/pesquisa", json={"uso": "melhorar", "idade": "12-17", "respostas": RESP, "textos": {"parar": "x"}})
    (linha,) = client.app.state.pesquisa.exportar()
    assert linha["textos"] == {} and "municipio" not in linha["respostas"]["A"]  # menor: sem texto livre nem cidade


def test_resultado_so_com_20_e_sem_texto(client):
    for _ in range(20):
        client.post("/pesquisa", json={"uso": "melhorar", "idade": "18+", "respostas": RESP, "textos": {"parar": "segredo"}})
    client.post("/pesquisa", json={"uso": "melhorar", "idade": "18+", "respostas": {"D": {"ameaca": "fortalece"}}})
    res = client.get("/pesquisa/resultado").json()
    assert res["total"] == 21 and res["blocos"]["A"]["perguntas"]["chegou"] == {"escola": 20}
    assert "municipio" not in res["blocos"]["A"]["perguntas"]
    assert res["blocos"]["D"] == {"respostas": 1, "suficiente": False}
    assert "segredo" not in str(res)


def test_exportar_so_com_a_chave(client, monkeypatch):
    assert client.get("/pesquisa/exportar").status_code == 403
    monkeypatch.setenv("WASTE_PESQUISA_CHAVE", "abc")
    assert client.get("/pesquisa/exportar", headers={"X-Chave-Pesquisa": "x"}).status_code == 403
    assert client.get("/pesquisa/exportar", headers={"X-Chave-Pesquisa": "abc"}).json() == []


def test_prazo_de_guarda(db):
    p = Pesquisa(db)
    p.enviar("so_analise", "18+", RESP)
    p.enviar("melhorar", "18+", RESP)
    agora = datetime.now(timezone.utc)
    assert p.limpar(agora + timedelta(days=91)) == 1
    assert p.limpar(agora + timedelta(days=366)) == 1
