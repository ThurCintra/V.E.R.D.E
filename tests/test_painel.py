"""Painel público e dados abertos (6.1 e 6.2): só agregados por região, sem células pequenas."""

import pytest
from fastapi.testclient import TestClient

from src import paths
from src.api import create_app
from src.painel import SEM_REGIAO, Painel, ler_regioes


@pytest.fixture
def client(detector, db, tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", False)
    regioes = tmp_path / "regioes.txt"
    regioes.write_text("# comentário\nCentro\n\nZona Norte\nCentro\n", encoding="utf-8")
    monkeypatch.setattr(paths, "REGIOES_PATH", regioes)
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=None)) as c:
        yield c


def registrar(client, n, categoria="Plástico", grupo=None):
    item = {"label": "bottle", "category": categoria, "weight_g": 30}
    assert client.post("/history", json={"items": [item] * n, "grupo": grupo}).json() == {"saved": n}


def test_lista_fechada_de_regioes(client, tmp_path):
    assert client.get("/regioes").json() == ["Centro", "Zona Norte"]
    assert ler_regioes(tmp_path / "nao-existe.txt") == []
    assert client.post("/grupos", json={"nome": "7º A", "regiao": "Rua X, 123"}).status_code == 400
    assert client.post("/grupos", json={"nome": "7º A", "regiao": "Centro"}).json()["regiao"] == "Centro"


def test_painel_esconde_celulas_pequenas(client):
    centro = client.post("/grupos", json={"nome": "7º A", "tipo": "turma", "regiao": "Centro"}).json()
    norte = client.post("/grupos", json={"nome": "Bloco B", "tipo": "andar", "regiao": "Zona Norte"}).json()
    registrar(client, 12, grupo=centro["codigo"])
    registrar(client, 3, "Vidro", grupo=centro["codigo"])
    registrar(client, 4, grupo=norte["codigo"])  # poucos: não aparece
    registrar(client, 2)  # sem grupo
    p = client.get("/painel").json()
    assert p["minimo"] == 10 and p["total_itens"] == 21
    regioes = {r["regiao"]: r for r in p["regioes"]}
    assert regioes["Centro"]["itens"] == 15 and regioes["Centro"]["por_categoria"] == {"Plástico": 12}
    assert regioes["Centro"]["grupos"] == {"turma": 1}
    assert regioes["Zona Norte"]["itens"] is None and regioes["Zona Norte"]["grupos"] == {"andar": 1}
    assert regioes[SEM_REGIAO]["itens"] is None


def test_itens_com_mais_erro_so_acima_do_minimo(client):
    g = client.post("/grupos", json={"nome": "7º A"}).json()
    for _ in range(10):
        client.post(f"/grupos/{g['codigo']}/atividades", json={"tipo": "quiz", "acertos": 8, "total": 10,
                                                               "erros": ["pizza-caixa", "isopor"]})
    client.post(f"/grupos/{g['codigo']}/atividades", json={"tipo": "quiz", "acertos": 9, "total": 10, "erros": ["espelho"]})
    assert client.get("/painel").json()["mais_erros"] == [["pizza-caixa", 10], ["isopor", 10]]


def test_dados_abertos_csv_e_dicionario(client):
    g = client.post("/grupos", json={"nome": "7º A", "regiao": "Centro"}).json()
    registrar(client, 10, grupo=g["codigo"])
    registrar(client, 9, "Vidro", grupo=g["codigo"])
    r = client.get("/dados-abertos.csv")
    linhas = r.content.decode("utf-8-sig").splitlines()
    assert linhas[0] == "regiao,mes,categoria,itens,peso_kg_estimado"
    assert len(linhas) == 2 and linhas[1].startswith("Centro,") and linhas[1].endswith(",Plástico,10,0.30")
    dic = client.get("/dados-abertos/dicionario.csv").content.decode("utf-8-sig").splitlines()
    assert dic[0] == "coluna,tipo,descricao" and len(dic) == 6


def test_minimo_configuravel(db):
    assert Painel(db, minimo=0).resumo()["total_itens"] == 0
    assert Painel(db, minimo=1).resumo()["total_itens"] is None
