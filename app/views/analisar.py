"""Página principal: enviar ou tirar uma foto (ou vídeo) e ver em qual lixeira vai cada item."""

import tempfile
import time
from pathlib import Path

import cv2
import streamlit as st

import ui
from src import paths
from src.detector import load_image
from src.live import LiveSession
from src.paths import DATA_DIR
from src.pipeline import WastePipeline
from src.recycling import CATEGORIES, label_pt

EXAMPLE = DATA_DIR / "mesa_garrafas_banana.jpg"
DISPLAY_FPS = 20  # a tela da câmera contínua; a análise roda no ritmo dela, em paralelo
SOURCES = [":material/upload: Enviar arquivo", ":material/photo_camera: Tirar foto",
           ":material/videocam: Câmera contínua"]
if paths.PUBLIC:  # a câmera contínua é a do computador que roda o sistema: no site, a do servidor (que não tem)
    SOURCES = SOURCES[:2]

ui.hero("Analisar resíduos", "Envie ou tire uma foto: o V.E.R.D.E. mostra em qual lixeira vai cada item.")
ui.engine_status()
source = st.pills("Como você quer analisar?", SOURCES, default=SOURCES[0], required=True, key="fonte",
                  label_visibility="collapsed")


def analyze_video(data: bytes, name: str) -> None:
    if not st.button("Analisar vídeo", type="primary", icon=":material/play_arrow:"):
        return
    with tempfile.NamedTemporaryFile(suffix=Path(name).suffix) as tmp:
        tmp.write(data)
        tmp.flush()
        cap = cv2.VideoCapture(tmp.name)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
        cap.release()
        every_n = 3  # 1 em cada 3 quadros: o rastreamento acompanha os objetos entre eles
        pipeline = WastePipeline(ui.detector(), db=ui.db(), source="video")
        progress, frame_slot = st.progress(0.0, "Analisando..."), st.empty()
        for result in pipeline.process_video(tmp.name, every_n=every_n):
            progress.progress(min(1.0, (result.index + 1) * every_n / total), "Analisando...")
            if result.index % 5 == 0 or result.new_items:
                frame_slot.image(ui.rgb(result.annotated), width="stretch", output_format="JPEG")
        progress.progress(1.0, "Pronto")
    counts = {name: pipeline.counts.get(name, 0) for name in CATEGORIES}
    st.markdown(f"#### {sum(counts.values())} itens no vídeo (cada objeto contado uma vez)")
    ui.chips(counts)
    st.success("Registrado! Os números aparecem em **Meu impacto**.")


def live_loop(session: LiveSession, frame_slot, counts_slot, items_slot) -> None:
    """Mostra a câmera a ~20 quadros por segundo com as caixas da última análise (que roda em paralelo) e
    atualiza a lista ao lado uma vez por segundo."""
    last_list = 0.0
    while True:
        started = time.monotonic()
        view = session.view()
        if view is not None:
            frame_slot.image(ui.rgb(view), width="stretch", output_format="JPEG")
        if session.error:
            st.error(f"A análise parou: {session.error}")
            return
        if not session.running:
            st.info("A câmera parou de enviar imagens.")
            return
        now = time.monotonic()
        if now - last_list >= 1.0:
            last_list = now
            result, counts = session.result, session.pipeline.counts
            with counts_slot.container():
                ui.section("Contados até agora")
                ui.chips({name: counts.get(name, 0) for name in CATEGORIES})
            with items_slot.container():
                for d in result.detections if result else []:
                    with st.container(border=True):
                        st.markdown(
                            f"**{d.tracker_id}. {label_pt(d.label).capitalize()}** · "
                            f"<span class='verde-muted'>{d.category}</span>" + ui.prob_bar(d) + ui.scan_note(d),
                            unsafe_allow_html=True,
                        )
        time.sleep(max(0.0, 1 / DISPLAY_FPS - (time.monotonic() - started)))


if source == SOURCES[0]:
    upload = st.file_uploader(
        "Escolha uma foto ou vídeo", type=["jpg", "jpeg", "png", "webp", "bmp", "mp4", "avi", "mov", "mkv"],
        label_visibility="collapsed",
    )
    if upload is None:
        if st.button("Experimentar com uma foto de exemplo", icon=":material/auto_awesome:", type="tertiary",
                     disabled=not EXAMPLE.is_file()):
            st.session_state["exemplo"] = True
        if st.session_state.get("exemplo"):
            data = EXAMPLE.read_bytes()
            ui.show_result(load_image(data), ui.image_key(data), "imagem")
        else:
            st.write("")
            ui.legend()
            if paths.PUBLIC:
                st.caption(f"Versão online de demonstração. A câmera contínua e o re-treino com as suas correções "
                           f"ficam no [aplicativo para Windows]({paths.DESKTOP_APP_URL}).")
    elif upload.type.startswith("image"):
        st.session_state["exemplo"] = False
        data = upload.getvalue()
        ui.show_result(load_image(data), ui.image_key(data), "imagem")
    else:
        analyze_video(upload.getvalue(), upload.name)

elif source == SOURCES[1]:
    shot = st.camera_input("Aponte a câmera para o resíduo", label_visibility="collapsed")
    if shot is not None:
        data = shot.getvalue()
        ui.show_result(load_image(data), ui.image_key(data), "ao-vivo")

else:
    st.caption("Analisa sem parar a câmera deste computador. Cada objeto é contado uma vez e entra no seu impacto.")
    running = st.toggle("Ligar a câmera")
    cam = "0"
    if not running:
        with st.expander("Usar outra câmera"):
            cam = st.text_input("Câmera", "0", help="0 é a primeira webcam, 1 a segunda... ou o endereço RTSP de "
                                                    "uma câmera IP.", key="camera")
    cam = st.session_state.get("camera", cam)
    video_col, list_col = st.columns([1.4, 1], gap="large")
    frame_slot = video_col.empty()
    counts_slot, items_slot = list_col.empty(), list_col.empty()
    if running:
        pipeline = WastePipeline(ui.detector(), db=ui.db(), source="ao-vivo", review=ui.review())
        old = st.session_state.pop("sessao_ao_vivo", None)
        if old is not None:  # de uma execução anterior da página que não terminou direito
            old.stop()
        try:
            session = LiveSession(pipeline, cam)
        except ValueError:
            st.error("Não consegui abrir essa câmera. Confira se ela está ligada ou tente outro número.")
        else:
            st.session_state["sessao_ao_vivo"] = session
            try:
                live_loop(session, frame_slot, counts_slot, items_slot)
            finally:  # a chave desligada reexecuta a página e interrompe o loop: a câmera é liberada aqui
                session.stop()
                st.session_state.pop("sessao_ao_vivo", None)
