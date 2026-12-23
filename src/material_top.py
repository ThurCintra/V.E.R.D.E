"""O classificador de material "top" (DINOv2-base), treinado no Colab por ``notebooks/treinar_top_colab.ipynb``.

Ele não é um ``.pt`` do YOLO, e sim uma pasta, ``models/material_top/``, com duas partes:

- ``base.xml`` + ``base.bin``: a parte grande (173 MB), que transforma a foto em 1.536 números. Roda no OpenVINO.
- ``cabeca.npz``: a camada final (uns 40 KB), que transforma esses números em material. É só ela que o botão
  *Treinar agora* e o treino semanal do site ajustam: rápido na CPU, e o modelo não esquece o resto.

**Para instalar**, basta pôr o ``material_top.zip`` do Colab em ``models/`` e abrir o V.E.R.D.E.: na primeira vez ele
é convertido para esse formato (precisa do ``transformers``). Ou, pelo terminal::

    python -m src.material_top instalar C:/caminho/material_top.zip
    python -m src.material_top empacotar     # models/verde_top.zip, já convertido (não precisa do transformers)

``WASTE_MATERIAL_TOP=0`` volta ao classificador antigo (``material_cls.pt``), que continua no projeto.
"""

from __future__ import annotations

import argparse
import hashlib
import logging
import os
import shutil
import sys
import tempfile
import threading
import zipfile
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from src import paths
from src.material_classifier import TexturePrediction, to_categories

log = logging.getLogger(__name__)

SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
BASE, HEAD = "base.xml", "cabeca.npz"
FILES = (BASE, "base.bin", HEAD)
COLAB_FILES = ("config.json", "model.safetensors")
_install_lock = threading.Lock()


# ---------------------------------------------------------------- camada final
@dataclass
class Head:
    weight: np.ndarray  # classes x características
    bias: np.ndarray
    classes: list[str]
    base_id: str  # de qual base ela é: uma camada final só serve para a base com que foi treinada

    def probs(self, features: np.ndarray) -> np.ndarray:
        z = features @ self.weight.T + self.bias
        z = np.exp(z - z.max(1, keepdims=True))
        return z / z.sum(1, keepdims=True)

    def save(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".parte")
        with open(tmp, "wb") as f:
            np.savez(f, weight=self.weight.astype(np.float32), bias=self.bias.astype(np.float32),
                     classes=np.array(self.classes), base_id=np.array(self.base_id))
        tmp.replace(path)
        return path

    @classmethod
    def load(cls, path: Path) -> "Head":
        with np.load(path, allow_pickle=False) as d:  # sem pickle: o arquivo pode ter vindo da internet
            return cls(d["weight"], d["bias"], [str(c) for c in d["classes"]], str(d["base_id"]))

    def same(self, other: "Head") -> bool:
        return (self.base_id == other.base_id and np.array_equal(self.weight, other.weight)
                and np.array_equal(self.bias, other.bias))


def user_head_path() -> Path:
    """A camada final ajustada com as correções do usuário (fora do Git)."""
    return paths.STORAGE_DIR / "material_top_cabeca.npz"


def previous_head_path() -> Path:
    return paths.STORAGE_DIR / "material_top_cabeca.anterior.npz"


def active_head(folder: Path) -> Head:
    """A camada final em uso: a ajustada pelo usuário, se for desta mesma base; senão a que veio com o modelo."""
    original = Head.load(folder / HEAD)
    if folder == paths.MATERIAL_TOP and user_head_path().is_file():
        try:
            mine = Head.load(user_head_path())
            if mine.base_id == original.base_id:
                return mine
            log.warning("As correções foram treinadas com outro modelo; usando a camada final original")
        except Exception as err:
            log.warning("Camada final do usuário ilegível (%s); usando a original", err)
    return original


# ---------------------------------------------------------------- especialista
def pixels(crops_bgr: list[np.ndarray]) -> np.ndarray:
    """O mesmo preparo do treino: a imagem inteira em 224 x 224 (sem corte), bilinear com suavização."""
    from PIL import Image

    out = np.empty((len(crops_bgr), 3, SIZE, SIZE), np.float32)
    for i, c in enumerate(crops_bgr):
        rgb = Image.fromarray(np.ascontiguousarray(c[:, :, ::-1])).resize((SIZE, SIZE), Image.Resampling.BILINEAR)
        out[i] = ((np.asarray(rgb, np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)
    return out


class TopTextureExpert:
    """O classificador top, com a mesma interface dos outros especialistas de textura."""

    name = "top"
    model_id = "material_top"  # o nome mostrado: no site, a pasta tem o nome da base
    # É ~10x mais lento que o antigo na CPU. No vídeo, olha cada objeto menos vezes e um por quadro: não trava a imagem
    video_every, video_batch = 30, 1

    def __init__(self, folder: str | Path | None = None, head: Head | None = None):
        import openvino as ov

        self.model_path = Path(folder or paths.MATERIAL_TOP)
        self.head = head or active_head(self.model_path)
        self._model = ov.Core().compile_model(
            str(self.model_path / BASE), "CPU",
            config={"INFERENCE_PRECISION_HINT": ov.Type.f32, "PERFORMANCE_HINT": "LATENCY"})
        self._lock = threading.Lock()  # usado pela análise e pelo Deep Scan (outra thread) ao mesmo tempo

    def features(self, crops: list[np.ndarray], batch: int = 8) -> np.ndarray:
        parts = []
        for k in range(0, len(crops), batch):
            x = pixels(crops[k:k + batch])
            with self._lock:
                parts.append(self._model(x)[0].copy())
        return np.concatenate(parts) if parts else np.empty((0, self.head.weight.shape[1]), np.float32)

    def predict(self, crops: list[np.ndarray]) -> list[TexturePrediction]:
        crops = [c for c in crops if c is not None and c.size]
        if not crops:
            return []
        out = []
        for row in self.head.probs(self.features(crops)):
            best = int(row.argmax())
            by_class = {c: float(p) for c, p in zip(self.head.classes, row)}
            out.append(TexturePrediction(self.head.classes[best], float(row[best]), to_categories(by_class)))
        return out


# ---------------------------------------------------------------- instalação
def installed(folder: Path | None = None) -> bool:
    folder = folder or paths.MATERIAL_TOP
    return all((folder / f).is_file() for f in FILES)


def convert(source: Path, dest: Path) -> Path:
    """Converte a pasta do Colab (``config.json`` + ``model.safetensors``) para base + camada final em ``dest``."""
    import openvino as ov
    import torch
    from transformers import AutoModelForImageClassification

    model = AutoModelForImageClassification.from_pretrained(source, local_files_only=True).eval().float()
    if model.config.model_type != "dinov2":
        raise ValueError(f"Esperava um DINOv2 em {source}, e o modelo é {model.config.model_type}")

    class Base(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.net = model.dinov2

        def forward(self, x):
            h = self.net(x).last_hidden_state
            return torch.cat([h[:, 0], h[:, 1:].mean(1)], 1)

    x = torch.rand(2, 3, SIZE, SIZE)
    with torch.no_grad():
        ir = ov.convert_model(Base(), example_input=x, input=[-1, 3, SIZE, SIZE])
        expected = model(pixel_values=x).logits.softmax(-1).numpy()
    dest.mkdir(parents=True, exist_ok=True)
    ov.save_model(ir, str(dest / BASE), compress_to_fp16=True)
    digest = hashlib.sha256((source / "model.safetensors").read_bytes()).hexdigest()[:16]
    labels = [model.config.id2label[i] for i in range(model.config.num_labels)]
    head = Head(model.classifier.weight.detach().numpy(), model.classifier.bias.detach().numpy(), labels, digest)
    head.save(dest / HEAD)
    got = head.probs(TopTextureExpert(dest, head)._model(x.numpy())[0])
    if np.abs(got - expected).max() > 0.01:
        raise RuntimeError("O modelo convertido não responde igual ao original")
    return dest


def _extract(archive: Path, dest: Path) -> Path:
    """Tira do zip só os arquivos do modelo, pelo nome (nenhum caminho de dentro do zip é usado)."""
    wanted = {*FILES, *COLAB_FILES, "preprocessor_config.json"}
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        for info in z.infolist():
            name = Path(info.filename).name
            if name in wanted and not info.is_dir():
                with z.open(info) as a, open(dest / name, "wb") as b:
                    shutil.copyfileobj(a, b)
    return dest


def install(source: Path, folder: Path | None = None) -> Path:
    """Instala o zip (ou a pasta) do Colab, ou um pacote já convertido. Só troca o que está em uso se der certo."""
    folder = folder or paths.MATERIAL_TOP
    folder.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix=".material_top_") as tmp:
        origin = _extract(source, Path(tmp) / "zip") if source.is_file() else source
        ready = Path(tmp) / "pronto"
        if installed(origin):
            ready.mkdir()
            for f in FILES:
                shutil.copy2(origin / f, ready / f)
        elif all((origin / f).is_file() for f in COLAB_FILES):
            convert(origin, ready)
        else:
            raise ValueError(f"{source} não tem o modelo: esperava {' e '.join(COLAB_FILES)}")
        folder.mkdir(exist_ok=True)
        for f in FILES:
            (ready / f).replace(folder / f)
    return folder


def prepare() -> Path | None:
    """A pasta do classificador top pronta para uso, ou None se ele não estiver no computador (ou desligado).

    Se só houver o ``material_top.zip`` ou a pasta do Colab em ``models/``, instala na hora. Um zip mais novo que o
    modelo instalado também é instalado: é assim que se troca por um treino novo."""
    if os.environ.get("WASTE_MATERIAL_TOP", "1").lower() in ("0", "off", "none"):
        return None
    folder = paths.MATERIAL_TOP
    archive = folder.with_name(folder.name + ".zip")
    with _install_lock:
        ready = installed(folder)
        source = None
        if archive.is_file() and (not ready or archive.stat().st_mtime > (folder / HEAD).stat().st_mtime):
            source = archive
        elif not ready and all((folder / f).is_file() for f in COLAB_FILES):
            source = folder
        if source is not None:
            try:
                print(f"Preparando o classificador novo ({source.name}): só na primeira vez, menos de um minuto…")
                install(source, folder)
                os.utime(folder / HEAD)
                ready = True
            except Exception as err:
                log.warning("Não deu para instalar %s (%s). Se faltar o transformers: iniciar extras", source, err)
    return folder if ready else None


def pack(dest: Path | None = None) -> Path:
    """Um zip do modelo já convertido, para outro computador ou servidor (não precisa do ``transformers``)."""
    folder = prepare()
    if folder is None:
        raise SystemExit("O classificador top não está instalado em models/.")
    dest = dest or paths.MODELS_DIR / "verde_top.zip"
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_STORED) as z:
        for f in FILES:
            z.write(folder / f, f"material_top/{f}")
    return dest


# ---------------------------------------------------------------- ajuste da camada final
def fit_head(head: Head, features: np.ndarray, labels: list[str], weights: np.ndarray, pull: float = 1.0) -> Head:
    """Ajusta a camada final aos exemplos, presa à atual: ``pull`` é o custo de se afastar dela, o que evita trocar
    tudo o que o modelo sabe por meia dúzia de correções.

    O 1 foi medido com o modelo real e 15 erros dele em lixo real (TACO): aprende metade deles, e o acerto nos 640
    recortes de teste do TACO vai de 84,1% para 82,5% (com metade erros e metade confirmações, 83,5%). Com 0,1, decorava
    os 15 mas caía para 76,6%; com 10, aprendia 1. O teste do TrashNet quase não muda em nenhum caso: ele sozinho não
    avisaria dessa perda."""
    import torch
    import torch.nn.functional as F

    x = torch.tensor(features, dtype=torch.float64)
    y = torch.tensor([head.classes.index(c) for c in labels])
    w = torch.tensor(weights / weights.sum(), dtype=torch.float64)
    w0, b0 = torch.tensor(head.weight, dtype=torch.float64), torch.tensor(head.bias, dtype=torch.float64)
    dw, db = torch.zeros_like(w0, requires_grad=True), torch.zeros_like(b0, requires_grad=True)
    optim = torch.optim.LBFGS([dw, db], max_iter=200, line_search_fn="strong_wolfe")

    def loss():
        optim.zero_grad()
        ce = F.cross_entropy(x @ (w0 + dw).T + b0 + db, y, reduction="none", label_smoothing=0.05)
        total = (w * ce).sum() + pull * ((dw ** 2).sum() + (db ** 2).sum())
        total.backward()
        return total

    optim.step(loss)
    return Head((w0 + dw).detach().numpy().astype(np.float32), (b0 + db).detach().numpy().astype(np.float32),
                head.classes, head.base_id)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="what", required=True)
    ins = sub.add_parser("instalar", help="instala o material_top.zip do Colab")
    ins.add_argument("arquivo", type=Path)
    sub.add_parser("empacotar", help="gera models/verde_top.zip, já convertido")
    args = parser.parse_args(argv)
    if args.what == "instalar":
        print(f"Instalado em {install(args.arquivo)}")
    else:
        print(f"Gravado {pack()}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
