"""Aprendizado com os visitantes do site, de forma semiautomática (Hugging Face).

O ciclo:

1. **No site**, quem corrige um item e marca *Doar este recorte* manda só o recorte do objeto (nunca a foto
   inteira, e sem metadados) e o que o modelo tinha achado para um dataset **privado** do Hugging Face
   (``HF_DATASET_REPO``, em ``pendentes/<dia>/``). Cada visitante manda no máximo ``MAX_PER_SESSION`` por sessão.
2. **Toda semana** (workflow *Treinar com as correções do site*), ``python -m src.community treinar`` baixa as
   correções, fica só com as confiáveis (``accepted``), re-treina o classificador a partir do modelo aprovado e mede
   no teste do TrashNet e nas correções separadas. O resultado vai para ``candidato/`` no repositório de modelo
   (``HF_MODEL_REPO``) e o relatório aparece no resumo da execução.
3. **Você aprova** com um clique (workflow *Aprovar o modelo do site*): ``python -m src.community aprovar`` copia o
   candidato para ``aprovado/`` (e guarda o anterior em ``anterior/``). O site usa ``aprovado/`` na próxima vez que
   o motor carregar. Nada disso faz commit no GitHub.

**Classificador top** (``src/material_top.py``): ``python -m src.community enviar-top`` manda o que está instalado neste
computador como candidato. A parte grande vai uma vez só para ``bases/<id>/``; o que passa por ``candidato/``,
``aprovado/`` e ``anterior/`` é a camada final (``cabeca.npz``, uns 40 KB), e é só ela que o treino semanal ajusta.

Sem ``HF_TOKEN`` e os dois repositórios configurados, nada é enviado e o site funciona como antes.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import threading
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import cv2

from src import paths

MAX_PER_SESSION = 30  # correções doadas por visitante, por sessão: um visitante sozinho não domina o treino
MIN_SESSIONS = 2  # uma correção fora das 2 primeiras opções do modelo só vale se 2 visitantes diferentes concordarem
CLASS_FOR_CATEGORY = {"Plástico": "plastic", "Papel": "paper", "Metal": "metal", "Vidro": "glass",
                      "Orgânico/Rejeito": "trash"}
MODEL_FILE = "material_cls.pt"
HEAD_FILE = "cabeca.npz"  # a camada final do classificador top


def dataset_repo() -> str | None:
    return os.environ.get("HF_DATASET_REPO") or None


def model_repo() -> str | None:
    return os.environ.get("HF_MODEL_REPO") or None


def _token() -> str | None:
    return os.environ.get("HF_TOKEN") or None


def enabled() -> bool:
    """Se o site pode mandar correções (token e dataset configurados)."""
    return bool(_token() and dataset_repo())


# ---------------------------------------------------------------- site: enviar as correções doadas
class Uploader:
    """Manda cada correção doada em segundo plano (a página não espera a internet)."""

    def __init__(self, api=None):
        self._api = api
        self._sent: dict[str, int] = defaultdict(int)
        self._lock = threading.Lock()

    @property
    def api(self):
        if self._api is None:
            from huggingface_hub import HfApi

            self._api = HfApi(token=_token())
        return self._api

    def send(self, crop_bgr, predicted: str | None, correct: str, label: str, probs: dict | None, session: str,
             wait: bool = False) -> bool:
        """Envia o recorte (JPEG, sem metadados) e um JSON com o que o modelo achou. Devolve se foi aceito para
        envio (falso: desligado, recorte vazio ou limite da sessão)."""
        if not enabled() or crop_bgr is None or not crop_bgr.size:
            return False
        with self._lock:
            if self._sent[session] >= MAX_PER_SESSION:
                return False
            self._sent[session] += 1
        ok, jpg = cv2.imencode(".jpg", crop_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
        if not ok:
            return False
        stamp = datetime.now(timezone.utc)
        base = f"pendentes/{stamp:%Y-%m-%d}/{stamp:%H%M%S}-{uuid.uuid4().hex[:10]}"
        meta = {"ts": stamp.isoformat(timespec="seconds"), "label": label, "predicted": predicted, "correct": correct,
                "probs": {k: round(float(v), 4) for k, v in (probs or {}).items()}, "session": session}

        def upload() -> None:
            try:
                self.api.upload_file(path_or_fileobj=jpg.tobytes(), path_in_repo=f"{base}.jpg",
                                     repo_id=dataset_repo(), repo_type="dataset", commit_message="correção do site")
                self.api.upload_file(path_or_fileobj=json.dumps(meta, ensure_ascii=False).encode("utf-8"),
                                     path_in_repo=f"{base}.json", repo_id=dataset_repo(), repo_type="dataset",
                                     commit_message="correção do site")
            except Exception as err:  # sem internet ou token inválido: a correção só não é doada
                print(f"Não foi possível enviar a correção: {err}")

        thread = threading.Thread(target=upload, daemon=True)
        thread.start()
        if wait:
            thread.join()
        return True


# ---------------------------------------------------------------- site: usar o modelo aprovado
def _download(name: str, **kwargs) -> Path:
    from huggingface_hub import hf_hub_download

    return Path(hf_hub_download(model_repo(), name, token=_token(), **kwargs))


def _stored(folder: str, **kwargs) -> Path:
    """O modelo guardado em ``folder`` no repositório: a camada final do top ou, se não houver, o ``.pt``."""
    from huggingface_hub.errors import EntryNotFoundError, LocalEntryNotFoundError

    try:
        return _download(f"{folder}/{HEAD_FILE}", **kwargs)
    except LocalEntryNotFoundError:  # sem internet: não quer dizer que o arquivo não existe
        raise
    except EntryNotFoundError:
        return _download(f"{folder}/{MODEL_FILE}", **kwargs)


def _with_base(head: Path) -> Path:
    """Junta a camada final e a base dela numa pasta pronta para o ``TopTextureExpert``."""
    from src import material_top

    base_id = material_top.Head.load(head).base_id
    if not base_id.isalnum():
        raise ValueError("Camada final com identificador inválido")
    folder = paths.STORAGE_DIR / "material_top_site" / base_id
    folder.mkdir(parents=True, exist_ok=True)
    for name in ("base.xml", "base.bin"):
        if not (folder / name).is_file():
            _link_or_copy(_download(f"bases/{base_id}/{name}"), folder / name)
    shutil.copyfile(head, folder / HEAD_FILE)
    return folder


def _link_or_copy(src: Path, dest: Path) -> None:
    tmp = dest.with_name(dest.name + ".parte")
    tmp.unlink(missing_ok=True)
    try:
        os.link(src.resolve(), tmp)  # sem ocupar 173 MB duas vezes
    except OSError:
        shutil.copyfile(src, tmp)
    tmp.replace(dest)


def approved_model() -> Path | None:
    """O classificador aprovado (``aprovado/`` no repositório de modelo), baixado e guardado em cache: a pasta do top
    ou um ``.pt``. None se não estiver configurado ou não der para baixar: o site usa o do repositório."""
    if not model_repo():
        return None
    try:
        path = _stored("aprovado")
        return _with_base(path) if path.name == HEAD_FILE else path
    except Exception as err:
        print(f"Modelo aprovado indisponível, usando o do repositório: {err}")
        return None


# ---------------------------------------------------------------- treino semanal
def load_pending(folder: Path) -> list[dict]:
    """As correções baixadas: o JSON de cada uma com o caminho do recorte em ``image``."""
    items = []
    for meta in sorted(folder.rglob("*.json")):
        image = meta.with_suffix(".jpg")
        if image.is_file():
            items.append({**json.loads(meta.read_text(encoding="utf-8")), "image": image})
    return items


def accepted(items: list[dict]) -> list[tuple[Path, str]]:
    """Só as correções confiáveis, como (recorte, classe do classificador):

    - "Não é resíduo" fica de fora (o classificador de material não tem essa classe);
    - uma confirmação, ou uma correção para uma das 2 categorias mais prováveis do modelo, vale sozinha;
    - qualquer outra só vale se ``MIN_SESSIONS`` visitantes diferentes deram a mesma resposta para o mesmo tipo
      de objeto (mesmo ``label`` do detector).
    """
    agree: dict[tuple[str, str], set[str]] = defaultdict(set)
    for it in items:
        agree[(it["label"], it["correct"])].add(it["session"])
    out = []
    for it in items:
        cls = CLASS_FOR_CATEGORY.get(it["correct"])
        if cls is None:
            continue
        top2 = sorted(it.get("probs") or {}, key=lambda c: -it["probs"][c])[:2]
        if (it["correct"] == it["predicted"] or it["correct"] in top2
                or len(agree[(it["label"], it["correct"])]) >= MIN_SESSIONS):
            out.append((Path(it["image"]), cls))
    return out


def train(work: Path, epochs: int = 8) -> dict:
    """Baixa as correções, re-treina a partir do modelo aprovado (ou do repositório) e manda o candidato e o
    relatório para ``candidato/``. Devolve o relatório."""
    from huggingface_hub import HfApi, snapshot_download

    from src.corrections import REPEAT, _category_accuracy, _link, split_holdout
    from src.evaluate import labeled_images
    from src.train import prepare_trashnet, train_classifier

    shutil.rmtree(work, ignore_errors=True)
    raw = Path(snapshot_download(dataset_repo(), repo_type="dataset", allow_patterns=["pendentes/**"],
                                 local_dir=work / "correcoes", token=_token()))
    items = load_pending(raw)
    good = accepted(items)
    report = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), "recebidas": len(items),
              "aceitas": len(good)}
    if len(good) < 5:
        report["mensagem"] = f"Só {len(good)} correção(ões) confiável(is): nada a treinar ainda (mínimo 5)."
        return report

    base = approved_model() or paths.MATERIAL_MODEL
    trashnet = prepare_trashnet()
    train_items, holdout = split_holdout(good)
    if base.is_dir():
        return _train_top(base, trashnet, train_items, holdout, good, report, work)
    data = work / "dataset"
    for split in ("train", "val"):
        for img, cls in labeled_images(trashnet / split):
            _link(img, data / split / cls / img.name)
    for img, cls in train_items:
        for k in range(REPEAT):
            _link(img, data / "train" / cls / f"site_{k}_{img.name}")
    for img, cls in holdout:
        _link(img, data / "val" / cls / f"site_{img.name}")
    candidate = train_classifier(data, base, epochs=epochs, device="cpu", output=work / MODEL_FILE,
                                 project_dir=work / "runs", name="comunidade", optimizer="AdamW", lr0=0.0005,
                                 freeze=8, warmup_epochs=0, plots=False)

    test = labeled_images(trashnet / "test")
    check = holdout or good
    return _finish(report, "aprovado" if base != paths.MATERIAL_MODEL else "repositório",
                   (_category_accuracy(base, test), _category_accuracy(candidate, test)),
                   (_category_accuracy(base, check), _category_accuracy(candidate, check)), holdout, candidate, work)


def _train_top(base: Path, trashnet: Path, train_items: list, holdout: list, good: list, report: dict, work: Path) -> dict:
    """O treino semanal com o classificador top aprovado: só a camada final muda."""
    from src.corrections import TOP_REPLAY_PER_CLASS, _sample, fit_with_corrections
    from src.evaluate import labeled_images
    from src.material_top import TopTextureExpert

    head, (old_test,), (new_test,), old_corr, new_corr = fit_with_corrections(
        TopTextureExpert(base), _sample(labeled_images(trashnet / "train"), TOP_REPLAY_PER_CLASS), train_items,
        [labeled_images(trashnet / "test")], holdout or good)
    return _finish(report, "aprovado", (old_test, new_test), (old_corr, new_corr), holdout,
                   head.save(work / HEAD_FILE), work)


def _finish(report: dict, base_name: str, test: tuple, corrections: tuple, holdout: list, candidate: Path, work: Path) -> dict:
    """Completa o relatório com o antes e o depois e manda o candidato."""
    report.update({
        "base": base_name,
        "trashnet": {"atual": round(test[0], 4), "novo": round(test[1], 4)},
        "correcoes": {"atual": round(corrections[0], 4), "novo": round(corrections[1], 4), "separadas": len(holdout)},
    })
    t, c = report["trashnet"], report["correcoes"]
    report["recomendado"] = t["novo"] >= t["atual"] - 0.02 and (not holdout or c["novo"] >= c["atual"])
    (work / "relatorio.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    upload_candidate(candidate, report, "candidato do treino semanal")
    return report


def upload_candidate(model: Path, report: dict, message: str = "candidato") -> None:
    """Manda um modelo e o relatório dele para ``candidato/`` no repositório de modelo (para você aprovar com o
    workflow *Aprovar o modelo do site*). Usado pelo treino semanal, pelo notebook do Kaggle e por ``send_top``.
    ``model``: um ``.pt`` ou a camada final do top (``cabeca.npz``); o relatório diz qual (``arquivo``)."""
    from huggingface_hub import HfApi

    api = HfApi(token=_token())
    api.create_repo(model_repo(), repo_type="model", private=True, exist_ok=True)
    name = HEAD_FILE if Path(model).suffix == ".npz" else MODEL_FILE
    report = {**report, "arquivo": name}
    api.upload_file(path_or_fileobj=str(model), path_in_repo=f"candidato/{name}", repo_id=model_repo(),
                    commit_message=message)
    api.upload_file(path_or_fileobj=json.dumps(report, ensure_ascii=False, indent=2).encode("utf-8"),
                    path_in_repo="candidato/relatorio.json", repo_id=model_repo(), commit_message=message)
    if "ts" in report and "trashnet" in report:
        _historico(api, report, "pendente")


def send_top() -> str:
    """Manda o classificador top instalado neste computador como candidato: a base (só se ainda não estiver lá) e a
    camada final original, sem os ajustes feitos com as correções deste computador."""
    from huggingface_hub import HfApi

    from src import material_top

    folder = material_top.prepare()
    if folder is None:
        raise SystemExit("O classificador top não está instalado em models/.")
    base_id = material_top.Head.load(folder / material_top.HEAD).base_id
    api = HfApi(token=_token())
    api.create_repo(model_repo(), repo_type="model", private=True, exist_ok=True)
    for name in ("base.bin", "base.xml"):
        if not api.file_exists(model_repo(), f"bases/{base_id}/{name}"):
            api.upload_file(path_or_fileobj=str(folder / name), path_in_repo=f"bases/{base_id}/{name}",
                            repo_id=model_repo(), commit_message="base do classificador top")
    upload_candidate(folder / material_top.HEAD, {"origem": "treino top (Colab)", "base_id": base_id},
                     "candidato do treino top")
    return "Enviado como candidato. Para pôr no site, rode o workflow Aprovar o modelo do site."


def _historico(api, report: dict, decisao: str) -> None:
    """Guarda o antes/depois do candidato em ``historico/`` (7.7): a página do modelo mostra todos, aprovados ou não."""
    from src.candidatos import do_relatorio_site

    nome = report["ts"].replace(":", "").replace("+0000", "Z")
    entrada = do_relatorio_site(report, decisao)
    api.upload_file(path_or_fileobj=json.dumps(entrada, ensure_ascii=False).encode("utf-8"),
                    path_in_repo=f"historico/{nome}.json", repo_id=model_repo(), commit_message=f"histórico: {decisao}")


def historico(limite: int = 30) -> list[dict]:
    """As últimas entradas de ``historico/`` (da mais nova para a mais antiga); vazio se não configurado."""
    if not model_repo():
        return []
    try:
        from huggingface_hub import HfApi, hf_hub_download

        nomes = sorted((f for f in HfApi(token=_token()).list_repo_files(model_repo()) if f.startswith("historico/")),
                       reverse=True)[:limite]
        return [json.loads(Path(hf_hub_download(model_repo(), n, token=_token())).read_text(encoding="utf-8"))
                for n in nomes]
    except Exception as err:
        print(f"Histórico de candidatos indisponível: {err}")
        return []


def approve() -> str:
    """Copia ``candidato/`` para ``aprovado/`` e guarda o aprovado de antes em ``anterior/``."""
    from huggingface_hub import HfApi

    api = HfApi(token=_token())
    report = json.loads(_download("candidato/relatorio.json", force_download=True).read_text(encoding="utf-8"))
    name = report.get("arquivo", MODEL_FILE)  # os candidatos antigos, sem o campo, são sempre .pt
    if name not in (MODEL_FILE, HEAD_FILE):
        raise ValueError(f"Candidato de tipo desconhecido: {name}")
    candidate = _download(f"candidato/{name}", force_download=True)
    try:  # o histórico passa de "pendente" para "aprovado"
        if "ts" in report and "trashnet" in report:
            _historico(api, report, "aprovado")
    except Exception as err:
        print(f"Não deu para atualizar o histórico: {err}")
    try:
        previous = _stored("aprovado")
    except Exception as err:  # o primeiro modelo aprovado
        print(f"Sem modelo aprovado anterior: {err}")
        previous = None
    if previous is not None:
        api.upload_file(path_or_fileobj=str(previous), path_in_repo=f"anterior/{previous.name}", repo_id=model_repo(),
                        commit_message="modelo aprovado anterior")
    api.upload_file(path_or_fileobj=str(candidate), path_in_repo=f"aprovado/{name}", repo_id=model_repo(),
                    commit_message="candidato aprovado")
    if previous is not None and previous.name != name:  # trocou de tipo: só pode haver um em aprovado/
        api.delete_file(f"aprovado/{previous.name}", repo_id=model_repo(), commit_message="substituído pelo candidato")
    return "Candidato aprovado: o site passa a usá-lo na próxima vez que o motor carregar."


def summary_markdown(report: dict) -> str:
    """O relatório como texto para o resumo da execução no GitHub."""
    lines = ["## Treino com as correções do site", "",
             f"- Correções recebidas: **{report['recebidas']}**, confiáveis: **{report['aceitas']}**"]
    if "mensagem" in report:
        return "\n".join(lines + ["", report["mensagem"]])
    t, c = report["trashnet"], report["correcoes"]
    lines += [f"- Teste do TrashNet: {t['atual']:.1%} → **{t['novo']:.1%}**",
              f"- Correções separadas ({c['separadas']}): {c['atual']:.1%} → **{c['novo']:.1%}**", "",
              "**Recomendado aprovar.** Rode o workflow *Aprovar o modelo do site*." if report["recomendado"]
              else "**Não recomendado:** o candidato piorou. Não aprove; espere mais correções."]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="what", required=True)
    tr = sub.add_parser("treinar", help="treina um candidato com as correções do site")
    tr.add_argument("--pasta", default=str(paths.ROOT / "datasets" / "comunidade"))
    tr.add_argument("--epocas", type=int, default=8)
    sub.add_parser("aprovar", help="põe o candidato em uso no site")
    sub.add_parser("enviar-top", help="manda o classificador top deste computador como candidato")
    args = parser.parse_args(argv)
    if not (_token() and dataset_repo() and model_repo()):
        raise SystemExit("Defina HF_TOKEN, HF_DATASET_REPO e HF_MODEL_REPO.")
    if args.what == "aprovar":
        print(approve())
        return
    if args.what == "enviar-top":
        print(send_top())
        return
    report = train(Path(args.pasta), args.epocas)
    text = summary_markdown(report)
    print(text)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(text + "\n")


if __name__ == "__main__":
    main()
