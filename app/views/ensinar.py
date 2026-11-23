"""Ensinar o sistema: as correções guardadas e o botão de re-treino."""

import streamlit as st

import ui
from src import paths
from src.corrections import MIN_CORRECTIONS, CorrectionStore, previous_model_path, restore_previous, retrain

EPOCHS = 8  # rodadas de re-treino: o que deu o melhor resultado nos testes (cerca de 1 minuto cada)

ui.hero("Ensinar o sistema", "Quando o V.E.R.D.E. errar, toque em Corrigir no item. Cada correção vira um exemplo, "
                             "e com eles o sistema aprende a acertar mais.")

if paths.PUBLIC:  # no site, o re-treino trocaria o modelo de todos os visitantes e ocuparia o servidor por minutos
    ui.public_notice("No site público, as correções valem só para a foto na tela, e o re-treino fica desligado.")
    st.stop()

store = CorrectionStore(paths.CORRECTIONS_DIR)
summary = store.summary()
usable = len(store.items())

c = st.columns(3)
for col, value, label, icon in (
    (c[0], summary["total"], "exemplos guardados", "📚"),
    (c[1], summary["errors"], "erros corrigidos", "✏️"),
    (c[2], summary["total"] - summary["errors"], "acertos confirmados", "👍"),
):
    ui.stat(col, str(value), label, icon)
st.write("")

with st.container(border=True):
    if usable < MIN_CORRECTIONS:
        st.progress(usable / MIN_CORRECTIONS, f"{usable} de {MIN_CORRECTIONS} exemplos para poder treinar")
    st.caption("Leva alguns minutos no seu computador. O modelo novo só entra em uso se acertar pelo menos tanto "
               "quanto o atual.")
    if st.button("Treinar com as minhas correções", type="primary", disabled=usable < MIN_CORRECTIONS,
                 width="stretch", icon=":material/school:"):
        bar = st.progress(0.0, "Preparando os exemplos...")
        try:
            result = retrain(
                store, epochs=EPOCHS,
                on_epoch=lambda e, total: bar.progress(e / total, f"Aprendendo... rodada {e} de {total}"),
            )
        except Exception as err:  # mostra o erro em vez de derrubar a página
            bar.empty()
            st.error(f"Não foi possível treinar: {err}")
        else:
            bar.progress(1.0, "Pronto")
            if result.accepted:
                st.success("Pronto! O sistema agora usa o que você ensinou.")
                ui.reload_engine()  # o motor recarrega com o modelo novo, em segundo plano
            else:
                st.warning("O modelo novo não ficou melhor que o atual, então o atual foi mantido. Corrija mais "
                           "exemplos, de objetos variados, e tente de novo.")
    if previous_model_path().is_file() and st.button("Voltar ao modelo anterior", help="Desfaz o último treino.",
                                                     icon=":material/undo:", type="tertiary"):
        restore_previous()
        ui.reload_engine()
        st.success("Modelo anterior restaurado.")

with st.expander("Para quem quer ir além"):
    collector = ui.review()
    if collector is not None:
        n = collector.count()
        st.markdown(f"O sistema guardou **{n}** foto(s) em que ficou em dúvida, já marcadas, para corrigir num "
                    "rotulador (Roboflow, CVAT) e treinar o detector.")
        if n:
            st.download_button("Baixar casos duvidosos (.zip)", collector.export_zip(), "revisao.zip",
                               "application/zip", icon=":material/download:")
    det = ui.get_detector(wait=False)
    if det is not None:
        st.caption(f"Detector: `{det.model_path.name}` ({det.backend}) · especialista de textura: "
                   f"`{det.texture_name or 'desligado'}`")
