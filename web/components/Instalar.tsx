"use client";

import { useEffect, useState } from "react";

type PedidoInstalar = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Instalar o app" (melhoria 10): no Android e no computador (Chrome/Edge), o botão do próprio navegador; no
 *  iPhone, a explicação de como pôr na tela de início. Instalado, abre sem barra de endereço, funciona sem internet
 *  para a busca e as dicas, e aparece em "Compartilhar" para mandar uma foto da galeria. */
export default function Instalar() {
  const [pedido, setPedido] = useState<PedidoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [instalado, setInstalado] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalado(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
    const antes = (e: Event) => { e.preventDefault(); setPedido(e as PedidoInstalar); };
    const depois = () => { setInstalado(true); setPedido(null); };
    window.addEventListener("beforeinstallprompt", antes);
    window.addEventListener("appinstalled", depois);
    return () => { window.removeEventListener("beforeinstallprompt", antes); window.removeEventListener("appinstalled", depois); };
  }, []);

  if (instalado) return null;
  if (pedido) {
    return (
      <p className="small instalar">
        <button className="btn" onClick={async () => { await pedido.prompt(); await pedido.userChoice; setPedido(null); }}>
          Instalar o app V.E.R.D.E.</button>{" "}
        <span className="muted">Abre como aplicativo, funciona sem internet na busca e recebe fotos pelo Compartilhar.</span>
      </p>
    );
  }
  if (ios) {
    return (
      <p className="small muted instalar">Para usar como app no iPhone: toque em <b>Compartilhar</b> (o quadrado com a seta) e
        depois em <b>Adicionar à Tela de Início</b>.</p>
    );
  }
  return null;
}
