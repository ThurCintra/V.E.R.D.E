"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const ICON = {
  separar: "M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6",
  impacto: "M12 21c-4.5-2-7-6-7-10a7 7 0 0 1 14 0c0 4-2.5 8-7 10zM12 21V10",
  ensinar: "M3 9l9-5 9 5-9 5-9-5zM7 11.5V16c0 1.5 2.5 3 5 3s5-1.5 5-3v-4.5",
  onde: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
  atividades: "M4 4h16v12H4zM8 20h8M12 16v4M8 9l2 2 4-4",
  mapa: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  grupo: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5",
  sobre: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5",
};

const LINKS = [
  { href: "/", label: "Separar", icon: ICON.separar },
  { href: "/onde-jogar/", label: "Onde jogar?", icon: ICON.onde },
  { href: "/mapa/", label: "Onde entregar", icon: ICON.mapa },
  { href: "/impacto/", label: "Impacto", icon: ICON.impacto },
  { href: "/atividades/", label: "Atividades", icon: ICON.atividades },
  { href: "/grupo/", label: "Turma", icon: ICON.grupo },
  { href: "/ensinar/", label: "Ensinar", icon: ICON.ensinar },
  { href: "/metodologia/", label: "Como funciona", icon: ICON.sobre },
];

const ESCALAS = [0.9, 1, 1.15, 1.3, 1.5];

/** Letra maior/menor e alto contraste, guardados no aparelho. */
function Acessibilidade() {
  const [escala, setEscala] = useState(1);
  const [contraste, setContraste] = useState(false);
  useEffect(() => {
    try {
      setEscala(Number(localStorage.getItem("verde-escala")) || 1);
      setContraste(localStorage.getItem("verde-contraste") === "1");
    } catch { /* sem localStorage: fica o padrão */ }
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = `${escala * 100}%`;
    document.documentElement.dataset.contraste = contraste ? "alto" : "";
    try {
      localStorage.setItem("verde-escala", String(escala));
      localStorage.setItem("verde-contraste", contraste ? "1" : "0");
    } catch { /* idem */ }
  }, [escala, contraste]);
  const i = ESCALAS.indexOf(escala);
  return (
    <div className="a11y" role="group" aria-label="Tamanho da letra e contraste">
      <button onClick={() => setEscala(ESCALAS[Math.max(0, i - 1)])} disabled={i <= 0} aria-label="Diminuir a letra">A−</button>
      <button onClick={() => setEscala(ESCALAS[Math.min(ESCALAS.length - 1, i + 1)])} disabled={i >= ESCALAS.length - 1}
        aria-label="Aumentar a letra">A+</button>
      <button onClick={() => setContraste(!contraste)} aria-pressed={contraste} aria-label="Alto contraste">◐</button>
    </div>
  );
}

/** Trilho de navegação: à esquerda no computador, embaixo no celular. */
export default function Nav() {
  const path = usePathname();
  // Avisa a API que a página está aberta: o aplicativo de Windows fecha quando ninguém mais está usando
  useEffect(() => {
    api.ping();
    const id = setInterval(api.ping, 5000);
    return () => clearInterval(id);
  }, []);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace(/\/$/, "")));
  return (
    <nav className="rail" aria-label="Menu">
      <Link href="/" aria-label="V.E.R.D.E., início"><img className="mark" src="/icone.svg" alt="" /></Link>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={active(l.href) ? "active" : ""} aria-current={active(l.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
            strokeLinejoin="round" aria-hidden><path d={l.icon} /></svg>
          {l.label}
        </Link>
      ))}
      <Acessibilidade />
      <span className="stripe" aria-hidden />
    </nav>
  );
}
