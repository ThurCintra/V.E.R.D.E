"""Peças compartilhadas pelas páginas do dashboard: recursos em cache, estilo e componentes.

Não há nada para o usuário configurar: o motor usa sempre os ajustes que mais acertaram nos testes, e cada foto é
analisada no modo que serve para ela (um objeto ou vários), decidido sozinho.
"""

from __future__ import annotations

import hashlib
import logging
import os
import threading
import time
import uuid
from dataclasses import replace

import cv2
import streamlit as st

from src import community, paths
from src.corrections import NOT_WASTE, OPTIONS, CorrectionStore
from src.database import Database
from src.detector import DEEP_SCAN_RANGE, Detector, annotate  # leve: o torch só carrega no motor
from src.material import crop
from src.recycling import CATEGORIES, DEFAULT_WEIGHT_G, label_pt
from src.review import ReviewCollector

EMOJI = {"Plástico": "🟥", "Papel": "🟦", "Metal": "🟨", "Vidro": "🟩", "Orgânico/Rejeito": "🟫", NOT_WASTE: "⬜"}


# ---------------------------------------------------------------- motor de IA (carregado em segundo plano)
# Carregar o torch, os modelos e fazer a primeira análise leva de alguns segundos a mais de um minuto (disco frio,
# antivírus). O motor carrega numa thread assim que o dashboard abre; as páginas aparecem na hora e só esperam por
# ele quando vão analisar algo. Fica no módulo (não no st.session_state): é um só por servidor.
log = logging.getLogger(__name__)
_engine: dict = {"detector": None, "error": None, "thread": None, "started": 0.0, "seconds": None}
_engine_lock = threading.Lock()


def _load_engine() -> None:
    started = time.monotonic()
    try:
        if paths.PUBLIC and (approved := community.approved_model()):  # o modelo que você aprovou (Hugging Face)
            os.environ["WASTE_MATERIAL_MODEL"] = str(approved)
        det = Detector.from_env()
        _warm_up(det)
        _engine["detector"] = det
    except Exception as err:  # mostrado na página quando alguém for analisar
        log.exception("Falha ao carregar o motor")
        _engine["error"] = err
    _engine["seconds"] = time.monotonic() - started


def _warm_up(det: Detector) -> None:
    """A primeira análise de um modelo é ~25x mais lenta (preparação interna do PyTorch): faz uma de aquecimento
    com a foto de exemplo, para a primeira do usuário já sair rápida."""
    example = paths.DATA_DIR / "mesa_garrafas_banana.jpg"
    if example.is_file():
        det.detect(example, waste_only=True)
        det.detect(example, waste_only=True, single_item=True)


def start_engine() -> None:
    """Começa a carregar o motor (uma vez por servidor; não espera)."""
    with _engine_lock:
        if _engine["thread"] is None:
            _engine["started"] = time.monotonic()
            _engine["thread"] = threading.Thread(target=_load_engine, name="verde-motor", daemon=True)
            _engine["thread"].start()


def engine_ready() -> bool:
    return _engine["detector"] is not None or _engine["error"] is not None


def get_detector(wait: bool = True) -> Detector | None:
    """O motor. ``wait=False`` devolve None enquanto ele ainda carrega."""
    start_engine()
    if not engine_ready():
        if not wait:
            return None
        with st.spinner("Preparando a IA (só acontece logo depois de abrir o V.E.R.D.E.)..."):
            _engine["thread"].join()
    if _engine["error"] is not None:
        raise RuntimeError(f"Não foi possível carregar a IA: {_engine['error']}") from _engine["error"]
    return _engine["detector"]


def reset_engine() -> None:
    """Espera o carregamento em andamento terminar e descarta o motor (o próximo uso carrega de novo)."""
    thread = _engine["thread"]
    if thread is not None:
        thread.join()
    with _engine_lock:
        _engine.update(detector=None, error=None, thread=None, seconds=None)


def reload_engine() -> None:
    """Recarrega o motor em segundo plano (depois de treinar um modelo novo)."""
    reset_engine()
    start_engine()


def engine_status() -> None:
    """Selo "IA pronta" / "Preparando a IA…", que se atualiza sozinho enquanto o motor carrega."""
    if engine_ready():
        if _engine["error"] is not None:
            st.error(f"⚠️ A IA não carregou: {_engine['error']}")
        return

    @st.fragment(run_every=1.0)
    def waiting():
        if engine_ready():
            st.rerun()  # tira o selo e o relógio da página
        st.markdown(f"<span class='verde-badge'><span class='pulse'></span>Preparando a IA em segundo plano "
                    f"({time.monotonic() - _engine['started']:.0f} s). Pode ir escolhendo a foto.</span>",
                    unsafe_allow_html=True)

    waiting()


# ---------------------------------------------------------------- recursos


@st.cache_resource
def get_db(path: str) -> Database:
    return Database(path)


@st.cache_resource
def get_review(path: str) -> ReviewCollector | None:
    return ReviewCollector.from_env(path)


def db() -> Database:
    return get_db(str(paths.DB_PATH))


def review() -> ReviewCollector | None:
    return get_review(str(paths.REVIEW_DIR))


def public_notice(feature: str) -> None:
    """Aviso de recurso que só existe no aplicativo instalado (no site, ele mudaria o sistema de todos)."""
    st.info(f"{feature} Para usar, instale o [aplicativo para Windows]({paths.DESKTOP_APP_URL}).",
            icon=":material/desktop_windows:")


class _SessionOnlyCorrections:
    """No site público, a correção vale só para a foto na tela: o recorte não fica guardado no servidor."""

    def add(self, *args, **kwargs) -> None:
        return None

    def remove(self, path) -> None:
        pass


def correction_store():
    return _SessionOnlyCorrections() if paths.PUBLIC else CorrectionStore(paths.CORRECTIONS_DIR)


def detector() -> Detector:
    """O motor, sempre com os ajustes que mais acertaram nos testes (não há nada para o usuário calibrar)."""
    return get_detector()


def first_time(key: str) -> bool:
    """True só na primeira vez nesta sessão. O Streamlit reexecuta a página a cada clique: sem isso, a mesma
    foto seria registrada no histórico de novo a cada botão apertado."""
    done = st.session_state.setdefault("_feito", set())
    if key in done:
        return False
    done.add(key)
    return True


def image_key(data: bytes) -> str:
    return hashlib.md5(data).hexdigest()[:12]


def rgb(image_bgr):
    return cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)


def thumbnail(image_bgr, size: int = 160):
    """Miniatura quadrada (o objeto centralizado sobre branco), para a lista de itens ficar alinhada."""
    import numpy as np

    h, w = image_bgr.shape[:2]
    scale = size / max(h, w)
    small = cv2.resize(image_bgr, (max(1, round(w * scale)), max(1, round(h * scale))), interpolation=cv2.INTER_AREA)
    canvas = np.full((size, size, 3), 255, np.uint8)
    y, x = (size - small.shape[0]) // 2, (size - small.shape[1]) // 2
    canvas[y : y + small.shape[0], x : x + small.shape[1]] = small
    return rgb(canvas)


# ---------------------------------------------------------------- visual
# As cores ficam em variáveis CSS, uma versão por tema: o Streamlit escolhe claro ou escuro (pelo sistema do usuário
# ou pelo menu ⋮) e st.context.theme diz qual está em uso.
TOKENS = {
    "light": {
        "surface": "#FFFFFF", "surface-2": "#F3F4F3", "border": "#E1E4E2", "text": "#16211B", "muted": "#5E6762",
        "accent": "#1F7A2E", "accent-soft": "#E7F3E9", "accent-ink": "#1A6527",
        "shadow": "0 1px 2px rgba(22,33,27,.05), 0 4px 16px rgba(22,33,27,.05)", "track": "#E8EAE9",
    },
    "dark": {
        "surface": "#161B18", "surface-2": "#1B211E", "border": "#272E2A", "text": "#E9EFEA", "muted": "#9CA6A0",
        "accent": "#4CC26A", "accent-soft": "#173020", "accent-ink": "#8FE0A5", "shadow": "0 1px 2px rgba(0,0,0,.3)",
        "track": "#262C29",
    },
}
# As 5 lixeiras numa faixa: o sinal da identidade, repetido no selo de cada página
BINS_STRIPE = ("linear-gradient(90deg, #D62828 0 20%, #1D4ED8 20% 40%, #2A9D3A 40% 60%, #F2C200 60% 80%, "
               "#7B4A1E 80% 100%)")

CSS = """
<style>
  .block-container { padding-top: 2.6rem; padding-bottom: 4rem; max-width: 1180px; }
  h1, h2, h3, h4 { letter-spacing: -0.015em; }

  /* Cabeçalho de cada página */
  .verde-hero { margin: 0 0 1.4rem 0; }
  .verde-hero .eyebrow { display: inline-flex; align-items: center; gap: 8px; font-size: .78rem; font-weight: 650;
                         letter-spacing: .06em; text-transform: uppercase; color: var(--v-muted);
                         background: var(--v-surface); border: 1px solid var(--v-border); border-radius: 999px;
                         padding: 4px 12px 4px 8px; margin: 0 0 .7rem 0; }
  .verde-hero .eyebrow::before { content: ""; width: 26px; height: 6px; border-radius: 999px; background: var(--v-bins); }
  .verde-hero h1 { font-size: 2.15rem; line-height: 1.15; margin: 0 0 .35rem 0; padding: 0; }
  .verde-hero p { color: var(--v-muted); font-size: 1.06rem; margin: 0; max-width: 46rem; }

  /* Cartões */
  .verde-card { background: var(--v-surface); border: 1px solid var(--v-border); border-radius: 20px;
                padding: 18px 20px; box-shadow: var(--v-shadow); height: 100%; }
  div[data-testid="stVerticalBlockBorderWrapper"] { border-radius: 20px; }
  div[data-testid="stExpander"] details { border-radius: 16px; background: var(--v-surface); }

  /* Passo a passo */
  .verde-step { display: flex; gap: 14px; align-items: flex-start; }
  .verde-step b { font-size: 1.02rem; }
  .verde-step .n { flex: 0 0 32px; height: 32px; border-radius: 10px; background: var(--v-accent-soft);
                   color: var(--v-accent-ink); display: flex; align-items: center; justify-content: center;
                   font-weight: 750; }
  .verde-step p { margin: .2rem 0 0 0; color: var(--v-muted); font-size: .94rem; line-height: 1.45; }

  /* Lixeira indicada: faixa com a cor da lixeira à esquerda */
  .verde-bin { display: flex; align-items: center; gap: 16px; background: var(--v-surface);
               border: 1px solid var(--v-border); border-radius: 20px; padding: 14px 18px; margin-bottom: 10px;
               box-shadow: var(--v-shadow); }
  .verde-bin .swatch { flex: 0 0 52px; height: 52px; border-radius: 15px; display: flex; align-items: center;
                       justify-content: center; font-weight: 800; font-size: 1.15rem; }
  .verde-bin .small { color: var(--v-muted); font-size: .9rem; margin: 0; }
  .verde-bin .big { font-size: 1.35rem; font-weight: 750; margin: 0; line-height: 1.2; color: var(--v-text); }

  /* Etiquetas das lixeiras */
  .verde-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 14px 0; }
  .verde-chip { display: inline-flex; align-items: center; gap: 7px; background: var(--v-surface);
                border: 1px solid var(--v-border); border-radius: 999px; padding: 5px 13px 5px 10px; font-size: .93rem; }
  .verde-chip .dot { width: 10px; height: 10px; border-radius: 50%; }
  .verde-chip b { color: var(--v-muted); font-weight: 650; }
  .verde-muted { color: var(--v-muted); font-size: .92rem; }
  .verde-section { font-weight: 650; font-size: 1rem; margin: .6rem 0 .5rem 0; }

  /* Números grandes (impacto, exemplos) */
  .verde-stat .icon { width: 38px; height: 38px; border-radius: 12px; background: var(--v-accent-soft);
                      display: flex; align-items: center; justify-content: center; font-size: 1.15rem;
                      margin-bottom: .7rem; }
  .verde-stat .value { font-size: 1.85rem; font-weight: 750; margin: 0; line-height: 1.15; color: var(--v-text);
                       font-variant-numeric: tabular-nums; }
  .verde-stat .label { margin: .15rem 0 0 0; color: var(--v-muted); font-size: .95rem; }
  .verde-stat .eq { margin: .55rem 0 0 0; color: var(--v-accent-ink); font-size: .9rem; font-weight: 550; }

  /* Certeza por material */
  .verde-probbar { display: flex; gap: 2px; height: 8px; border-radius: 999px; overflow: hidden;
                   background: var(--v-track); margin: 8px 0 4px 0; }
  .verde-probbar span { height: 100%; }
  .verde-problabel { font-size: .84rem; color: var(--v-muted); margin: 0 0 6px 0; }
  .verde-scan { background: var(--v-accent-soft); border-radius: 12px; padding: 8px 12px; font-size: .9rem;
                margin: 4px 0 6px 0; }

  /* Selo "Preparando a IA" */
  .verde-badge { display: inline-flex; align-items: center; gap: 8px; font-size: .88rem; color: var(--v-muted);
                 background: var(--v-surface); border: 1px solid var(--v-border); border-radius: 999px;
                 padding: 5px 12px; margin: 0 0 .8rem 0; }
  .verde-badge .pulse { width: 8px; height: 8px; border-radius: 50%; background: #E0B000;
                        animation: verde-pulse 1.2s ease-in-out infinite; }
  @keyframes verde-pulse { 50% { opacity: .3; } }

  /* Botões de escolha quebram linha em vez de rolar para o lado (no celular, sumiam opções) */
  div[data-testid="stButtonGroup"] [role="radiogroup"] { flex-wrap: wrap !important; overflow: visible !important;
                                                          row-gap: 6px; }
  @media (max-width: 640px) {
    .block-container { padding-top: 4.2rem; }
    .verde-hero h1 { font-size: 1.7rem; }
    .verde-card { height: auto; margin-bottom: 10px; }
    .verde-stat .value { font-size: 1.5rem; }
  }
</style>
"""


def theme() -> str:
    """"light" ou "dark", conforme o tema em uso no navegador."""
    kind = getattr(getattr(st.context, "theme", None), "type", None)
    return kind if kind in TOKENS else "light"


def style() -> None:
    tokens = "".join(f"--v-{name}:{value};" for name, value in {**TOKENS[theme()], "bins": BINS_STRIPE}.items())
    st.markdown(f"<style>:root{{{tokens}}}</style>" + CSS, unsafe_allow_html=True)


def hero(title: str, subtitle: str, eyebrow: str = "Coleta seletiva com IA") -> None:
    st.markdown(
        f"<div class='verde-hero'><p class='eyebrow'>{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div>",
        unsafe_allow_html=True,
    )


def section(title: str) -> None:
    st.markdown(f"<p class='verde-section'>{title}</p>", unsafe_allow_html=True)


def stat(col, value: str, label: str, icon: str = "", note: str = "") -> None:
    """Cartão com um número grande: ícone, valor, o que ele é e, opcionalmente, uma comparação."""
    col.markdown(
        "<div class='verde-card verde-stat'>"
        + (f"<div class='icon'>{icon}</div>" if icon else "")
        + f"<p class='value'>{value}</p><p class='label'>{label}</p>"
        + (f"<p class='eq'>{note}</p>" if note else "")
        + "</div>",
        unsafe_allow_html=True,
    )


def steps(items: list[tuple[str, str]]) -> None:
    cols = st.columns(len(items))
    for i, (col, (title, text)) in enumerate(zip(cols, items), start=1):
        col.markdown(
            f"<div class='verde-card verde-step'><div class='n'>{i}</div><div><b>{title}</b><p>{text}</p></div></div>",
            unsafe_allow_html=True,
        )


def bin_card(category: str, count: int | None = None) -> None:
    """A lixeira certa, com a cor dela em destaque: "Lixeira VERMELHA"."""
    cat = CATEGORIES[category]
    ink = "#16211B" if category == "Metal" else "#FFFFFF"  # texto escuro no amarelo
    what = f"{count} {'item' if count == 1 else 'itens'} de {category}" if count else category
    st.markdown(
        f"<div class='verde-bin'><div class='swatch' style='background:{cat.hex};color:{ink}'>{count or ''}</div>"
        f"<div><p class='small'>{what}</p><p class='big'>Lixeira {cat.color_name.upper()}</p></div></div>",
        unsafe_allow_html=True,
    )


def chips(counts: dict[str, int], show_zero: bool = False) -> None:
    html = "".join(
        f"<span class='verde-chip'><span class='dot' style='background:{CATEGORIES[name].hex}'></span>{name}"
        + (f" <b>{n}</b>" if n else "") + "</span>"
        for name, n in counts.items()
        if n or show_zero
    )
    if html:
        st.markdown(f"<div class='verde-chips'>{html}</div>", unsafe_allow_html=True)


def legend() -> None:
    """As 5 lixeiras e suas cores, em linha."""
    chips({name: 0 for name in CATEGORIES}, show_zero=True)


def prob_bar(det) -> str:
    """Barra de certeza por material (cores das lixeiras) + texto: "88% Plástico | 10% Vidro | 2% Metal"."""
    if not det.probs:
        return ""
    ranked = sorted(det.probs.items(), key=lambda kv: -kv[1])
    bar = "".join(
        f"<span style='width:{p * 100:.1f}%;background:{CATEGORIES[c].hex}' title='{c} {p:.0%}'></span>"
        for c, p in ranked if p >= 0.005
    )
    text = " | ".join(f"{p:.0%} {c.split('/')[0]}" for c, p in ranked[:3] if p >= 0.01)
    return f"<div class='verde-probbar'>{bar}</div><p class='verde-problabel'>{text}</p>"


def certainty_bar(det) -> str:
    """A versão simples de ``prob_bar``: a barra por material e só "89% de certeza" embaixo."""
    if not det.probs:
        return ""
    ranked = sorted(det.probs.items(), key=lambda kv: -kv[1])
    bar = "".join(
        f"<span style='width:{p * 100:.1f}%;background:{CATEGORIES[c].hex}' title='{c} {p:.0%}'></span>"
        for c, p in ranked if p >= 0.005
    )
    return f"<div class='verde-probbar'>{bar}</div><p class='verde-problabel'>{ranked[0][1]:.0%} de certeza</p>"


def scan_note(det) -> str:
    if not det.scan:
        return ""
    who = "IA Gemini" if det.scan.source == "gemini" else "análise detalhada"
    return f"<div class='verde-scan'><b>{det.scan.justification}</b><br><small>Deep Scan ({who})</small></div>"


# ---------------------------------------------------------------- resultado de uma foto
AUTO_DEEP_SCAN = True  # itens duvidosos ganham uma segunda análise sozinhos (Deep Scan), só em fotos


def _fmt(name: str) -> str:
    return f"{EMOJI[name]} {name.split('/')[0]}"


def _on_pick(store, image, det, i: int, key: str) -> None:
    """O usuário escolheu outra categoria: guarda a correção (ou desfaz, se voltou à original)."""
    fixes = st.session_state.setdefault(f"fix_{key}", {})
    picked = st.session_state[f"pick_{key}_{i}_{det.category}"]
    if i in fixes:
        store.remove(fixes.pop(i)[1])
    if picked != det.category:
        fixes[i] = (picked, store.add(image, det.box, det.category, picked, det.label, "dashboard"))
        if donating():
            session = st.session_state.setdefault("_sessao", uuid.uuid4().hex)
            uploader().send(crop(image, det.box), det.category, picked, det.label, det.probs, session)


@st.cache_resource
def uploader() -> community.Uploader:
    return community.Uploader()


def donating() -> bool:
    """No site público, com o Hugging Face configurado, se o visitante aceitou doar os recortes que corrige."""
    return paths.PUBLIC and community.enabled() and bool(st.session_state.get("doar"))


def _items_with_corrections(image, detections, key: str):
    """Lista os itens de forma compacta: cada um mostra a lixeira e tem um botão "Corrigir", que abre as categorias.
    Devolve as detecções já corrigidas."""
    fixes = st.session_state.setdefault(f"fix_{key}", {})
    store = correction_store()
    section("Itens encontrados")
    if paths.PUBLIC and community.enabled():
        st.checkbox("Doar o que eu corrigir para ensinar o V.E.R.D.E.", key="doar",
                    help="Vai só o recorte do objeto corrigido, sem a foto inteira e sem nenhum dado seu. As doações "
                         "são revisadas antes de entrarem no modelo.")
    for i, det in enumerate(detections):
        current = fixes.get(i, (det.category,))[0]
        with st.container(border=True):
            thumb, body = st.columns([1, 4], vertical_alignment="center")
            thumb.image(thumbnail(crop(image, det.box)), width=64)
            name = label_pt(det.label).capitalize()
            where = "não é resíduo" if current == NOT_WASTE else current
            note = " · corrigido" if i in fixes and current != det.category else ""
            body.markdown(f"**{i + 1}. {name}** <span class='verde-muted'>· {where}{note}</span>"
                          + certainty_bar(det), unsafe_allow_html=True)
            with body.popover("Corrigir", icon=":material/edit:"):
                st.pills(
                    f"Categoria certa do item {i + 1}", OPTIONS, default=current,
                    # A categoria entra na chave: se o Deep Scan mudar a categoria, o botão marcado acompanha
                    format_func=_fmt, key=f"pick_{key}_{i}_{det.category}", required=True,
                    on_change=_on_pick, args=(store, image, det, i, key),
                )
    pending = [i for i in range(len(detections)) if i not in fixes]
    if pending and not paths.PUBLIC and st.button(
        "Está tudo certo" if len(pending) == len(detections) else f"Os outros {len(pending)} estão certos",
        key=f"ok_{key}", icon=":material/thumb_up:", type="tertiary",
        help="Confirma os itens que você não corrigiu. Isso também ensina o sistema.",
    ):
        for i in pending:
            det = detections[i]
            fixes[i] = (det.category, store.add(image, det.box, det.category, det.category, det.label, "dashboard"))
        st.rerun()

    result = []
    for i, det in enumerate(detections):
        fix = fixes.get(i, (None,))[0]
        if fix == NOT_WASTE:
            continue
        if fix and fix != det.category:
            det = replace(det, category=fix, weight_g=DEFAULT_WEIGHT_G[fix])
        result.append(det)
    return result


def _deep_scan_photo(det, image, detections, data_key: str):
    """Deep Scan nos itens duvidosos de uma foto, guardado por foto para não repetir a cada clique."""
    cache = st.session_state.setdefault(f"scan_{data_key}", {})
    out = []
    for i, d in enumerate(detections):
        confidence = max(d.probs.values()) if d.probs else d.confidence
        if i not in cache and DEEP_SCAN_RANGE[0] <= confidence <= DEEP_SCAN_RANGE[1]:
            with st.spinner(f"Conferindo o item {i + 1} com mais calma..."):
                cache[i] = det.deep_scan(image, d)
        out.append(cache.get(i, d))
    return out


def show_result(image, data_key: str, source: str) -> None:
    """Analisa a foto e mostra: em qual lixeira vai cada item (primeiro), a foto marcada e a lista para corrigir."""
    det = detector()
    detections = det.detect(image, waste_only=True, single_item=None)  # um objeto ou vários: decide sozinho
    if AUTO_DEEP_SCAN and det.scanner is not None:
        detections = _deep_scan_photo(det, image, detections, data_key)
    collector = review()
    if collector and first_time(f"review_{data_key}"):
        collector.maybe_save(image, detections, source)

    st.write("")
    left, right = st.columns([1.15, 1], gap="large")
    if not detections:
        left.image(rgb(image), width="stretch", output_format="JPEG")
        with right, st.container(border=True):
            st.markdown("#### :material/search_off: Não encontrei nenhum resíduo")
            st.markdown("Tente uma foto mais de perto, com o objeto inteiro aparecendo e boa luz.")
        return

    with right:
        answer = st.container()  # a resposta fica no topo, mas depende das correções feitas na lista abaixo
        detections = _items_with_corrections(image, detections, data_key)
    with left:
        boxes = annotate(image, detections, list(range(1, len(detections) + 1)), compact=True)
        st.image(rgb(boxes), width="stretch", output_format="JPEG")
    with answer:
        if not detections:
            st.info("Você marcou todos os itens como \"não é resíduo\".")
            return
        counts = {name: sum(d.category == name for d in detections) for name in CATEGORIES}
        section("Onde jogar")
        for name in (n for n, c in counts.items() if c):
            bin_card(name, counts[name])
        if st.button("Registrar no meu impacto", type="primary", key=f"reg_{data_key}", width="stretch",
                     icon=":material/add_task:"):
            if first_time(f"db_{data_key}"):
                db().add_detections(detections, source=source)
            st.session_state[f"registered_{data_key}"] = True
        if st.session_state.get(f"registered_{data_key}"):
            st.success("Registrado! Os números aparecem em **Meu impacto**.", icon=":material/check_circle:")
        st.write("")
