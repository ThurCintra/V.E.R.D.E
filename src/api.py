"""V.E.R.D.E.: API REST para classificar resíduos, e o servidor da interface web (``web/``).

    uvicorn src.api:app --host 0.0.0.0 --port 8000

Documentação interativa em http://localhost:8000/docs. Todas as rotas existem na raiz (``/detect``, como sempre) e
em ``/api`` (``/api/detect``), que é o que a interface web usa. Se a interface estiver compilada em ``web/out``
(``npm run build`` na pasta ``web``), ela é servida em ``/``.

O modo site público (``WASTE_PUBLIC=1``) desliga o que mudaria o sistema de todos: as correções não ficam guardadas
no servidor (só vão para o Hugging Face, se o visitante doar) e o re-treino fica desligado.
"""

from __future__ import annotations

import json
import os
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, FastAPI, File, Form, Header, HTTPException, Query, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from src import community, paths
from src.database import Database
from src.grupos import Grupos, normalizar_codigo
from src.painel import Painel, ler_regioes
from src.detector import DEEP_SCAN_RANGE, Detector, best_waste, load_image
from src.impact import compute_impact
from src.recycling import BINS, label_pt
from src.review import ReviewCollector, review_reasons

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
WEB_DIR = Path(os.environ.get("WASTE_WEB_DIR", paths.ROOT / "web" / "out"))
RETRAIN_EPOCHS = 8
_UNSET = object()


class HistoryItem(BaseModel):
    label: str
    category: str
    confidence: float = 1.0
    weight_g: float = 0.0


class HistoryIn(BaseModel):
    items: list[HistoryItem]
    source: str = "web"
    grupo: str | None = None  # código da turma/andar/setor (src/grupos.py)

    model_config = {"json_schema_extra": {"examples": [{
        "items": [{"label": "bottle", "category": "Plástico", "confidence": 0.91, "weight_g": 30}],
        "source": "esp32", "grupo": "VERDE-7B-K3QX",
    }]}}


class GrupoIn(BaseModel):
    nome: str
    tipo: str = "turma"
    regiao: str | None = None  # da lista fechada de GET /regioes

    model_config = {"json_schema_extra": {"examples": [{"nome": "7º ano B", "tipo": "turma", "regiao": "Centro"}]}}


class EntrarIn(BaseModel):
    apelido: str

    model_config = {"json_schema_extra": {"examples": [{"apelido": "tartaruga"}]}}


class PesquisaIn(BaseModel):
    uso: str  # melhorar | so_analise
    idade: str  # 12-17 | 18+
    respostas: dict[str, dict]
    textos: dict[str, str] = {}


class ApagarPesquisaIn(BaseModel):
    codigo: str


class AuditoriaIn(BaseModel):
    lixeira: str
    itens: int
    errados: int

    model_config = {"json_schema_extra": {"examples": [{"lixeira": "Plástico", "itens": 40, "errados": 3}]}}


class AtividadeIn(BaseModel):
    tipo: str
    acertos: int
    total: int
    erros: list[str] = []

    model_config = {"json_schema_extra": {"examples": [{"tipo": "quiz", "acertos": 8, "total": 10, "erros": ["pizza-caixa"]}]}}


class Limite:
    """Limite de fotos por minuto, por IP, em POST /detect (a rota cara). Quem tem uma chave (``X-API-Key``, lista
    em ``WASTE_API_KEYS``) não tem limite. ``WASTE_LIMITE_POR_MINUTO=0`` desliga."""

    def __init__(self, por_minuto: int | None = None, chaves: str | None = None):
        self.por_minuto = int(os.environ.get("WASTE_LIMITE_POR_MINUTO", 30)) if por_minuto is None else por_minuto
        self.chaves = {c.strip() for c in (chaves if chaves is not None else os.environ.get("WASTE_API_KEYS", "")).split(",") if c.strip()}
        self._vistos: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def confere(self, ip: str, chave: str | None) -> None:
        if not self.por_minuto or (chave and chave in self.chaves):
            return
        agora = time.monotonic()
        with self._lock:
            janela = [t for t in self._vistos.get(ip, []) if agora - t < 60]
            if len(janela) >= self.por_minuto:
                self._vistos[ip] = janela
                raise HTTPException(429, f"Muitas fotos seguidas: o limite é {self.por_minuto} por minuto. "
                                         "Espere um pouco ou peça uma chave (veja docs/API.md).",
                                    headers={"Retry-After": str(int(60 - (agora - janela[0])) + 1)})
            janela.append(agora)
            self._vistos[ip] = janela
            if len(self._vistos) > 10000:  # não cresce sem fim
                self._vistos = {k: v for k, v in self._vistos.items() if v and agora - v[-1] < 60}


def _period(days: int | None) -> datetime | None:
    return datetime.now(timezone.utc) - timedelta(days=days) if days else None


def create_app(
    detector: Detector | None = None,
    db: Database | None = None,
    review: ReviewCollector | None = _UNSET,
    web_dir: Path | None = WEB_DIR,
) -> FastAPI:
    """Os parâmetros permitem injetar dependências nos testes; em produção vêm do ambiente."""
    single_env = os.environ.get("WASTE_SINGLE_ITEM")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if detector is None and paths.PUBLIC and (approved := community.approved_model()):
            os.environ["WASTE_MATERIAL_MODEL"] = str(approved)  # o modelo que você aprovou (Hugging Face)
        app.state.detector = detector or Detector.from_env()
        app.state.db = db or Database()
        app.state.grupos = Grupos(app.state.db)
        app.state.review = ReviewCollector.from_env() if review is _UNSET else review
        app.state.uploader = community.Uploader()
        app.state.retrain = {"running": False, "epoch": 0, "total": 0, "result": None, "error": None}
        app.state.last_ping = None
        app.state.limite = Limite()
        app.state.limite_pesquisa = Limite(por_minuto=3, chaves="")
        from src.pesquisa import Pesquisa

        app.state.pesquisa = Pesquisa(app.state.db)
        from src import rotas_melhorias

        rotas_melhorias.iniciar(app.state)
        yield
        if db is None:
            app.state.db.close()

    app = FastAPI(
        title="V.E.R.D.E. - API",
        version="1.2.0",
        description=(
            "Classifica resíduos nas 5 categorias da coleta seletiva (mais o descarte especial) e indica a lixeira "
            "certa. Exemplos de uso em `docs/API.md`. POST /detect tem limite de fotos por minuto por IP; com uma "
            "chave no cabeçalho `X-API-Key` não há limite. Os números de impacto são estimativas, não medições."
        ),
        lifespan=lifespan,
    )
    origins = [o.strip() for o in os.environ.get("WASTE_CORS_ORIGINS", "*").split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])
    api = APIRouter()

    @api.get("/health")
    def health(request: Request):
        state = request.app.state
        return {
            "status": "ok",
            "model": state.detector.model_path.name,
            "detector": state.detector.backend,
            "mode": state.detector.mode,
            "texture": state.detector.texture_name,
            "pipeline": state.detector.description,
        }

    @api.get("/config")
    def config(request: Request):
        """O que a interface deve mostrar: no site público, sem re-treino; a doação só com o Hugging Face ligado;
        ``assistant``: as perguntas em texto livre também têm resposta do Gemini (sem ele, só a do catálogo)."""
        return {"public": paths.PUBLIC, "donations": paths.PUBLIC and community.enabled(),
                "retrain": not paths.PUBLIC, "desktop_app_url": paths.DESKTOP_APP_URL,
                "assistant": request.app.state.assistente.ligado}

    @api.post("/ping")
    def ping(request: Request):
        """A interface avisa que está aberta (o aplicativo de Windows fecha quando ninguém mais está usando)."""
        request.app.state.last_ping = time.monotonic()
        return {"ok": True}

    @api.get("/categories")
    def categories():
        return [{"name": c.name, "color": c.color_name, "hex": c.hex} for c in BINS.values()]

    @api.post("/detect")
    async def detect(
        request: Request,
        file: UploadFile = File(..., description="Imagem JPEG/PNG"),
        save: bool = Query(True, description="Grava os resíduos detectados no histórico"),
        waste_only: bool = Query(True, description="Esconde o que não é resíduo (pessoas, carros…)"),
        single_item: bool | None = Query(
            None if single_env is None else single_env == "1",
            description="Um resíduo por foto (lixeira). Vazio: decide sozinho, foto a foto",
        ),
        deep_scan: bool = Query(False, description="Confere de novo, com calma, os itens duvidosos"),
        x_api_key: str | None = Header(None, description="Chave opcional: sem limite de fotos por minuto"),
    ):
        """Detecta e classifica os resíduos de uma foto. Ex.: `curl -F file=@foto.jpg "http://localhost:8000/detect?save=false"`"""
        request.app.state.limite.confere(request.client.host if request.client else "?", x_api_key)
        data = await file.read()
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "Imagem maior que 15 MB")
        try:
            image = load_image(data)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err

        state = request.app.state
        detections = await run_in_threadpool(state.detector.detect, image, waste_only, single_item)
        if deep_scan and state.detector.scanner is not None:
            def scan(d):
                certainty = max(d.probs.values()) if d.probs else d.confidence
                return state.detector.deep_scan(image, d) if DEEP_SCAN_RANGE[0] <= certainty <= DEEP_SCAN_RANGE[1] else d

            detections = await run_in_threadpool(lambda: [scan(d) for d in detections])
        if save:
            state.db.add_detections(detections, source="api")
        reasons = review_reasons(detections, state.review.low_conf if state.review else 0.5, bool(single_item))
        saved = bool(state.review and reasons and state.review.maybe_save(image, detections, "api", bool(single_item)))

        best = best_waste(detections)
        action_json = None
        if best:
            cat = BINS[best.category]
            action_json = {
                "category": cat.name,
                "bin": f"{cat.name} (lixeira {cat.color_name})",
                "label": best.label,
                "confidence": round(best.confidence, 4),
            }
        h, w = image.shape[:2]
        return {
            "model": state.detector.backend,
            "mode": state.detector.mode,
            "image": {"width": w, "height": h},
            "count": len(detections),
            "detections": [{**d.to_dict(), "name": label_pt(d.label)} for d in detections],
            "action": action_json,
            "review": {"needed": bool(reasons), "reasons": reasons, "saved": saved},
        }

    @api.post("/history")
    def add_history(request: Request, body: HistoryIn):
        """Registra no histórico os itens que a pessoa confirmou (botão "Registrar no meu impacto")."""
        db_ = request.app.state.db
        valid = [it for it in body.items if it.category in BINS]
        grupo = None
        if body.grupo:
            achado = request.app.state.grupos.achar(body.grupo)
            if achado is None:
                raise HTTPException(404, "Grupo não encontrado: confira o código")
            grupo = achado["codigo"]
            if not request.app.state.grupos.pode_registrar(grupo, len(valid)):
                raise HTTPException(429, "Este grupo já registrou muitos itens hoje")
        for it in valid:
            db_.add(it.label, it.category, it.confidence, it.weight_g, body.source, grupo=grupo)
        return {"saved": len(valid)}

    # ------------------------------------------------------------ grupos (turmas, andares, setores)
    def _grupo(request: Request, codigo: str) -> dict:
        achado = request.app.state.grupos.achar(codigo)
        if achado is None:
            raise HTTPException(404, "Grupo não encontrado: confira o código")
        return achado

    def _dono(request: Request, codigo: str, chave: str | None) -> dict:
        achado = _grupo(request, codigo)
        if not request.app.state.grupos.confere_chave(codigo, chave):
            raise HTTPException(403, "Chave do grupo errada")
        return achado

    @api.post("/grupos")
    def criar_grupo(request: Request, body: GrupoIn):
        """Cria uma turma, andar ou setor. A chave só aparece aqui: quem cria precisa guardá-la."""
        try:
            return request.app.state.grupos.criar(body.nome, body.tipo, body.regiao, ler_regioes())
        except ValueError as err:
            raise HTTPException(400, str(err)) from err

    # ------------------------------------------------------------ painel público e dados abertos (6.1, 6.2)
    @api.get("/regioes")
    def regioes():
        """A lista fechada de bairros/regiões deste servidor (vazia = painel por região desligado)."""
        return ler_regioes()

    @api.get("/painel")
    def painel(request: Request):
        """Números agregados por região, mês e lixeira; células com poucos itens aparecem como null."""
        return Painel(request.app.state.db).resumo()

    @api.get("/dados-abertos.csv")
    def dados_abertos(request: Request):
        """Dados abertos (CC BY 4.0): região × mês × categoria. Dicionário em /dados-abertos/dicionario.csv."""
        return Response("\ufeff" + Painel(request.app.state.db).csv_aberto(), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": 'attachment; filename="verde-dados-abertos.csv"'})

    @api.get("/dados-abertos/dicionario.csv")
    def dicionario():
        return Response("\ufeff" + Painel.dicionario_csv(), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": 'attachment; filename="verde-dicionario.csv"'})

    # ------------------------------------------------------------ pesquisa v2 (fase 8)
    @api.post("/pesquisa")
    def enviar_pesquisa(request: Request, body: PesquisaIn):
        """Grava as respostas e devolve o código com que a própria pessoa as apaga depois."""
        request.app.state.limite_pesquisa.confere(request.client.host if request.client else "?", None)
        try:
            codigo = request.app.state.pesquisa.enviar(body.uso, body.idade, body.respostas, body.textos)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"codigo": codigo}

    @api.post("/pesquisa/apagar")
    def apagar_pesquisa(request: Request, body: ApagarPesquisaIn):
        if not request.app.state.pesquisa.apagar(body.codigo):
            raise HTTPException(404, "Não achei respostas com esse código")
        return {"apagado": True}

    @api.get("/pesquisa/resultado")
    def resultado_pesquisa(request: Request):
        """Só contagens, e só dos blocos com 20 respostas ou mais. Nunca o texto livre."""
        return request.app.state.pesquisa.resultado()

    @api.get("/pesquisa/exportar")
    def exportar_pesquisa(request: Request, x_chave_pesquisa: str | None = Header(None)):
        """Tudo, com o texto livre, para quem mantém o projeto (chave em WASTE_PESQUISA_CHAVE)."""
        from src.pesquisa import chave_ok

        if not chave_ok(x_chave_pesquisa):
            raise HTTPException(403, "Chave da pesquisa errada ou não configurada")
        return request.app.state.pesquisa.exportar()

    @api.get("/grupos/{codigo}")
    def ver_grupo(request: Request, codigo: str):
        return _grupo(request, codigo)

    @api.post("/grupos/{codigo}/entrar")
    def entrar_grupo(request: Request, codigo: str, body: EntrarIn):
        """Entra com um apelido (só conta participação; o texto não fica guardado)."""
        achado = request.app.state.grupos.entrar(codigo, body.apelido)
        if achado is None:
            raise HTTPException(404, "Grupo não encontrado: confira o código")
        return achado

    @api.post("/grupos/{codigo}/atividades")
    def atividade_grupo(request: Request, codigo: str, body: AtividadeIn):
        _grupo(request, codigo)
        try:
            request.app.state.grupos.registrar_atividade(codigo, body.tipo, body.acertos, body.total, body.erros)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"ok": True}

    @api.get("/grupos/{codigo}/relatorio")
    def relatorio_grupo(request: Request, codigo: str, x_chave_grupo: str | None = Header(None)):
        _dono(request, codigo, x_chave_grupo)
        return request.app.state.grupos.relatorio(codigo)

    @api.get("/grupos/{codigo}/relatorio.{kind}")
    def relatorio_grupo_arquivo(request: Request, codigo: str, kind: str, x_chave_grupo: str | None = Header(None)):
        from src.report import to_csv, to_pdf

        achado = _dono(request, codigo, x_chave_grupo)
        records = request.app.state.db.records(grupo=achado["codigo"])
        nome = f"relatorio-{achado['codigo'].lower()}"
        if kind == "csv":
            return Response(to_csv(records), media_type="text/csv",
                            headers={"Content-Disposition": f'attachment; filename="{nome}.csv"'})
        if kind == "pdf":
            return Response(to_pdf(records, f"{achado['nome']} ({achado['codigo']})"), media_type="application/pdf",
                            headers={"Content-Disposition": f'attachment; filename="{nome}.pdf"'})
        raise HTTPException(404, "Use relatorio.csv ou relatorio.pdf")

    @api.post("/grupos/{codigo}/auditorias")
    def auditoria_grupo(request: Request, codigo: str, body: AuditoriaIn, x_chave_grupo: str | None = Header(None)):
        """Conferência de um lote (só quem tem a chave): quantos itens estavam na lixeira errada."""
        _dono(request, codigo, x_chave_grupo)
        try:
            request.app.state.grupos.registrar_auditoria(codigo, body.lixeira, body.itens, body.errados)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"ok": True}

    @api.delete("/grupos/{codigo}")
    def apagar_grupo(request: Request, codigo: str, x_chave_grupo: str | None = Header(None)):
        """Apaga o grupo e tudo o que foi registrado nele."""
        _dono(request, codigo, x_chave_grupo)
        request.app.state.grupos.apagar(codigo)
        return {"apagado": normalizar_codigo(codigo)}

    @api.get("/history")
    def history(request: Request, days: int | None = Query(None, ge=1, description="Últimos N dias; vazio = tudo")):
        return request.app.state.db.records(_period(days))

    @api.get("/impact")
    def impact(request: Request, days: int | None = Query(None, ge=1, description="Últimos N dias; vazio = tudo")):
        return compute_impact(request.app.state.db.totals_by_category(_period(days)))

    @api.get("/report.{kind}")
    def report(request: Request, kind: str, days: int | None = Query(None, ge=1)):
        from src.report import to_csv, to_pdf

        records = request.app.state.db.records(_period(days))
        if kind == "csv":
            return Response(to_csv(records), media_type="text/csv",
                            headers={"Content-Disposition": 'attachment; filename="registros.csv"'})
        if kind == "pdf":
            label = f"Últimos {days} dias" if days else "Todo o histórico"
            return Response(to_pdf(records, label), media_type="application/pdf",
                            headers={"Content-Disposition": 'attachment; filename="relatorio.pdf"'})
        raise HTTPException(404, "Use report.pdf ou report.csv")

    @api.post("/corrections")
    async def correction(
        request: Request,
        file: UploadFile = File(..., description="Recorte do objeto (JPEG/PNG)"),
        predicted: str | None = Form(None),
        correct: str = Form(...),
        label: str = Form(""),
        probs: str = Form("{}", description="Probabilidades por categoria, em JSON"),
        donate: bool = Form(False, description="Site público: doar o recorte para o treino (Hugging Face)"),
        session: str = Form("web"),
    ):
        """Guarda uma correção. No aplicativo, vira exemplo para o re-treino; no site público, só vai para o
        Hugging Face, e só se o visitante doar."""
        from src.corrections import OPTIONS, CorrectionStore

        if correct not in OPTIONS:
            raise HTTPException(400, f"Categoria desconhecida: {correct}")
        try:
            image = load_image(await file.read())
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        request.app.state.db.count_correction(predicted, correct)  # só a contagem (7.5), sem a foto
        if paths.PUBLIC:
            donated = donate and request.app.state.uploader.send(
                image, predicted, correct, label, json.loads(probs or "{}"), session)
            return {"saved": False, "donated": bool(donated)}
        h, w = image.shape[:2]
        CorrectionStore(paths.CORRECTIONS_DIR).add(image, (0, 0, w, h), predicted, correct, label, "web")
        return {"saved": True, "donated": False}

    @api.get("/corrections/rates")
    def correction_rates(request: Request):
        """Correções por categoria (só contagens): quantos itens o sistema mandou para cada lixeira e quantos as
        pessoas corrigiram. Mostrado na página "Sobre o modelo"."""
        return request.app.state.db.correction_rates()

    @api.get("/corrections")
    def corrections_summary():
        from src.corrections import MIN_CORRECTIONS, CorrectionStore, previous_model_path

        store = CorrectionStore(paths.CORRECTIONS_DIR)
        return {**store.summary(), "usable": len(store.items()), "minimum": MIN_CORRECTIONS,
                "can_undo": previous_model_path().is_file()}

    def _require_local():
        if paths.PUBLIC:
            raise HTTPException(403, "O re-treino fica desligado no site público")

    @api.post("/retrain")
    def start_retrain(request: Request):
        """Começa o re-treino com as correções, em segundo plano. Acompanhe em GET /retrain."""
        _require_local()
        state = request.app.state
        if state.retrain["running"]:
            raise HTTPException(409, "Já há um treino em andamento")
        state.retrain.update(running=True, epoch=0, total=RETRAIN_EPOCHS, result=None, error=None)

        def work():
            from dataclasses import asdict

            from src.corrections import retrain

            try:
                result = retrain(epochs=RETRAIN_EPOCHS,
                                 on_epoch=lambda e, total: state.retrain.update(epoch=e, total=total))
                state.retrain["result"] = asdict(result)
                from src.candidatos import do_retreino, registrar

                registrar(do_retreino(result))  # o antes/depois fica na página do modelo (7.7)
                if result.accepted:
                    state.detector = Detector.from_env()  # o motor passa a usar o modelo novo
            except Exception as err:
                state.retrain["error"] = str(err)
            finally:
                state.retrain["running"] = False

        threading.Thread(target=work, name="verde-retreino", daemon=True).start()
        return state.retrain

    @api.get("/model/candidates")
    def model_candidates(request: Request):
        """Antes e depois de cada candidato a modelo, aprovado ou não (aplicativo e treino semanal do site)."""
        from src import candidatos

        state = request.app.state
        agora = time.monotonic()
        cache = getattr(state, "candidatos_site", None)
        if cache is None or agora - cache[0] > 3600:  # o Hugging Face é consultado no máximo 1 vez por hora
            cache = (agora, community.historico() if community.model_repo() else [])
            state.candidatos_site = cache
        return sorted(candidatos.listar() + cache[1], key=lambda e: e["ts"], reverse=True)[: candidatos.MAX]

    @api.get("/retrain")
    def retrain_status(request: Request):
        return request.app.state.retrain

    @api.post("/retrain/undo")
    def retrain_undo(request: Request):
        """Volta ao classificador de antes do último re-treino."""
        from src.corrections import restore_previous

        _require_local()
        if not restore_previous():
            raise HTTPException(404, "Não há modelo anterior")
        request.app.state.detector = Detector.from_env()
        return {"ok": True}

    @api.get("/review")
    def review_status(request: Request):
        """Quantos casos duvidosos estão guardados para revisão."""
        collector = request.app.state.review
        return {"enabled": collector is not None, "count": collector.count() if collector else 0}

    @api.get("/review/export")
    def review_export(request: Request):
        """Os casos para revisão num zip (imagens + rótulos YOLO), para corrigir no Roboflow/CVAT."""
        collector = request.app.state.review
        if collector is None:
            raise HTTPException(404, "Coleta de casos para revisão desligada (WASTE_REVIEW=0)")
        return Response(
            collector.export_zip(),
            media_type="application/zip",
            headers={"Content-Disposition": 'attachment; filename="revisao.zip"'},
        )

    from src import rotas_melhorias

    rotas_melhorias.registrar(api)
    app.include_router(api)  # /detect, /impact… como sempre (ESP32, scripts)
    app.include_router(api, prefix="/api")  # a interface web
    if web_dir is not None and (web_dir / "index.html").is_file():
        import mimetypes

        from fastapi.staticfiles import StaticFiles

        # O service worker só registra com JavaScript de verdade (no Windows, o registro às vezes diz text/plain)
        mimetypes.add_type("text/javascript", ".js")
        mimetypes.add_type("application/manifest+json", ".webmanifest")
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


app = create_app()
