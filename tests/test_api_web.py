"""As rotas que a interface web usa (/api/...)."""

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from src import paths
from src.api import create_app


@pytest.fixture
def web(detector, db, tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "PUBLIC", False)
    monkeypatch.setattr(paths, "CORRECTIONS_DIR", tmp_path / "corrections")
    out = tmp_path / "out"
    out.mkdir()
    (out / "index.html").write_text("<h1>V.E.R.D.E.</h1>", encoding="utf-8")
    (out / "sw.js").write_text("self.addEventListener('fetch', () => {});", encoding="utf-8")
    (out / "manifest.webmanifest").write_text("{}", encoding="utf-8")
    with TestClient(create_app(detector=detector, db=db, review=None, web_dir=out)) as c:
        yield c


def jpg():
    ok, data = cv2.imencode(".jpg", np.full((40, 30, 3), 120, np.uint8))
    return data.tobytes()


def test_serve_a_interface_e_a_api_em_api(web):
    assert "V.E.R.D.E." in web.get("/").text
    assert web.get("/api/health").json()["status"] == "ok"
    assert web.get("/api/config").json() == {
        "public": False, "donations": False, "retrain": True,
        "desktop_app_url": paths.DESKTOP_APP_URL,
    }


def test_serve_o_service_worker_e_o_manifesto(web):
    """Sem o tipo certo, o navegador não registra o service worker e o site não funciona offline."""
    assert "javascript" in web.get("/sw.js").headers["content-type"]
    assert web.get("/manifest.webmanifest").headers["content-type"].startswith("application/manifest+json")


def test_registra_no_historico_e_gera_relatorio(web):
    items = [{"label": "bottle", "category": "Plástico", "confidence": 0.9, "weight_g": 30},
             {"label": "x", "category": "Inventada"}]
    assert web.post("/api/history", json={"items": items}).json() == {"saved": 1}
    assert [r["category"] for r in web.get("/api/history").json()] == ["Plástico"]
    assert web.get("/api/impact", params={"days": 7}).json()["total"]["items"] == 1
    csv = web.get("/api/report.csv")
    assert csv.status_code == 200 and "Plástico" in csv.content.decode("utf-8-sig")
    assert web.get("/api/report.pdf").headers["content-type"] == "application/pdf"


def test_correcao_no_aplicativo_vira_exemplo(web, tmp_path):
    r = web.post("/api/corrections", files={"file": ("c.jpg", jpg(), "image/jpeg")},
                 data={"predicted": "Plástico", "correct": "Metal", "label": "cup"})
    assert r.json() == {"saved": True, "donated": False}
    assert len(list((tmp_path / "corrections" / "metal").glob("*.jpg"))) == 1
    summary = web.get("/api/corrections").json()
    assert summary["total"] == 1 and summary["errors"] == 1 and summary["minimum"] == 5


def test_site_publico_nao_guarda_e_so_doa_com_consentimento(web, tmp_path, monkeypatch):
    from src import community

    monkeypatch.setattr(paths, "PUBLIC", True)
    monkeypatch.setenv("HF_TOKEN", "teste")
    monkeypatch.setenv("HF_DATASET_REPO", "alguem/verde-correcoes")
    sent = []
    monkeypatch.setattr(community.Uploader, "send", lambda self, *a, **k: sent.append(a) or True)
    form = {"predicted": "Plástico", "correct": "Vidro", "label": "bottle"}
    files = {"file": ("c.jpg", jpg(), "image/jpeg")}
    assert web.post("/api/corrections", files=files, data=form).json() == {"saved": False, "donated": False}
    files = {"file": ("c.jpg", jpg(), "image/jpeg")}
    assert web.post("/api/corrections", files=files, data={**form, "donate": "true"}).json()["donated"]
    assert len(sent) == 1 and not (tmp_path / "corrections").exists()
    assert web.post("/api/retrain").status_code == 403


def test_categoria_desconhecida_na_correcao(web):
    r = web.post("/api/corrections", files={"file": ("c.jpg", jpg(), "image/jpeg")}, data={"correct": "Ouro"})
    assert r.status_code == 400
