"""Treino grande do classificador de material: modelo maior, mais fotos e mais épocas, na CPU.

O re-treino do dashboard (``src/corrections.py``) só ajusta as camadas finais do modelo em uso com as suas
correções. Este treina um classificador novo do zero (a partir do ImageNet), para quando você quer que ele acerte
mais em geral, não só nos casos que corrigiu:

- **modelo maior:** ``yolov8s-cls`` (5 M de parâmetros) no lugar do ``yolov8n-cls`` (1,4 M);
- **mais fotos:** TrashNet (2.527 fotos de estúdio, fundo branco) + RealWaste (4.752 fotos de lixo de verdade, num
  aterro: amassado, sujo, com fundo variado; UCI, CC BY 4.0) + as suas correções (cada uma conta 5 vezes);
- **mais épocas**, com parada antecipada se a validação parar de melhorar.

As 9 classes do RealWaste viram as 6 do TrashNet (comida, vegetação, tecido e rejeito → ``trash``), então o modelo
novo funciona no sistema sem mudar mais nada.

No fim, o modelo novo é comparado com o atual no teste do TrashNet, no do RealWaste e nas correções separadas
para validação. Ele só entra em uso se não cair mais de 1 ponto em nenhum deles e melhorar na média; o anterior fica
guardado (botão **Voltar ao modelo anterior** no dashboard).

    python -m src.big_train                          # o treino completo (horas, na CPU)
    python -m src.big_train --continuar              # retoma de onde parou (se o PC desligou no meio)
    python -m src.big_train --epocas 1 --fracao 0.05 --sem-trocar   # teste rápido: só mede, não troca nada

**Modo completo** (``--completo``): junta todas as fontes num modelo só, o ``yolo11s-cls``: TrashNet + TrashBox (o
dataset combinado de ``python -m src.train material``, sem fotos repetidas entre treino e teste), RealWaste,
recortes reais do TACO (``prepare_taco_crops``) e as suas correções. É medido nos quatro testes (TrashNet, TrashBox,
RealWaste e recortes de teste do TACO) e comparado também com o modelo que vem no repositório. ``--peso-taco 3`` faz
cada recorte de treino do TACO contar 3 vezes (ele é o teste mais difícil: objetos reais, sujos, no chão).

O treino fica em ``runs/treino_grande/`` (``results.csv`` mostra a acurácia de cada época).
"""

from __future__ import annotations

import argparse
import json
import random
import shutil
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from src import paths
from src.corrections import REPEAT, CorrectionStore, _category_accuracy, _link, previous_model_path, split_holdout
from src.evaluate import IMAGE_SUFFIXES, REPORTS_DIR, labeled_images
from src.train import DATASETS_DIR, prepare_trashnet, train_classifier

REALWASTE_URL = "https://archive.ics.uci.edu/static/public/908/realwaste.zip"
# Classe do RealWaste → classe do classificador (as do TrashNet)
REALWASTE_CLASSES = {
    "Cardboard": "cardboard",
    "Food Organics": "trash",
    "Glass": "glass",
    "Metal": "metal",
    "Miscellaneous Trash": "trash",
    "Paper": "paper",
    "Plastic": "plastic",
    "Textile Trash": "trash",
    "Vegetation": "trash",
}
WORK_DIR = DATASETS_DIR / "treino_grande"
RUN_NAME = "treino_grande"
# Modo completo: o dataset combinado TrashNet + TrashBox e os recortes do TACO (preparados por src.train)
MATERIAL_DIR = DATASETS_DIR / "material"
TACO_CROPS_DIR = DATASETS_DIR / "taco_recortes"
TACO_CROPS_TEST_DIR = DATASETS_DIR / "taco_recortes_teste"
MAX_DROP = 0.01  # o modelo novo pode cair até 1 ponto num teste, desde que melhore na média


def _realwaste_members(archive: zipfile.ZipFile) -> dict[str, list[str]]:
    """Fotos do zip agrupadas pela classe do RealWaste (a pasta logo acima da foto)."""
    by_class: dict[str, list[str]] = {}
    for name in archive.namelist():
        parts = name.split("/")
        if len(parts) >= 2 and parts[-2] in REALWASTE_CLASSES and Path(parts[-1]).suffix.lower() in IMAGE_SUFFIXES:
            by_class.setdefault(parts[-2], []).append(name)
    return by_class


def prepare_realwaste(
    out_dir: str | Path = DATASETS_DIR / "realwaste",
    zip_path: str | Path | None = None,
    val_fraction: float = 0.15,
    test_fraction: float = 0.15,
    seed: int = 0,
) -> Path:
    """Baixa (ou usa ``zip_path``) o RealWaste e separa treino/validação/teste, já nas classes do TrashNet.

    A separação é feita por classe original (comida e vegetação separadas, mesmo indo as duas para ``trash``), para o
    teste ter de tudo. Não refaz o que já existe."""
    out_dir = Path(out_dir)
    if (out_dir / "test").is_dir():
        return out_dir
    if zip_path is None:
        zip_path = DATASETS_DIR / "realwaste.zip"
        if not zip_path.is_file():
            zip_path.parent.mkdir(parents=True, exist_ok=True)
            print(f"Baixando o RealWaste de {REALWASTE_URL}…")
            urllib.request.urlretrieve(REALWASTE_URL, zip_path)

    with zipfile.ZipFile(zip_path) as outer:
        by_class = _realwaste_members(outer)
        inner = [n for n in outer.namelist() if n.lower().endswith(".zip")]
        if not by_class and inner:  # a UCI às vezes embrulha o dataset num segundo zip
            nested = Path(zip_path).with_name("realwaste_interno.zip")
            nested.write_bytes(outer.read(inner[0]))
            return prepare_realwaste(out_dir, nested, val_fraction, test_fraction, seed)
        if not by_class:
            raise ValueError(f"Nenhuma foto do RealWaste encontrada em {zip_path}")

        rng = random.Random(seed)
        for source_cls, names in sorted(by_class.items()):
            names = sorted(names)
            rng.shuffle(names)
            n_test, n_val = round(len(names) * test_fraction), round(len(names) * val_fraction)
            splits = {"test": names[:n_test], "val": names[n_test : n_test + n_val], "train": names[n_test + n_val :]}
            prefix = "rw_" + source_cls.lower().replace(" ", "_")
            for split, members in splits.items():
                dest = out_dir / split / REALWASTE_CLASSES[source_cls]
                dest.mkdir(parents=True, exist_ok=True)
                for member in members:
                    (dest / f"{prefix}_{Path(member).name}").write_bytes(outer.read(member))
    return out_dir


def build_dataset(work: Path, sources: list[Path], train_items: list, holdout: list,
                  repeats: dict[str, int] | None = None) -> Path:
    """Junta os datasets (hard links, sem ocupar espaço) e as correções numa pasta no formato do ``yolo classify``.
    ``repeats``: quantas vezes cada foto de treino de uma fonte conta (pelo nome da pasta, ex.: ``{"taco_recortes": 3}``);
    a validação não muda, para a escolha do melhor checkpoint continuar justa."""
    shutil.rmtree(work, ignore_errors=True)
    for source in sources:
        for split in ("train", "val"):
            copies = max(1, (repeats or {}).get(source.name, 1)) if split == "train" else 1
            for img, cls in labeled_images(source / split):
                _link(img, work / split / cls / f"{source.name}_{img.name}")
                for k in range(1, copies):
                    _link(img, work / split / cls / f"{source.name}_r{k}_{img.name}")
    for img, cls in train_items:
        for k in range(REPEAT):
            _link(img, work / "train" / cls / f"correcao_{k}_{img.name}")
    for img, cls in holdout:
        _link(img, work / "val" / cls / f"correcao_{img.name}")
    return work


def compare(old: Path, new: Path, tests: dict[str, list], others: dict[str, Path] | None = None) -> tuple[bool, str, dict]:
    """Acerto por categoria do modelo atual e do novo em cada teste, e se o novo deve entrar em uso. ``others``:
    outros modelos medidos só para comparação (ex.: o do repositório), que não entram na decisão."""
    scores = {name: {"atual": _category_accuracy(old, items), "novo": _category_accuracy(new, items),
                     **{k: _category_accuracy(p, items) for k, p in (others or {}).items()}}
              for name, items in tests.items() if items}
    drops = [name for name, s in scores.items() if s["novo"] < s["atual"] - MAX_DROP]
    mean_old = sum(s["atual"] for s in scores.values()) / len(scores)
    mean_new = sum(s["novo"] for s in scores.values()) / len(scores)
    if drops:
        return False, f"O modelo novo piorou em: {', '.join(drops)}. O atual foi mantido.", scores
    if mean_new <= mean_old:
        return False, "O modelo novo não acertou mais que o atual na média. O atual foi mantido.", scores
    return True, f"Modelo novo em uso: média de {mean_old:.1%} para {mean_new:.1%}.", scores


def run(
    epochs: int = 40,
    base: str | Path = paths.MODELS_DIR / "yolov8s-cls.pt",
    batch: int = 32,
    patience: int = 10,
    fraction: float = 1.0,
    use_realwaste: bool = True,
    resume: bool = False,
    swap: bool = True,
    complete: bool = False,
    device: str | int | None = None,
    reference: Path | None = None,
    name: str = RUN_NAME,
    taco_repeat: int = 1,
    compare_with: dict[str, Path] | None = None,
    **train_args,
) -> dict:
    """``device``: None usa a GPU se houver (Kaggle, Colab), senão a CPU. ``reference``: o modelo com que o novo é
    comparado (padrão: o que está em uso neste computador). ``taco_repeat``: no modo completo, quantas vezes cada
    recorte de treino do TACO conta. ``compare_with``: outros modelos medidos só para mostrar, sem entrar na decisão
    (ex.: ``{"em_uso": Path(...)}``). ``name``: a pasta do treino em ``runs/``, onde ficam os
    checkpoints (``resume`` continua dela, mesmo que a pasta das fotos tenha sumido, como num Colab que desconectou).
    ``train_args``: outros ajustes do treino da Ultralytics, que valem sobre os daqui (ex.: ``time=3`` para caber em 3
    horas, ``flipud=0.5``, ``lr0=0.0002``)."""
    if device is None:
        import torch

        device = 0 if torch.cuda.is_available() else "cpu"
    trashnet = prepare_trashnet()
    if complete:
        missing = [d for d in (MATERIAL_DIR / "info.json", TACO_CROPS_DIR / "train", TACO_CROPS_TEST_DIR / "test")
                   if not d.exists()]
        if missing:
            raise SystemExit(f"Faltam os dados do modo completo ({', '.join(map(str, missing))}). Prepare com "
                             "src.train: prepare_material_dataset, prepare_taco_scenes e prepare_taco_crops.")
        sources = [MATERIAL_DIR, TACO_CROPS_DIR]  # o combinado já traz o TrashNet
    else:
        sources = [trashnet]
    realwaste = prepare_realwaste() if use_realwaste else None
    if realwaste:
        sources.append(realwaste)
    train_items, holdout = split_holdout(CorrectionStore().items())
    repeats = {TACO_CROPS_DIR.name: taco_repeat} if complete and taco_repeat > 1 else None

    last = paths.ROOT / "runs" / name / "weights" / "last.pt"
    output = WORK_DIR.parent / "candidato_grande.pt"
    if resume and last.is_file():
        import torch
        from ultralytics import YOLO

        build_dataset(WORK_DIR, sources, train_items, holdout, repeats)  # o checkpoint aponta para esta pasta
        best = last.with_name("best.pt")
        ckpt = torch.load(last, map_location="cpu", weights_only=False)
        # época -1: o treino já terminou; a última época salva: só faltou fechar (nada mais a treinar)
        if 0 <= ckpt.get("epoch", -1) < (ckpt.get("train_args") or {}).get("epochs", 0) - 1:
            model = YOLO(str(last))
            model.train(resume=True)
            best = Path(model.trainer.best)
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(best if best.is_file() else last, output)
        candidate = output
    else:
        work = build_dataset(WORK_DIR, sources, train_items, holdout, repeats)
        options = {"optimizer": "AdamW", "lr0": 0.001, "cos_lr": True, "patience": patience, "dropout": 0.1,
                   "fraction": fraction, **train_args}
        candidate = train_classifier(work, base, epochs=epochs, imgsz=224, batch=batch, device=device, output=output,
                                     name=name, **options)

    tests = {"TrashNet": labeled_images(trashnet / "test")}
    if complete:
        tests["TrashBox"] = labeled_images(MATERIAL_DIR / "test_trashbox")
    if realwaste:
        tests["RealWaste"] = labeled_images(realwaste / "test")
    if complete:
        tests["TACO"] = labeled_images(TACO_CROPS_TEST_DIR / "test")
    tests["correções"] = holdout
    current = Path(reference) if reference else paths.active_material_model()
    others = {"repositorio": paths.MATERIAL_MODEL} if current != paths.MATERIAL_MODEL else {}
    others.update({k: Path(p) for k, p in (compare_with or {}).items() if Path(p) != current})
    accepted, message, scores = compare(current, candidate, tests, others or None)
    if accepted and swap:
        paths.USER_MATERIAL_MODEL.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(current, previous_model_path())
        shutil.copyfile(candidate, paths.USER_MATERIAL_MODEL)
    elif accepted:
        message = "O modelo novo seria aceito, mas --sem-trocar manteve o atual."

    result = {
        "ts": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "tipo": "treino_completo" if complete else "treino_grande",
        "accepted": accepted and swap,
        "recommended": accepted,
        "message": message,
        "candidate": str(candidate),
        "base": Path(base).name,
        "run": name,
        "train_args": {k: v for k, v in train_args.items() if isinstance(v, (int, float, str, bool))},
        "epochs": epochs,
        "fraction": fraction,
        "taco_repeat": taco_repeat if repeats else 1,
        "datasets": [s.name for s in sources],
        "corrections_used": len(train_items),
        "corrections_holdout": len(holdout),
        "scores": {k: {m: round(v, 4) for m, v in s.items()} for k, s in scores.items()},
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "treino_grande.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    log = paths.STORAGE_DIR / "retreinos.jsonl"
    log.parent.mkdir(parents=True, exist_ok=True)
    with open(log, "a", encoding="utf-8") as f:
        f.write(json.dumps(result, ensure_ascii=False) + "\n")
    return result


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--epocas", type=int, default=40)
    parser.add_argument("--base", default=str(paths.MODELS_DIR / "yolov8s-cls.pt"),
                        help="peso inicial (yolov8n-cls.pt: mais rápido; yolov8m-cls.pt: maior e bem mais lento)")
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--paciencia", type=int, default=10, help="para se a validação não melhorar em N épocas")
    parser.add_argument("--fracao", type=float, default=1.0, help="usa só essa fração das fotos de treino (teste rápido)")
    parser.add_argument("--sem-realwaste", action="store_true", help="treina só com o TrashNet e as correções")
    parser.add_argument("--continuar", action="store_true", help="retoma o último treino interrompido")
    parser.add_argument("--sem-trocar", action="store_true", help="só mede: não troca o modelo em uso")
    parser.add_argument("--completo", action="store_true",
                        help="todas as fontes (TrashNet + TrashBox, RealWaste, TACO, correções) no yolo11s-cls")
    parser.add_argument("--peso-taco", type=int, default=1,
                        help="no modo completo, quantas vezes cada recorte de treino do TACO conta")
    args = parser.parse_args(argv)
    if args.completo and args.base == parser.get_default("base"):
        args.base = str(paths.MODELS_DIR / "yolo11s-cls.pt")

    result = run(args.epocas, args.base, args.batch, args.paciencia, args.fracao, not args.sem_realwaste,
                 args.continuar, not args.sem_trocar, args.completo, taco_repeat=args.peso_taco)
    for name, s in result["scores"].items():
        repo = f"   (repositório {s['repositorio']:.1%})" if "repositorio" in s else ""
        print(f"{name:10} atual {s['atual']:.1%}  →  novo {s['novo']:.1%}{repo}")
    print(result["message"])


if __name__ == "__main__":
    main()
