"use client";

import { useEffect, useState } from "react";
import { esvaziarFila, pendentes } from "@/lib/fila";
import { conferirAviso } from "@/lib/aviso";

/** Registra o service worker (site instalável e offline), mostra quando está sem internet e manda a fila de
 * registros quando a conexão volta. */
export default function Offline() {
  const [online, setOnline] = useState(true);
  const [fila, setFila] = useState(0);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    conferirAviso().catch(() => undefined);  // o aviso da coleta, se estiver na hora
    const atualizar = async () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) await esvaziarFila();
      setFila(pendentes());
    };
    atualizar();
    const id = setInterval(() => setFila(pendentes()), 3000);
    window.addEventListener("online", atualizar);
    window.addEventListener("offline", atualizar);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", atualizar);
      window.removeEventListener("offline", atualizar);
    };
  }, []);

  if (online && !fila) return null;
  return (
    <p className="offline" role="status">
      {online
        ? `Enviando ${fila} ${fila === 1 ? "item guardado" : "itens guardados"} sem internet...`
        : <>Sem internet. A busca <a href="/onde-jogar/">Onde jogar?</a> e as dicas continuam funcionando
          {fila ? `; ${fila} ${fila === 1 ? "item registrado será enviado" : "itens registrados serão enviados"} quando a conexão voltar` : ""}.</>}
    </p>
  );
}
