"""Perguntas em texto livre ou por voz: "posso jogar pote de margarina sujo no reciclável?" (melhoria 2).

A interface já responde sozinha, sem internet, com as fichas do catálogo que combinam com a pergunta. Quando o
servidor tem ``GEMINI_API_KEY``, ele também pede ao Gemini uma resposta curta e conversada, **usando só essas
fichas como base** (o modelo não inventa regra nova). Se a pergunta não tem ficha, a resposta manda conferir com
a cooperativa ou a prefeitura: na dúvida, não jogue no reciclável.

Nada da pergunta é guardado.
"""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass

from src.embalagens import LIXEIRAS

log = logging.getLogger(__name__)

MAX_PERGUNTA = 300
MAX_FICHAS = 5
CAMPOS_FICHA = ("nome", "lixeira", "antes", "porque", "partes", "varia")

PROMPT = """Você é o assistente do V.E.R.D.E., que ajuda brasileiros a separar o lixo para a coleta seletiva
(cores da CONAMA 275/2001: plástico vermelho, papel azul, metal amarelo, vidro verde, orgânico/rejeito marrom; e o
Descarte especial, laranja, para pilha, eletrônico, lâmpada, remédio e óleo, que vão para ponto de entrega).

Responda a pergunta abaixo em português simples, em no máximo 3 frases, para alguém sem conhecimento técnico.
Use APENAS as fichas do catálogo abaixo como fonte. Se elas não respondem a pergunta, diga que não tem certeza e
oriente a perguntar à cooperativa ou à prefeitura ("na dúvida, não jogue no reciclável"). Se a ficha diz que
varia de cidade para cidade, avise. Não invente regras, nomes de lugares nem números.

Fichas do catálogo (JSON):
{fichas}

Pergunta: {pergunta}"""


@dataclass
class Resposta:
    resposta: str
    lixeira: str | None
    fonte: str  # "gemini"


def _fichas_limpas(fichas: list[dict]) -> list[dict]:
    limpas = []
    for f in fichas[:MAX_FICHAS]:
        item = {k: f[k] for k in CAMPOS_FICHA if f.get(k) not in (None, "", False)}
        if item.get("nome") and item.get("lixeira") in LIXEIRAS:
            limpas.append({k: (str(v)[:300] if isinstance(v, str) else v) for k, v in item.items()})
    return limpas


class Assistente:
    def __init__(self, client=None, model: str | None = None):
        self.model = model or os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        self.client = client
        if client is None and (key := os.environ.get("GEMINI_API_KEY", "").strip()):
            try:
                from google import genai

                self.client = genai.Client(api_key=key)
            except ImportError:
                log.warning("GEMINI_API_KEY definida, mas o pacote google-genai não está instalado")

    @property
    def ligado(self) -> bool:
        return self.client is not None

    def responder(self, pergunta: str, fichas: list[dict]) -> Resposta | None:
        """A resposta do Gemini, ou None sem chave ou se a chamada falhar (a interface fica com a resposta local)."""
        pergunta = " ".join((pergunta or "").split())[:MAX_PERGUNTA]
        if not self.ligado or len(pergunta) < 3:
            return None
        from typing import Literal

        from pydantic import BaseModel, Field

        class Saida(BaseModel):
            resposta: str = Field(description="resposta curta, até 3 frases, em português")
            lixeira: Literal["Plástico", "Papel", "Metal", "Vidro", "Orgânico/Rejeito", "Descarte especial",
                             "não sei"]

        try:
            from google.genai import types

            config = types.GenerateContentConfig(response_mime_type="application/json", response_schema=Saida,
                                                 temperature=0.2)
        except ImportError:
            config = None
        prompt = PROMPT.format(fichas=json.dumps(_fichas_limpas(fichas), ensure_ascii=False), pergunta=pergunta)
        try:
            r = self.client.models.generate_content(model=self.model, contents=[prompt], config=config)
            saida = Saida(**json.loads(r.text))
        except Exception as err:
            log.warning("Assistente (Gemini) falhou: %s", err)
            return None
        return Resposta(saida.resposta.strip(), None if saida.lixeira == "não sei" else saida.lixeira, "gemini")
