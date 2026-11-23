import json

import numpy as np

from src import community


class FakeApi:
    def __init__(self):
        self.files = {}

    def upload_file(self, path_or_fileobj, path_in_repo, repo_id, repo_type, commit_message):
        self.files[path_in_repo] = path_or_fileobj


def configure(monkeypatch):
    monkeypatch.setenv("HF_TOKEN", "teste")
    monkeypatch.setenv("HF_DATASET_REPO", "alguem/verde-correcoes")


def test_sem_configuracao_nada_e_enviado(monkeypatch):
    for var in ("HF_TOKEN", "HF_DATASET_REPO"):
        monkeypatch.delenv(var, raising=False)
    api = FakeApi()
    assert not community.Uploader(api).send(np.zeros((20, 20, 3), np.uint8), "Plástico", "Vidro", "bottle", {}, "s")
    assert api.files == {}


def test_envia_so_o_recorte_e_o_que_o_modelo_achou(monkeypatch):
    configure(monkeypatch)
    api = FakeApi()
    sent = community.Uploader(api).send(np.zeros((20, 20, 3), np.uint8), "Plástico", "Vidro", "bottle",
                                        {"Plástico": 0.6, "Vidro": 0.3}, "sessao1", wait=True)
    assert sent
    names = sorted(api.files)
    assert len(names) == 2 and names[0].startswith("pendentes/") and names[0].endswith(".jpg")
    meta = json.loads(api.files[names[1]])
    assert meta["correct"] == "Vidro" and meta["predicted"] == "Plástico" and meta["session"] == "sessao1"


def test_limite_por_sessao(monkeypatch):
    configure(monkeypatch)
    monkeypatch.setattr(community, "MAX_PER_SESSION", 2)
    uploader = community.Uploader(FakeApi())
    crop = np.zeros((20, 20, 3), np.uint8)
    results = [uploader.send(crop, "Papel", "Metal", "cup", {}, "s", wait=True) for _ in range(3)]
    assert results == [True, True, False]
    assert uploader.send(crop, "Papel", "Metal", "cup", {}, "outra", wait=True)  # outra sessão tem o seu limite


def test_candidato_vai_para_a_pasta_candidato(monkeypatch, tmp_path):
    import huggingface_hub

    calls = []

    class Api:
        def __init__(self, token=None):
            pass

        def create_repo(self, repo_id, repo_type, private, exist_ok):
            calls.append(("repo", repo_id, private))

        def upload_file(self, path_or_fileobj, path_in_repo, repo_id, commit_message):
            calls.append(("arquivo", path_in_repo))

    monkeypatch.setattr(huggingface_hub, "HfApi", Api)
    monkeypatch.setenv("HF_MODEL_REPO", "alguem/verde-modelo")
    model = tmp_path / "m.pt"
    model.write_bytes(b"pesos")
    community.upload_candidate(model, {"recommended": True})
    assert calls == [("repo", "alguem/verde-modelo", True), ("arquivo", "candidato/material_cls.pt"),
                     ("arquivo", "candidato/relatorio.json")]


def item(correct, predicted="Plástico", label="bottle", session="a", probs=None):
    return {"correct": correct, "predicted": predicted, "label": label, "session": session, "image": f"{session}.jpg",
            "probs": probs or {"Plástico": 0.7, "Vidro": 0.2, "Metal": 0.1}}


def test_so_aceita_correcoes_confiaveis():
    ok = community.accepted([
        item("Plástico"),  # confirmação: vale
        item("Vidro"),  # 2ª opção do modelo: vale sozinha
        item("Papel", session="x"),  # fora das 2 primeiras e só 1 visitante: não vale
        item("Não é resíduo"),  # o classificador não tem essa classe
        item("Metal", label="cup", session="m1"), item("Metal", label="cup", session="m2"),  # 2 visitantes concordam
    ])
    assert [cls for _, cls in ok] == ["plastic", "glass", "metal", "metal"]
