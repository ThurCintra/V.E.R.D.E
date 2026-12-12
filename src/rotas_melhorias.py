"""Rotas das melhorias vindas da comparação com projetos semelhantes (código de barras, perguntas, biblioteca
colaborativa, entregas, relatório de embalagens e metas coletivas). ``src/api.py`` chama :func:`registrar`.

Moderação (aprovar fichas e embalagens ensinadas pelos visitantes): no aplicativo local, livre; no site público,
só com o cabeçalho ``X-Admin-Key`` igual a ``WASTE_ADMIN_KEY`` (sem essa variável, ninguém modera no site).
"""

from __future__ import annotations

import csv
import io
import os
import secrets

from fastapi import APIRouter, File, Header, HTTPException, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from src import paths
from src.assistente import Assistente
from src.embalagens import Embalagens
from src.entregas import DESTINOS, Entregas
from src.grupos import METAS
from src.sugestoes import Sugestoes


class PerguntaIn(BaseModel):
    pergunta: str = Field(max_length=600)
    fichas: list[dict] = Field(default_factory=list, max_length=10)


class ParteIn(BaseModel):
    parte: str = Field(max_length=60)
    lixeira: str


class EnsinarIn(BaseModel):
    codigo: str = Field(max_length=20)
    nome: str = Field(max_length=200)
    marca: str | None = Field(default=None, max_length=100)
    partes: list[ParteIn] = Field(max_length=10)


class SugestaoIn(BaseModel):
    nome: str = Field(max_length=200)
    lixeira: str
    antes: str | None = Field(default=None, max_length=600)
    porque: str | None = Field(default=None, max_length=600)
    outros: str | None = Field(default=None, max_length=300)
    cidade: str | None = Field(default=None, max_length=100)


class DecisaoIn(BaseModel):
    aprovar: bool


class EntregaIn(BaseModel):
    destino: str
    lixeira: str
    peso_kg: float
    lugar: str | None = Field(default=None, max_length=200)
    grupo: str | None = Field(default=None, max_length=40)


class MetaIn(BaseModel):
    tipo: str
    alvo: float
    prazo: str | None = None
    descricao: str | None = Field(default=None, max_length=200)


def iniciar(state) -> None:
    """Cria os objetos no estado do app (chamado no lifespan, depois do banco)."""
    from src.api import Limite

    state.embalagens = Embalagens(state.db)
    state.sugestoes = Sugestoes(state.db)
    state.entregas = Entregas(state.db)
    state.assistente = Assistente()
    state.limite_perguntas = Limite(por_minuto=12, chaves="")
    state.limite_contribuicoes = Limite(por_minuto=6, chaves="")


def _ip(request: Request) -> str:
    return request.client.host if request.client else "?"


def _moderador(chave: str | None) -> None:
    if not paths.PUBLIC:
        return
    esperada = os.environ.get("WASTE_ADMIN_KEY", "")
    if not (esperada and chave and secrets.compare_digest(esperada, chave)):
        raise HTTPException(403, "Só quem mantém o projeto pode revisar (chave X-Admin-Key)")


def registrar(api: APIRouter) -> None:
    # ------------------------------------------------------------ código de barras (melhoria 1)
    @api.get("/embalagem/{codigo}")
    def embalagem(request: Request, codigo: str):
        """O que fazer com cada parte da embalagem: biblioteca da comunidade, Open Food Facts ou palpite pelo nome."""
        try:
            return request.app.state.embalagens.consultar(codigo)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err

    @api.post("/embalagem/ler")
    async def ler_embalagem(request: Request, file: UploadFile = File(...)):
        """Lê o código de barras de uma foto (para navegadores sem leitor de código, como o Chrome no Windows)."""
        from src.detector import load_image
        from src.embalagens import ler_codigo

        request.app.state.limite.confere(_ip(request), request.headers.get("x-api-key"))
        dados = await file.read()
        if len(dados) > 12 * 1024 * 1024:
            raise HTTPException(413, "Foto grande demais (máximo 12 MB)")
        try:
            imagem = load_image(dados)
        except Exception as err:
            raise HTTPException(400, "Não consegui abrir a foto") from err
        codigo = await run_in_threadpool(ler_codigo, imagem)
        if codigo is None:
            raise HTTPException(404, "Não achei um código de barras na foto. Aproxime e deixe o código reto e nítido.")
        return await run_in_threadpool(request.app.state.embalagens.consultar, codigo)

    @api.post("/embalagem/ensinar")
    def ensinar_embalagem(request: Request, body: EnsinarIn):
        """Um visitante descreve a embalagem; fica pendente até a revisão."""
        request.app.state.limite_contribuicoes.confere(_ip(request), None)
        try:
            id_ = request.app.state.embalagens.ensinar(body.codigo, body.nome, body.marca,
                                                        [p.model_dump() for p in body.partes])
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"id": id_, "status": "pendente"}

    # ------------------------------------------------------------ relatório de embalagens (melhoria 6)
    @api.get("/embalagens/relatorio")
    def relatorio_embalagens(request: Request):
        """Por marca: consultas, quantas sem informação da embalagem e quantas com parte no rejeito."""
        return request.app.state.embalagens.relatorio()

    @api.get("/embalagens/relatorio.csv")
    def relatorio_embalagens_csv(request: Request):
        rel = request.app.state.embalagens.relatorio()
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";")
        w.writerow(["marca", "consultas", "sem_informacao", "com_rejeito", "varias_lixeiras", "taxa_duvida"])
        for m in rel["marcas"]:
            w.writerow([m["marca"], m["consultas"], m["sem_informacao"], m["com_rejeito"], m["varias_lixeiras"],
                        str(m["taxa_duvida"]).replace(".", ",")])
        return Response("﻿" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": 'attachment; filename="embalagens-por-marca.csv"'})

    # ------------------------------------------------------------ perguntas (melhoria 2)
    @api.post("/pergunta")
    async def pergunta(request: Request, body: PerguntaIn):
        """Resposta conversada (Gemini), com base só nas fichas que a interface achou. Sem chave: resposta nula,
        e a interface fica com a resposta local."""
        assistente = request.app.state.assistente
        if not assistente.ligado:
            return {"resposta": None, "lixeira": None, "fonte": "local"}
        request.app.state.limite_perguntas.confere(_ip(request), None)
        r = await run_in_threadpool(assistente.responder, body.pergunta, body.fichas)
        if r is None:
            return {"resposta": None, "lixeira": None, "fonte": "local"}
        return {"resposta": r.resposta, "lixeira": r.lixeira, "fonte": r.fonte}

    # ------------------------------------------------------------ biblioteca colaborativa (melhoria 4)
    @api.post("/sugestoes")
    def sugerir(request: Request, body: SugestaoIn):
        request.app.state.limite_contribuicoes.confere(_ip(request), None)
        try:
            id_ = request.app.state.sugestoes.sugerir(**body.model_dump())
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"id": id_, "status": "pendente"}

    @api.get("/sugestoes")
    def sugestoes_aprovadas(request: Request):
        """As fichas sugeridas e já aprovadas (a busca "Onde jogar?" junta com o catálogo)."""
        return request.app.state.sugestoes.aprovadas()

    @api.get("/moderacao")
    def moderacao(request: Request, x_admin_key: str | None = Header(default=None)):
        _moderador(x_admin_key)
        st = request.app.state
        return {"fichas": st.sugestoes.pendentes(), "embalagens": st.embalagens.pendentes()}

    @api.post("/moderacao/fichas/{id_}")
    def decidir_ficha(request: Request, id_: int, body: DecisaoIn, x_admin_key: str | None = Header(default=None)):
        _moderador(x_admin_key)
        if not request.app.state.sugestoes.decidir(id_, body.aprovar):
            raise HTTPException(404, "Sugestão não encontrada ou já revisada")
        return {"ok": True}

    @api.post("/moderacao/embalagens/{id_}")
    def decidir_embalagem(request: Request, id_: int, body: DecisaoIn, x_admin_key: str | None = Header(default=None)):
        _moderador(x_admin_key)
        if not request.app.state.embalagens.decidir(id_, body.aprovar):
            raise HTTPException(404, "Embalagem não encontrada ou já revisada")
        return {"ok": True}

    # ------------------------------------------------------------ entregas (melhoria 5)
    @api.get("/entregas/destinos")
    def destinos():
        return DESTINOS

    @api.post("/entregas")
    def registrar_entrega(request: Request, body: EntregaIn):
        st = request.app.state
        grupo = None
        if body.grupo:
            achado = st.grupos.achar(body.grupo)
            if achado is None:
                raise HTTPException(404, "Grupo não encontrado: confira o código")
            grupo = achado["codigo"]
        try:
            id_ = st.entregas.registrar(body.destino, body.lixeira, body.peso_kg, body.lugar, grupo)
        except ValueError as err:
            raise HTTPException(400, str(err)) from err
        return {"id": id_}

    @api.get("/entregas")
    def resumo_entregas(request: Request, days: int | None = None):
        from src.api import _period

        resumo = request.app.state.entregas.resumo(_period(days))
        if paths.PUBLIC:
            resumo["ultimas"] = []  # no site público, só os totais
        return resumo

    # ------------------------------------------------------------ metas coletivas (melhoria 7)
    @api.get("/grupos/metas/tipos")
    def tipos_meta():
        return METAS

    @api.get("/grupos/{codigo}/meta")
    def ver_meta(request: Request, codigo: str):
        grupos = request.app.state.grupos
        if grupos.achar(codigo) is None:
            raise HTTPException(404, "Grupo não encontrado: confira o código")
        return {"meta": grupos.meta(codigo)}

    @api.put("/grupos/{codigo}/meta")
    def definir_meta(request: Request, codigo: str, body: MetaIn, x_chave_grupo: str | None = Header(default=None)):
        grupos = request.app.state.grupos
        if grupos.achar(codigo) is None:
            raise HTTPException(404, "Grupo não encontrado: confira o código")
        if not grupos.confere_chave(codigo, x_chave_grupo):
            raise HTTPException(403, "Chave do grupo errada")
        try:
            return {"meta": grupos.definir_meta(codigo, body.tipo, body.alvo, body.prazo, body.descricao)}
        except ValueError as err:
            raise HTTPException(400, str(err)) from err

    @api.delete("/grupos/{codigo}/meta")
    def apagar_meta(request: Request, codigo: str, x_chave_grupo: str | None = Header(default=None)):
        grupos = request.app.state.grupos
        if not grupos.confere_chave(codigo, x_chave_grupo):
            raise HTTPException(403, "Chave do grupo errada")
        grupos.apagar_meta(codigo)
        return {"meta": None}
