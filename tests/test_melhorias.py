"""Melhorias vindas da comparação com projetos semelhantes: código de barras, perguntas, biblioteca colaborativa,
entregas, relatório de embalagens e metas coletivas."""

import json
from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from src import paths
from src.api import create_app
from src.assistente import Assistente
from src.embalagens import (Embalagens, codigo_valido, ler_codigo, lixeira_do_material, partes_do_nome,
                            partes_do_off)
from src.entregas import Entregas
from src.grupos import Grupos
from src.sugestoes import Sugestoes

# ---------------------------------------------------------------------------- EAN-13 desenhado para os testes
_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
_G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"]
_R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"]
_PARIDADE = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]


def ean13(codigo: str, modulo: int = 4, altura: int = 160) -> np.ndarray:
    d = [int(c) for c in codigo]
    bits = "101"
    for i, p in enumerate(_PARIDADE[d[0]]):
        bits += (_L if p == "L" else _G)[d[1 + i]]
    bits += "01010" + "".join(_R[x] for x in d[7:]) + "101"
    linha = np.array([0 if b == "1" else 255 for b in bits], np.uint8).repeat(modulo)
    img = np.tile(linha, (altura, 1))
    img = cv2.copyMakeBorder(img, 40, 40, 60, 60, cv2.BORDER_CONSTANT, value=255)
    return cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)


NUTELLA = {"status": 1, "product": {"product_name": "Nutella", "brands": "Ferrero, Nutella", "packagings": [
    {"material": "en:glass", "shape": "en:jar"}, {"material": "en:pp-5-polypropylene", "shape": "en:lid"},
    {"shape": "en:label"}]}}
REFRI = {"status": 1, "product": {"product_name": "Refrigerante Coca-Cola 2Lt", "brands": "Coca-Cola",
                                  "packagings": []}}


class FakeHttp:
    def __init__(self, respostas: dict):
        self.respostas, self.chamadas = respostas, 0

    def __call__(self, url, params):
        self.chamadas += 1
        for codigo, resp in self.respostas.items():
            if codigo in url:
                if isinstance(resp, Exception):
                    raise resp
                return resp
        return None


# ---------------------------------------------------------------------------- embalagens
def test_codigo_valido_confere_o_digito_verificador():
    assert codigo_valido("7894900011517")
    assert not codigo_valido("7894900011518")
    assert not codigo_valido("123")


def test_le_o_codigo_de_barras_da_foto():
    assert ler_codigo(ean13("7894900011517")) == "7894900011517"
    assert ler_codigo(np.full((200, 300, 3), 255, np.uint8)) is None


def test_material_vira_lixeira():
    assert lixeira_do_material("en:glass") == "Vidro"
    assert lixeira_do_material("en:pet-1-polyethylene-terephthalate") == "Plástico"
    assert lixeira_do_material("en:liquid-beverage-carton") == "Papel"
    assert lixeira_do_material("en:aluminium") == "Metal"
    assert lixeira_do_material("en:multilayer-composite") == "Orgânico/Rejeito"
    assert lixeira_do_material("en:unknown") is None


def test_partes_do_open_food_facts_e_do_nome():
    partes = partes_do_off(NUTELLA["product"])
    assert {"parte": "pote", "lixeira": "Vidro"} in [{k: p[k] for k in ("parte", "lixeira")} for p in partes]
    assert any(p["parte"] == "tampa" and p["lixeira"] == "Plástico" for p in partes)
    assert len(partes) == 2  # o rótulo sem material fica de fora
    assert {p["material"] for p in partes} == {"vidro", "PP (5)"}
    assert partes_do_nome("Refrigerante Coca-Cola 2Lt") == [{"parte": "garrafa plástica", "lixeira": "Plástico"}]
    assert partes_do_nome("Cerveja Lata 350ml")[0]["lixeira"] == "Metal"
    assert partes_do_nome("Batata Chips Ondulada")[0]["lixeira"] == "Orgânico/Rejeito"
    assert partes_do_nome("Produto misterioso") == []


def test_consulta_nas_tres_fontes_e_guarda_em_cache(db):
    http = FakeHttp({"3017620422003": NUTELLA, "7894900011517": REFRI})
    emb = Embalagens(db, http_get=http)
    r = emb.consultar("3017620422003")
    assert r["fonte"] == "openfoodfacts" and r["marca"] == "Ferrero" and not r["palpite"]
    emb.consultar("3017620422003")
    assert http.chamadas == 1  # a segunda veio do cache
    r = emb.consultar("7894900011517")
    assert r["fonte"] == "nome" and r["palpite"] and r["partes"][0]["lixeira"] == "Plástico"
    assert emb.consultar("7891000100103")["fonte"] == "nenhuma"
    with pytest.raises(ValueError):
        emb.consultar("123")


def test_sem_internet_cai_no_palpite_e_nao_guarda_o_erro(db):
    http = FakeHttp({"7894900011517": OSError("sem rede")})
    emb = Embalagens(db, http_get=http)
    assert emb.consultar("7894900011517")["fonte"] == "nenhuma"
    emb.consultar("7894900011517")
    assert http.chamadas == 2  # o erro não ficou no cache


def test_embalagem_ensinada_so_vale_depois_de_aprovada(db):
    emb = Embalagens(db, http_get=FakeHttp({}))
    id_ = emb.ensinar("7891000100103", "Achocolatado 400 g", "Marca X",
                      [{"parte": "lata", "lixeira": "Metal"}, {"parte": "tampa", "lixeira": "Plástico"},
                       {"parte": "x", "lixeira": "Inventada"}])
    assert emb.consultar("7891000100103")["fonte"] == "nenhuma"
    assert emb.pendentes()[0]["partes"] == [{"parte": "lata", "lixeira": "Metal"},
                                            {"parte": "tampa", "lixeira": "Plástico"}]
    assert emb.decidir(id_, True) and not emb.decidir(id_, True)
    r = emb.consultar("7891000100103")
    assert r["fonte"] == "comunidade" and r["nome"] == "Achocolatado 400 g" and len(r["partes"]) == 2
    with pytest.raises(ValueError):
        emb.ensinar("7891000100103", "Algo", None, [{"parte": "", "lixeira": "Metal"}])


def test_relatorio_por_marca_so_com_o_minimo(db):
    http = FakeHttp({"3017620422003": NUTELLA, "7894900011517": REFRI})
    emb = Embalagens(db, http_get=http)
    for _ in range(3):
        emb.consultar("3017620422003")
        emb.consultar("7891000100103")  # sem informação nenhuma
    emb.consultar("7894900011517")  # só 1 consulta da Coca-Cola: fica de fora
    rel = emb.relatorio(minimo=3)
    marcas = {m["marca"]: m for m in rel["marcas"]}
    assert set(marcas) == {"Ferrero", "(marca desconhecida)"}
    assert marcas["Ferrero"]["varias_lixeiras"] == 3 and marcas["Ferrero"]["taxa_duvida"] == 0
    assert marcas["(marca desconhecida)"]["taxa_duvida"] == 1
    assert rel["sem_informacao"][0] == {"codigo": "7891000100103", "nome": "", "consultas": 3}
    assert rel["total"] == 7


# ---------------------------------------------------------------------------- sugestões, entregas, metas
def test_sugestao_de_ficha_passa_pela_revisao(db):
    s = Sugestoes(db)
    id_ = s.sugerir("  Cápsula   de chá ", "Orgânico/Rejeito", antes="Tire o saquinho", cidade="Campinas - SP")
    assert s.aprovadas() == [] and s.pendentes()[0]["nome"] == "Cápsula de chá"
    s.decidir(id_, True)
    assert s.aprovadas()[0]["cidade"] == "Campinas - SP"
    with pytest.raises(ValueError):
        s.sugerir("x", "Plástico")
    with pytest.raises(ValueError):
        s.sugerir("Algo", "Lixeira roxa")


def test_entregas_somam_por_material_e_destino(db):
    e = Entregas(db)
    e.registrar("cooperativa", "Papel", 3.5, "Coop Recicla")
    e.registrar("catador", "Metal", 1)
    e.registrar("ecoponto", "Vidro", 2)
    r = e.resumo()
    assert r["entregas"] == 3 and r["peso_kg"] == 6.5 and r["para_cooperativas_kg"] == 4.5
    assert r["por_lixeira"]["Papel"] == 3.5 and r["ultimas"][0]["destino"] in {"cooperativa", "catador", "ecoponto"}
    for args in [("lixao", "Papel", 1), ("cooperativa", "Papel", 0), ("cooperativa", "Papel", 500)]:
        with pytest.raises(ValueError):
            e.registrar(*args)


def test_meta_coletiva_conta_desde_a_criacao(db):
    grupos = Grupos(db)
    g = grupos.criar("7º ano B")
    db.add("bottle", "Plástico", 0.9, 30, grupo=g["codigo"], ts="2020-01-01T00:00:00+00:00")  # antes da meta
    meta = grupos.definir_meta(g["codigo"], "itens", 2, "2030-06-30", "Semana do lixo")
    assert meta["feito"] == 0 and not meta["cumprida"]
    db.add("bottle", "Plástico", 0.9, 30, grupo=g["codigo"])
    db.add("can", "Metal", 0.9, 15, grupo=g["codigo"])
    meta = grupos.meta(g["codigo"])
    assert meta["feito"] == 2 and meta["progresso"] == 1 and meta["cumprida"]
    Entregas(db).registrar("cooperativa", "Papel", 4, grupo=g["codigo"])
    assert grupos.definir_meta(g["codigo"], "entregas_kg", 10)["feito"] == 0  # a nova meta conta de agora
    assert grupos.relatorio(g["codigo"])["meta"]["tipo"] == "entregas_kg"
    with pytest.raises(ValueError):
        grupos.definir_meta(g["codigo"], "ranking", 1)
    with pytest.raises(ValueError):
        grupos.definir_meta(g["codigo"], "itens", 1, "30/06/2030")
    grupos.apagar(g["codigo"])
    assert grupos.meta(g["codigo"]) is None


# ---------------------------------------------------------------------------- assistente
class FakeGemini:
    def __init__(self, texto):
        self.texto, self.prompts = texto, []
        self.models = SimpleNamespace(generate_content=self._gerar)

    def _gerar(self, model, contents, config=None):
        self.prompts.append(contents[0])
        if isinstance(self.texto, Exception):
            raise self.texto
        return SimpleNamespace(text=self.texto)


def test_assistente_usa_so_as_fichas_e_falha_sem_quebrar():
    fake = FakeGemini(json.dumps({"resposta": "Raspe e jogue no plástico.", "lixeira": "Plástico"}))
    a = Assistente(client=fake)
    r = a.responder("posso jogar pote de margarina sujo?",
                    [{"nome": "Pote de plástico", "lixeira": "Plástico", "antes": "Raspe", "labels": ["bowl"]}])
    assert r.resposta == "Raspe e jogue no plástico." and r.lixeira == "Plástico"
    assert "Pote de plástico" in fake.prompts[0] and "labels" not in fake.prompts[0]
    assert Assistente(client=FakeGemini(json.dumps({"resposta": "Não sei.", "lixeira": "não sei"}))) \
        .responder("e isso aqui?", []).lixeira is None
    assert Assistente(client=FakeGemini(RuntimeError("cota"))).responder("pergunta", []) is None
    assert not Assistente(client=None, model="x").ligado


# ---------------------------------------------------------------------------- rotas
@pytest.fixture
def web(detector, db, tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    import src.embalagens as emb

    monkeypatch.setattr(emb, "_http_get_json", FakeHttp({"3017620422003": NUTELLA}))
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=None)) as c:
        yield c


def test_rotas_de_embalagem(web):
    assert web.get("/api/embalagem/3017620422003").json()["fonte"] == "openfoodfacts"
    assert web.get("/api/embalagem/123").status_code == 400
    ok, foto = cv2.imencode(".png", ean13("3017620422003"))
    r = web.post("/api/embalagem/ler", files={"file": ("c.png", foto.tobytes(), "image/png")})
    assert r.status_code == 200 and r.json()["codigo"] == "3017620422003"
    ok, branca = cv2.imencode(".png", np.full((100, 100, 3), 255, np.uint8))
    assert web.post("/api/embalagem/ler", files={"file": ("b.png", branca.tobytes(), "image/png")}).status_code == 404
    r = web.post("/api/embalagem/ensinar", json={"codigo": "7891000100103", "nome": "Achocolatado",
                                                 "partes": [{"parte": "lata", "lixeira": "Metal"}]})
    assert r.json()["status"] == "pendente"
    pend = web.get("/api/moderacao").json()["embalagens"]
    assert web.post(f"/api/moderacao/embalagens/{pend[0]['id']}", json={"aprovar": True}).json() == {"ok": True}
    assert web.get("/api/embalagem/7891000100103").json()["fonte"] == "comunidade"
    assert web.get("/api/embalagens/relatorio").json()["total"] >= 3
    assert web.get("/api/embalagens/relatorio.csv").headers["content-type"].startswith("text/csv")


def test_rotas_de_pergunta_sugestao_entrega_e_meta(web):
    assert web.get("/api/config").json()["assistant"] is False
    assert web.post("/api/pergunta", json={"pergunta": "onde jogo pilha?"}).json()["resposta"] is None
    id_ = web.post("/api/sugestoes", json={"nome": "Cápsula de chá", "lixeira": "Orgânico/Rejeito"}).json()["id"]
    assert web.get("/api/sugestoes").json() == []
    web.post(f"/api/moderacao/fichas/{id_}", json={"aprovar": True})
    assert web.get("/api/sugestoes").json()[0]["nome"] == "Cápsula de chá"
    assert web.post(f"/api/moderacao/fichas/{id_}", json={"aprovar": True}).status_code == 404

    g = web.post("/api/grupos", json={"nome": "Bloco A", "tipo": "andar"}).json()
    assert web.post("/api/entregas", json={"destino": "cooperativa", "lixeira": "Papel", "peso_kg": 2,
                                           "grupo": g["codigo"]}).status_code == 200
    assert web.post("/api/entregas", json={"destino": "cooperativa", "lixeira": "Papel", "peso_kg": 2,
                                           "grupo": "VERDE-XX-0000"}).status_code == 404
    assert web.get("/api/entregas").json()["peso_kg"] == 2

    url = f"/api/grupos/{g['codigo']}/meta"
    assert web.get(url).json() == {"meta": None}
    assert web.put(url, json={"tipo": "itens", "alvo": 10}).status_code == 403
    r = web.put(url, json={"tipo": "itens", "alvo": 10}, headers={"X-Chave-Grupo": g["chave"]})
    assert r.json()["meta"]["alvo"] == 10
    assert web.get(url).json()["meta"]["feito"] == 0
    assert web.delete(url, headers={"X-Chave-Grupo": g["chave"]}).json() == {"meta": None}


def test_no_site_publico_so_modera_quem_tem_a_chave(web, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", True)
    monkeypatch.setenv("WASTE_ADMIN_KEY", "segredo")
    assert web.get("/api/moderacao").status_code == 403
    assert web.get("/api/moderacao", headers={"X-Admin-Key": "errada"}).status_code == 403
    assert web.get("/api/moderacao", headers={"X-Admin-Key": "segredo"}).status_code == 200
    web.post("/api/entregas", json={"destino": "catador", "lixeira": "Metal", "peso_kg": 1, "lugar": "Rua X"})
    assert web.get("/api/entregas").json()["ultimas"] == []
