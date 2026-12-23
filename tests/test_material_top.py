"""O classificador top (DINOv2): instalar, responder igual ao original, treinar a camada final e ir para o site."""

import json
import os
import shutil
import zipfile
from pathlib import Path

import cv2
import numpy as np
import pytest

from src import community, material_top, paths
from src.corrections import CorrectionStore, can_restore, restore_previous, retrain
from src.material_classifier import HFTextureExpert, LocalTextureExpert, load_texture_expert
from src.material_top import Head, TopTextureExpert

CLASSES = ["cardboard", "glass", "metal", "paper", "plastic", "trash"]
CATEGORY = {"cardboard": "Papel", "glass": "Vidro", "metal": "Metal", "paper": "Papel", "plastic": "Plástico",
            "trash": "Orgânico/Rejeito"}
SAMPLES = sorted((paths.DATA_DIR / "trashnet").glob("*.jpg"))


@pytest.fixture(scope="session")
def colab_folder(tmp_path_factory):
    """Um DINOv2 minúsculo (sem treino), salvo como o notebook do Colab salva o de verdade."""
    transformers = pytest.importorskip("transformers")
    import torch

    torch.manual_seed(0)
    config = transformers.Dinov2Config(
        hidden_size=32, num_hidden_layers=2, num_attention_heads=2, image_size=224, patch_size=14, num_labels=6,
        id2label=dict(enumerate(CLASSES)), label2id={c: i for i, c in enumerate(CLASSES)})
    folder = tmp_path_factory.mktemp("colab") / "material_top"
    transformers.Dinov2ForImageClassification(config).save_pretrained(folder)
    transformers.ViTImageProcessor(
        size={"height": 224, "width": 224}, resample=2, image_mean=[0.485, 0.456, 0.406],
        image_std=[0.229, 0.224, 0.225]).save_pretrained(folder)
    return folder


@pytest.fixture
def top(tmp_path, monkeypatch, colab_folder):
    """Uma instalação isolada: só o zip do Colab em models/."""
    monkeypatch.setenv("WASTE_MATERIAL_TOP", "1")
    monkeypatch.delenv("WASTE_HF_MODEL", raising=False)
    monkeypatch.setattr(paths, "MATERIAL_TOP", tmp_path / "models" / "material_top")
    monkeypatch.setattr(paths, "STORAGE_DIR", tmp_path / "storage")
    monkeypatch.setattr(paths, "CORRECTIONS_DIR", tmp_path / "storage" / "corrections")
    (tmp_path / "models").mkdir()
    shutil.make_archive(str(tmp_path / "models" / "material_top"), "zip", colab_folder)
    return paths.MATERIAL_TOP


def images():
    return [cv2.imread(str(p)) for p in SAMPLES]


def test_o_zip_em_models_e_instalado_e_responde_igual_ao_original(top, colab_folder):
    expert = load_texture_expert()
    assert isinstance(expert, TopTextureExpert) and expert.model_path == top
    assert sorted(p.name for p in top.iterdir()) == ["base.bin", "base.xml", "cabeca.npz"]
    for a, b in zip(expert.predict(images()), HFTextureExpert(str(colab_folder)).predict(images())):
        assert a.label == b.label
        assert a.probs == pytest.approx(b.probs, abs=0.02)
    before = (top / "base.bin").stat().st_mtime_ns
    load_texture_expert()
    assert (top / "base.bin").stat().st_mtime_ns == before  # não converte de novo


def test_convive_com_o_ajuste_de_precisao_do_detector(top, monkeypatch):
    """Regressão: depois que o YOLOE liga o OpenVINO, toda compilação passa por ``accel._force_fp32``."""
    import openvino

    from src import accel

    monkeypatch.setattr(openvino.Core, "compile_model", openvino.Core.compile_model)  # desfaz no fim
    accel._force_fp32()
    assert isinstance(load_texture_expert(), TopTextureExpert)


def test_zip_mais_novo_substitui_o_instalado(top):
    material_top.prepare()
    before = (top / "base.bin").stat().st_mtime_ns
    later = (top / "cabeca.npz").stat().st_mtime + 60
    os.utime(top.with_name("material_top.zip"), (later, later))
    os.utime(top / "cabeca.npz", (later - 60, later - 60))
    assert material_top.prepare() == top
    assert (top / "base.bin").stat().st_mtime_ns != before


def test_desligado_ou_quebrado_usa_o_classificador_antigo(top, monkeypatch, material_model):
    monkeypatch.setenv("WASTE_MATERIAL_TOP", "0")
    assert isinstance(load_texture_expert(), LocalTextureExpert)
    monkeypatch.setenv("WASTE_MATERIAL_TOP", "1")
    top.with_name("material_top.zip").write_bytes(b"download pela metade")
    assert isinstance(load_texture_expert(), LocalTextureExpert)
    assert not top.exists() and [p.name for p in top.parent.iterdir()] == ["material_top.zip"]  # sem sobras


def test_pacote_convertido_instala_sem_transformers(top, tmp_path, monkeypatch):
    material_top.prepare()
    package = material_top.pack(tmp_path / "verde_top.zip")
    monkeypatch.setattr(material_top, "convert", lambda *a: pytest.fail("não devia converter"))
    other = material_top.install(package, tmp_path / "outro" / "material_top")
    assert material_top.installed(other)


def test_zip_sem_o_modelo_da_erro_claro(tmp_path):
    with zipfile.ZipFile(tmp_path / "x.zip", "w") as z:
        z.writestr("../fora.txt", "nada")
    with pytest.raises(ValueError, match="não tem o modelo"):
        material_top.install(tmp_path / "x.zip", tmp_path / "m" / "material_top")
    assert not (tmp_path / "fora.txt").exists()


def mini_reference(root: Path) -> Path:
    for p in SAMPLES:
        for split in ("train", "test"):
            (root / split / p.stem.split("_")[0]).mkdir(parents=True, exist_ok=True)
            shutil.copy(p, root / split / p.stem.split("_")[0] / p.name)
    return root


def test_treinar_ajusta_so_a_camada_final_e_da_para_voltar(top, tmp_path):
    store = CorrectionStore()
    for p, img in zip(SAMPLES, images()):
        store.add(img, (0, 0, img.shape[1], img.shape[0]), None, CATEGORY[p.stem.split("_")[0]])
    original = load_texture_expert().head
    base = (top / "base.bin").read_bytes()
    seen = []
    result = retrain(store, epochs=8, trashnet_dir=mini_reference(tmp_path / "tn"), on_epoch=lambda e, t: seen.append((e, t)))
    assert result.accepted and result.new_corrections_accuracy >= result.old_corrections_accuracy
    assert seen[-1] == (8, 8) and seen == sorted(seen)
    assert (top / "base.bin").read_bytes() == base and not paths.USER_MATERIAL_MODEL.is_relative_to(top)
    assert not load_texture_expert().head.same(original)  # o motor usa a camada nova
    assert can_restore() and restore_previous()
    assert load_texture_expert().head.same(original)
    assert not can_restore() and not restore_previous()


def test_camada_de_outra_base_e_ignorada(top):
    head = load_texture_expert().head
    Head(head.weight + 1, head.bias, head.classes, "outrabase").save(material_top.user_head_path())
    assert load_texture_expert().head.same(head)


class FakeHub:
    """O repositório de modelo do Hugging Face, numa pasta."""

    def __init__(self, root: Path):
        self.root = root

    def __call__(self, token=None):
        return self

    def create_repo(self, *a, **k):
        pass

    def file_exists(self, repo_id, name):
        return (self.root / name).is_file()

    def upload_file(self, path_or_fileobj, path_in_repo, repo_id, commit_message, repo_type=None):
        data = path_or_fileobj if isinstance(path_or_fileobj, bytes) else Path(path_or_fileobj).read_bytes()
        (self.root / path_in_repo).parent.mkdir(parents=True, exist_ok=True)
        (self.root / path_in_repo).write_bytes(data)

    def delete_file(self, name, repo_id, commit_message):
        (self.root / name).unlink()

    def download(self, repo_id, name, token=None, **k):
        from huggingface_hub.errors import EntryNotFoundError

        if not (self.root / name).is_file():
            raise EntryNotFoundError(name)
        return str(self.root / name)


@pytest.fixture
def hub(tmp_path, monkeypatch):
    import huggingface_hub

    hub = FakeHub(tmp_path / "hub")
    monkeypatch.setattr(huggingface_hub, "HfApi", hub)
    monkeypatch.setattr(huggingface_hub, "hf_hub_download", hub.download)
    monkeypatch.setenv("HF_MODEL_REPO", "alguem/verde-modelo")
    return hub


def test_site_passa_do_modelo_antigo_para_o_top_e_volta(top, hub):
    hub.upload_file(b"pesos antigos", "aprovado/material_cls.pt", "", "")
    assert community.approved_model().name == "material_cls.pt"
    community.send_top()
    assert community.approved_model().name == "material_cls.pt"  # enviar não muda o site: falta aprovar
    community.approve()
    assert not (hub.root / "aprovado/material_cls.pt").exists()
    assert (hub.root / "anterior/material_cls.pt").read_bytes() == b"pesos antigos"
    folder = community.approved_model()
    assert folder.is_dir() and len(TopTextureExpert(folder).predict(images())) == len(SAMPLES)

    old = hub.root.parent / "m.pt"
    old.write_bytes(b"outro")
    community.upload_candidate(old, {})
    community.approve()
    assert community.approved_model().read_bytes() == b"outro"
    assert (hub.root / "anterior/cabeca.npz").is_file()


def test_treino_semanal_com_o_top_manda_so_a_camada_final(top, hub, tmp_path, monkeypatch):
    import huggingface_hub
    import src.train

    community.send_top()
    community.approve()
    pending = tmp_path / "correcoes" / "pendentes"
    pending.mkdir(parents=True)
    for i, p in enumerate(SAMPLES):
        category = CATEGORY[p.stem.split("_")[0]]
        shutil.copy(p, pending / f"{i}.jpg")
        (pending / f"{i}.json").write_text(json.dumps(
            {"label": "x", "predicted": category, "correct": category, "session": "a", "probs": {}}), encoding="utf-8")
    monkeypatch.setattr(huggingface_hub, "snapshot_download", lambda *a, **k: str(pending.parent))
    monkeypatch.setattr(src.train, "prepare_trashnet", lambda: mini_reference(tmp_path / "tn"))
    monkeypatch.setenv("HF_DATASET_REPO", "alguem/verde-correcoes")
    report = community.train(tmp_path / "work")
    assert report["aceitas"] == len(SAMPLES) and "recomendado" in report
    sent = json.loads((hub.root / "candidato/relatorio.json").read_text(encoding="utf-8"))
    assert sent["arquivo"] == "cabeca.npz"
    assert Head.load(hub.root / "candidato/cabeca.npz").base_id == Head.load(top / "cabeca.npz").base_id
    assert not (hub.root / "candidato/material_cls.pt").exists()


def test_video_olha_um_objeto_por_quadro(model_path):
    from src.detector import Detection, Detector
    from src.material_classifier import TexturePrediction, shape_vote

    class Slow:
        video_every, video_batch = 30, 1
        sizes: list = []

        def predict(self, crops):
            self.sizes.append(len(crops))
            return [TexturePrediction("glass", 0.9, shape_vote("Vidro", 0.9)) for _ in crops]

    detector = Detector(model_path, material_model=None)
    detector.texture = slow = Slow()
    pairs = [(Detection("bottle", 0.9, (0, 0, 50, 50), "Plástico", 20, probs=shape_vote("Plástico", 0.9)), tid)
             for tid in range(3)]
    for frame in range(1, 6):
        detector._frame = frame
        out = detector._track_textures(np.zeros((60, 60, 3), np.uint8), pairs)
    assert slow.sizes == [1, 1, 1, 0, 0] and all(d.material == "glass" for d, _ in out)
