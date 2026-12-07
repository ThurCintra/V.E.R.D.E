import pytest
from fastapi.testclient import TestClient

from src import paths
from src.api import create_app
from src.grupos import Grupos, _sigla


@pytest.fixture
def client(detector, db, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", False)
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=None)) as c:
        yield c


def test_sigla_do_nome():
    assert _sigla("7º ano B") == "7B"
    assert _sigla("Bloco C, 3º andar") == "BC3"
    assert _sigla("!!!") == "G"


def test_criar_entrar_e_codigo_sem_diferenciar_maiusculas(db):
    g = Grupos(db)
    criado = g.criar("7º ano B", "turma")
    assert criado["codigo"].startswith("VERDE-7B-") and len(criado["chave"]) > 16
    assert g.achar(criado["codigo"].lower())["nome"] == "7º ano B"
    assert g.entrar(criado["codigo"], "Ana") and g.entrar(criado["codigo"], "ana ")  # mesmo apelido: 1 participante
    assert g.relatorio(criado["codigo"])["participantes"] == 1
    with pytest.raises(ValueError):
        g.criar("  ", "turma")
    with pytest.raises(ValueError):
        g.criar("X", "ranking")


def test_a_chave_fica_so_como_hash(db):
    g = Grupos(db)
    criado = g.criar("Setor financeiro", "setor")
    (guardado,) = db._conn.execute("SELECT chave_hash FROM grupos").fetchone()
    assert criado["chave"] not in guardado
    assert g.confere_chave(criado["codigo"], criado["chave"])
    assert not g.confere_chave(criado["codigo"], "errada") and not g.confere_chave(criado["codigo"], None)


def test_fluxo_da_turma_pela_api(client):
    criado = client.post("/api/grupos", json={"nome": "7º ano B"}).json()
    codigo, chave = criado["codigo"], criado["chave"]
    assert "chave" not in client.get(f"/api/grupos/{codigo}").json()
    assert client.post(f"/api/grupos/{codigo}/entrar", json={"apelido": "Lua"}).status_code == 200

    itens = [{"label": "bottle", "category": "Plástico", "confidence": 0.9, "weight_g": 30},
             {"label": "cell phone", "category": "Descarte especial", "confidence": 0.8, "weight_g": 180}]
    assert client.post("/api/history", json={"items": itens, "grupo": codigo.lower()}).json() == {"saved": 2}
    client.post("/api/history", json={"items": itens[:1]})  # uso individual: fora do grupo
    for tipo, acertos, erros in (("pre", 5, ["ceramica", "lampada"]), ("pos", 8, ["ceramica"])):
        r = client.post(f"/api/grupos/{codigo}/atividades", json={"tipo": tipo, "acertos": acertos, "total": 10, "erros": erros})
        assert r.status_code == 200

    assert client.get(f"/api/grupos/{codigo}/relatorio").status_code == 403
    rel = client.get(f"/api/grupos/{codigo}/relatorio", headers={"X-Chave-Grupo": chave}).json()
    assert rel["itens"] == 2 and rel["por_categoria"] == {"Plástico": 1, "Descarte especial": 1}
    assert rel["mais_confundidos"][0] == ["ceramica", 2]
    assert rel["pre_pos"] == {"pre": 0.5, "pos": 0.8}
    assert rel["participantes"] == 1
    csv = client.get(f"/api/grupos/{codigo}/relatorio.csv", headers={"X-Chave-Grupo": chave})
    assert csv.status_code == 200 and csv.text.count("\n") == 3  # cabeçalho + 2 itens do grupo
    pdf = client.get(f"/api/grupos/{codigo}/relatorio.pdf", headers={"X-Chave-Grupo": chave})
    assert pdf.content.startswith(b"%PDF")

    assert client.delete(f"/api/grupos/{codigo}", headers={"X-Chave-Grupo": "errada"}).status_code == 403
    assert client.delete(f"/api/grupos/{codigo}", headers={"X-Chave-Grupo": chave}).status_code == 200
    assert client.get(f"/api/grupos/{codigo}").status_code == 404
    assert len(client.get("/api/history").json()) == 1  # só o registro individual sobrou


def test_erros_de_entrada(client):
    assert client.post("/api/history", json={"items": [], "grupo": "VERDE-X-0000"}).status_code == 404
    codigo = client.post("/api/grupos", json={"nome": "Andar 3", "tipo": "andar"}).json()["codigo"]
    r = client.post(f"/api/grupos/{codigo}/atividades", json={"tipo": "quiz", "acertos": 11, "total": 10})
    assert r.status_code == 400
    assert client.post("/api/grupos", json={"nome": "X", "tipo": "ranking"}).status_code == 400


def test_banco_antigo_ganha_a_coluna_grupo(tmp_path):
    import sqlite3

    from src.database import Database

    path = tmp_path / "antigo.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE detections (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, source TEXT NOT NULL,"
                " label TEXT NOT NULL, category TEXT NOT NULL, confidence REAL NOT NULL, weight_g REAL NOT NULL,"
                " track_id INTEGER)")
    con.execute("INSERT INTO detections (ts, source, label, category, confidence, weight_g) VALUES"
                " ('2026-01-01T00:00:00+00:00', 'api', 'bottle', 'Plástico', 0.9, 30)")
    con.commit()
    con.close()
    db = Database(path)
    assert db.records()[0]["grupo"] is None
    db.close()


def test_conferencia_de_lote_da_a_taxa_de_contaminacao(client):
    criado = client.post("/grupos", json={"nome": "Bloco A", "tipo": "andar"}).json()
    url, chave = f"/grupos/{criado['codigo']}", {"X-Chave-Grupo": criado["chave"]}
    lote = {"lixeira": "Plástico", "itens": 40, "errados": 3}
    assert client.post(f"{url}/auditorias", json=lote).status_code == 403  # sem a chave, não
    assert client.post(f"{url}/auditorias", json=lote, headers=chave).json() == {"ok": True}
    client.post(f"{url}/auditorias", json={**lote, "itens": 60, "errados": 7}, headers=chave)
    assert client.post(f"{url}/auditorias", json={**lote, "errados": 41}, headers=chave).status_code == 400
    assert client.post(f"{url}/auditorias", json={**lote, "lixeira": "Ouro"}, headers=chave).status_code == 400
    c = client.get(f"{url}/relatorio", headers=chave).json()["contaminacao"]
    assert c == {"Plástico": {"lotes": 2, "itens": 100, "errados": 10, "taxa": 0.1}}
    client.delete(url, headers=chave)
    assert client.app.state.db._conn.execute("SELECT COUNT(*) FROM grupo_auditorias").fetchone() == (0,)
