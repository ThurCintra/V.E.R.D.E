"""Correções do usuário e re-treino do classificador de material com elas.

Quando o sistema erra (ou acerta) um objeto, o dashboard guarda o recorte com a categoria certa em
``storage/corrections/<classe>/``. O re-treino ajusta o classificador em uso com fotos de referência + essas
correções (repetidas, para pesarem) e só troca o modelo se o novo não piorar nos testes de referência nem nas
correções separadas para validação. O modelo anterior fica guardado para voltar atrás.

As fotos de referência são uma amostra do dataset combinado TrashNet + TrashBox (``datasets/material``), se ele
existir no computador, ou o TrashNet. Revisar também as fotos variadas do TrashBox evita que o modelo "esqueça"
o que aprendeu com elas.
"""

from __future__ import annotations

import json
import os
import shutil
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np

from src import paths
from src.material import crop
from src.recycling import CATEGORIES

# Categoria da coleta → classe do classificador (papelão e papel viram "Papel" do mesmo jeito)
CLASS_FOR_CATEGORY = {
    "Plástico": "plastic",
    "Papel": "paper",
    "Metal": "metal",
    "Vidro": "glass",
    "Orgânico/Rejeito": "trash",
}
NOT_WASTE = "Não é resíduo"
NOT_WASTE_DIR = "nao_residuo"  # guardado para um futuro treino do detector; o classificador não usa
OPTIONS = list(CATEGORIES) + [NOT_WASTE]

REPEAT = 5  # cada correção entra 5 vezes no treino: são poucas perto das ~1.800 fotos de referência
MAX_TEST_DROP = 0.02  # tolera até 2 pontos de queda em cada teste de referência em troca de acertar as correções
REPLAY_PER_CLASS = {"train": 300, "val": 60}  # amostra do dataset combinado: o re-treino continua em minutos
MIN_CORRECTIONS = 5


class CorrectionStore:
    def __init__(self, directory: str | Path | None = None):
        self.directory = Path(directory or paths.CORRECTIONS_DIR)

    def add(
        self,
        image: np.ndarray,
        box: tuple[float, float, float, float],
        predicted: str | None,
        correct: str,
        label: str = "",
        source: str = "dashboard",
    ) -> Path:
        """Guarda o recorte do objeto com a categoria certa. Devolve o arquivo salvo."""
        if correct not in OPTIONS:
            raise ValueError(f"Categoria desconhecida: {correct}")
        folder = CLASS_FOR_CATEGORY.get(correct, NOT_WASTE_DIR)
        dest = self.directory / folder
        dest.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc)
        path = dest / f"{stamp:%Y%m%d-%H%M%S-%f}.jpg"
        cv2.imwrite(str(path), crop(image, box))
        with open(self.directory / "log.jsonl", "a", encoding="utf-8") as log:
            log.write(
                json.dumps(
                    {
                        "ts": stamp.isoformat(timespec="seconds"),
                        "file": str(path.relative_to(self.directory)),
                        "label": label,
                        "predicted": predicted,
                        "correct": correct,
                        "source": source,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )
        return path

    def remove(self, path: str | Path) -> None:
        """Desfaz uma correção (o usuário mudou de ideia): apaga o recorte e registra no log."""
        path = Path(path)
        path.unlink(missing_ok=True)
        with open(self.directory / "log.jsonl", "a", encoding="utf-8") as log:
            log.write(json.dumps({"removed": str(path.relative_to(self.directory))}) + "\n")

    def _entries(self) -> list[dict]:
        """As correções em vigor, na ordem (sem as desfeitas)."""
        log = self.directory / "log.jsonl"
        if not log.is_file():
            return []
        entries: dict[str, dict] = {}
        for line in log.read_text(encoding="utf-8").splitlines():
            entry = json.loads(line)
            if "removed" in entry:
                entries.pop(entry["removed"], None)
            else:
                entries[entry["file"]] = entry
        return list(entries.values())

    def items(self) -> list[tuple[Path, str]]:
        """(recorte, classe do classificador) de todas as correções úteis para o treino."""
        if not self.directory.is_dir():
            return []
        classes = set(CLASS_FOR_CATEGORY.values())
        return sorted(
            (img, folder.name)
            for folder in self.directory.iterdir()
            if folder.is_dir() and folder.name in classes
            for img in folder.glob("*.jpg")
        )

    def summary(self) -> dict:
        """Quantas correções há por categoria, e quantas eram erros do sistema (e não confirmações)."""
        per_category = {name: 0 for name in OPTIONS}
        errors = 0
        for entry in self._entries():
            per_category[entry["correct"]] = per_category.get(entry["correct"], 0) + 1
            errors += entry["predicted"] != entry["correct"]
        return {"total": sum(per_category.values()), "errors": errors, "per_category": per_category}


@dataclass
class RetrainResult:
    accepted: bool
    message: str
    old_test_accuracy: float
    new_test_accuracy: float
    old_corrections_accuracy: float | None
    new_corrections_accuracy: float | None
    corrections_used: int
    corrections_holdout: int


def _link(src: Path, dest: Path) -> None:
    """Põe ``src`` em ``dest`` sem ocupar espaço (hard link) ou, se não der, copiando."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        if os.path.samefile(src, dest):
            return  # já é o mesmo arquivo (sobra de um treino anterior): aproveita
        dest.unlink()
    try:
        os.link(src, dest)
    except OSError:  # outro disco, ou sistema de arquivos sem hard link
        shutil.copyfile(src, dest)


def _fresh_work_dir(root: Path) -> Path:
    """Uma pasta nova por treino. No Windows, um arquivo aberto (pelo dashboard, pelo antivírus) não pode ser
    apagado: reaproveitar a mesma pasta fazia o 2º treino tropeçar nas sobras do 1º. As antigas são apagadas
    quando possível; se alguma estiver presa, fica para a próxima."""
    if root.is_dir():
        for old in root.iterdir():
            if old.is_dir():
                shutil.rmtree(old, ignore_errors=True)
            else:
                old.unlink(missing_ok=True)
    work = root / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    work.mkdir(parents=True)
    return work


def _category_accuracy(model_path: Path, items: list[tuple[Path, str]]) -> float | None:
    from src.material import MaterialClassifier
    from src.recycling import category_from_name

    if not items:
        return None
    classifier = MaterialClassifier(model_path)
    hits = 0
    for start in range(0, len(items), 32):
        batch = items[start : start + 32]
        preds = classifier.classify([cv2.imread(str(p)) for p, _ in batch])
        hits += sum(pred.category == category_from_name(cls).name for pred, (_, cls) in zip(preds, batch))
    return hits / len(items)


def split_holdout(items: list[tuple[Path, str]]) -> tuple[list, list]:
    """1 em cada 5 correções fica de fora do treino para conferir se o modelo novo aprendeu (com 10 ou mais)."""
    if len(items) < 10:
        return items, []
    return [x for i, x in enumerate(items) if i % 5], [x for i, x in enumerate(items) if i % 5 == 0]


def _reference(trashnet_dir: str | Path | None) -> tuple[Path, list[Path], bool]:
    """(pasta com train/ e val/, testes que o modelo novo não pode piorar, se é o dataset combinado)."""
    from src.train import DATASETS_DIR, prepare_trashnet

    if trashnet_dir:
        return Path(trashnet_dir), [Path(trashnet_dir) / "test"], False
    mix = DATASETS_DIR / "material"
    if (mix / "info.json").is_file() and (mix / "test_trashbox").is_dir():
        return mix, [mix / "test_trashnet", mix / "test_trashbox"], True
    trashnet = prepare_trashnet()
    return trashnet, [trashnet / "test"], False


def _sample(items: list[tuple[Path, str]], per_class: int, seed: int = 0) -> list[tuple[Path, str]]:
    import random

    rng, out = random.Random(seed), []
    for cls in sorted({c for _, c in items}):
        of_class = [x for x in items if x[1] == cls]
        out += rng.sample(of_class, min(per_class, len(of_class)))
    return out


def retrain(
    store: CorrectionStore | None = None,
    epochs: int = 8,
    trashnet_dir: str | Path | None = None,
    on_epoch=None,
    imgsz: int = 224,
    work_dir: str | Path | None = None,
    lr0: float = 0.0001,
    freeze: int | None = 8,
    **train_overrides,
) -> RetrainResult:
    """Ajusta o classificador em uso com as fotos de referência + as correções e troca o modelo só se não piorar.

    ``freeze=8`` congela as camadas de base (texturas e formas) e ajusta só as finais (a decisão do material).
    Sem isso, o modelo aprendia as correções mas "esquecia" parte do resto: com 14 correções de uma foto de
    pilha de lixo, o acerto no teste do TrashNet caía de 95,3% para 92,9%; congelado, foi para 95,8%.

    ``lr0=0.0001``: o classificador atual sai do treino com uma taxa bem baixa. Com 15 correções de fotos que ele
    errava, 0.0005 aprendia 12 delas mas derrubava o teste do TrashNet de 92,4% para 87,1% (e era recusado);
    0.0001 aprendeu 10 e subiu o teste para 92,9%.

    Com o classificador top instalado, só a camada final dele é ajustada (``_retrain_top``) e as opções de treino do
    YOLO não valem.
    """
    from src import material_top
    from src.evaluate import labeled_images
    from src.train import DATASETS_DIR, train_classifier

    store = store or CorrectionStore()
    items = store.items()
    if len(items) < MIN_CORRECTIONS:
        raise ValueError(f"Faça pelo menos {MIN_CORRECTIONS} correções antes de treinar (há {len(items)}).")
    top = material_top.prepare()
    if top is not None:
        return _retrain_top(top, items, trashnet_dir, epochs, on_epoch)
    reference, test_dirs, combined = _reference(trashnet_dir)
    train_items, holdout = split_holdout(items)

    work = _fresh_work_dir(Path(work_dir) if work_dir else DATASETS_DIR / "retreino")
    for split in ("train", "val"):
        base_items = labeled_images(reference / split)
        if combined:
            base_items = _sample(base_items, REPLAY_PER_CLASS[split])
        for img, cls in base_items:
            _link(img, work / split / cls / img.name)
    for img, cls in train_items:
        for k in range(REPEAT):
            _link(img, work / "train" / cls / f"correcao_{k}_{img.name}")
    for img, cls in holdout:
        _link(img, work / "val" / cls / f"correcao_{img.name}")

    base = paths.active_material_model()
    candidate = work / "candidato.pt"
    train_classifier(
        work, base, epochs=epochs, imgsz=imgsz, device="cpu", output=candidate, name="retreino",
        project_dir=work / "runs",
        optimizer="AdamW", lr0=lr0, freeze=freeze, warmup_epochs=0, patience=epochs, plots=False, on_epoch=on_epoch,
        **train_overrides,
    )

    # O primeiro teste é o do TrashNet (o número mostrado no dashboard); com o dataset combinado, o do TrashBox
    # também não pode piorar
    tests = [labeled_images(d) for d in test_dirs]
    old_tests = [_category_accuracy(base, t) for t in tests]
    new_tests = [_category_accuracy(candidate, t) for t in tests]
    old_test, new_test = old_tests[0], new_tests[0]
    check = holdout or items  # sem validação separada, mostra pelo menos o acerto nas próprias correções
    old_corr, new_corr = _category_accuracy(base, check), _category_accuracy(candidate, check)

    accepted, message = _decide(old_tests, new_tests, old_corr, new_corr, bool(holdout))
    if accepted:
        user_model = paths.USER_MATERIAL_MODEL
        user_model.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(base, previous_model_path())
        shutil.copyfile(candidate, user_model)

    return _record(accepted, message, old_test, new_test, old_corr, new_corr, len(items), len(holdout))


def _decide(old_tests, new_tests, old_corr, new_corr, has_holdout: bool) -> tuple[bool, str]:
    if any(new < old - MAX_TEST_DROP for old, new in zip(old_tests, new_tests)):
        return False, "O modelo novo piorou nas fotos de referência; o atual foi mantido."
    if has_holdout and new_corr < old_corr:
        return False, "O modelo novo não acertou mais as suas correções; o atual foi mantido."
    return True, "Modelo atualizado com as suas correções."


def _record(accepted, message, old_test, new_test, old_corr, new_corr, used: int, held: int) -> RetrainResult:
    result = RetrainResult(
        accepted, message, round(old_test, 4), round(new_test, 4),
        None if old_corr is None else round(old_corr, 4), None if new_corr is None else round(new_corr, 4),
        used, held,
    )
    log = paths.STORAGE_DIR / "retreinos.jsonl"
    log.parent.mkdir(parents=True, exist_ok=True)
    with open(log, "a", encoding="utf-8") as f:
        f.write(json.dumps({"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), **asdict(result)}) + "\n")
    return result


# ---------------------------------------------------------------- classificador top (só a camada final)
TOP_REPLAY_PER_CLASS = 60  # fotos de referência por classe: a camada final fica presa à atual e precisa de poucas


def head_accuracy(head, features: np.ndarray, classes: list[str]) -> float | None:
    """Acerto da lixeira (não da classe: papel e papelão são a mesma) de uma camada final."""
    from src.material_classifier import to_categories, top
    from src.recycling import category_from_name

    if not classes:
        return None
    hits = sum(top(to_categories(dict(zip(head.classes, map(float, row)))))[0] == category_from_name(cls).name
               for row, cls in zip(head.probs(features), classes))
    return hits / len(classes)


def fit_with_corrections(expert, reference: list, corrections: list, tests: list[list], check: list, progress=None):
    """Ajusta a camada final de ``expert`` com fotos de referência + correções (cada uma também espelhada, e pesando
    ``REPEAT`` vezes) e mede antes e depois. Todas as listas são de (foto, classe). Devolve
    (camada nova, acertos antes nos testes, depois, acerto antes nas correções de ``check``, depois)."""
    from src.material_top import fit_head

    groups = [reference, corrections, *tests, check]
    total, done = sum(map(len, groups)), 0

    def features(items, mirror=False):
        nonlocal done
        parts = []
        for k in range(0, len(items), 8):
            images = [cv2.imread(str(p)) for p, _ in items[k:k + 8]]
            parts.append(expert.features([cv2.flip(i, 1) for i in images] if mirror else images))
            if not mirror:
                done += len(images)
                if progress:
                    progress(done / total)
        return np.concatenate(parts) if parts else expert.features([])

    classes = [[c for _, c in g] for g in groups]
    x_ref, x_corr, mirrored = features(reference), features(corrections), features(corrections, mirror=True)
    x_tests, x_check = [features(t) for t in tests], features(check)
    head = fit_head(expert.head, np.concatenate([x_ref, x_corr, mirrored]), classes[0] + classes[1] * 2,
                    np.concatenate([np.ones(len(x_ref)), np.full(2 * len(x_corr), REPEAT / 2)]))
    measure = [[head_accuracy(h, x, c) for x, c in zip(x_tests, classes[2:-1])] for h in (expert.head, head)]
    return head, *measure, head_accuracy(expert.head, x_check, classes[-1]), head_accuracy(head, x_check, classes[-1])


def _retrain_top(folder: Path, items: list, trashnet_dir, epochs: int, on_epoch=None) -> RetrainResult:
    """O re-treino do classificador top. ``epochs`` é só a escala do progresso mostrado na tela: o demorado é passar
    as fotos pela base (alguns minutos); ajustar a camada final leva segundos."""
    from src.evaluate import labeled_images
    from src.material_top import TopTextureExpert, previous_head_path, user_head_path

    reference, test_dirs, combined = _reference(trashnet_dir)
    train_items, holdout = split_holdout(items)
    tests = [labeled_images(d) for d in test_dirs]
    if combined:
        tests = [_sample(t, TOP_REPLAY_PER_CLASS) for t in tests]
    expert = TopTextureExpert(folder)
    head, old_tests, new_tests, old_corr, new_corr = fit_with_corrections(
        expert, _sample(labeled_images(reference / "train"), TOP_REPLAY_PER_CLASS), train_items, tests,
        holdout or items, (lambda f: on_epoch(int(f * epochs), epochs)) if on_epoch else None)
    accepted, message = _decide(old_tests, new_tests, old_corr, new_corr, bool(holdout))
    if accepted:
        expert.head.save(previous_head_path())
        head.save(user_head_path())
    return _record(accepted, message, old_tests[0], new_tests[0], old_corr, new_corr, len(items), len(holdout))


def _restore_top(folder: Path) -> bool:
    from src.material_top import HEAD, Head, previous_head_path, user_head_path

    if not can_restore():
        return False
    previous = Head.load(previous_head_path())
    if previous.same(Head.load(folder / HEAD)):
        user_head_path().unlink(missing_ok=True)  # o anterior era o original
    else:
        previous.save(user_head_path())
    previous_head_path().unlink()
    return True


def can_restore() -> bool:
    """Se há um modelo anterior, do classificador em uso, para voltar."""
    from src import material_top

    folder = material_top.prepare()
    if folder is None:
        return previous_model_path().is_file()
    previous = material_top.previous_head_path()
    try:  # a guardada pode ser de outra base (um treino novo do Colab entrou depois)
        return (previous.is_file()
                and material_top.Head.load(previous).base_id == material_top.Head.load(folder / material_top.HEAD).base_id)
    except Exception:
        return False


def previous_model_path() -> Path:
    return paths.STORAGE_DIR / "material_cls.anterior.pt"


def restore_previous() -> bool:
    """Volta ao classificador de antes do último re-treino. Devolve se havia o que restaurar."""
    from src import material_top

    folder = material_top.prepare()
    if folder is not None:
        return _restore_top(folder)
    previous = previous_model_path()
    if not previous.is_file():
        return False
    if previous.read_bytes() == paths.MATERIAL_MODEL.read_bytes():
        paths.USER_MATERIAL_MODEL.unlink(missing_ok=True)  # o anterior era o do repositório
    else:
        shutil.copyfile(previous, paths.USER_MATERIAL_MODEL)
    previous.unlink()
    return True
