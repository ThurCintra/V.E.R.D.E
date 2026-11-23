"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/lib/api";

const ICON = {
  separar: "M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6",
  impacto: "M12 21c-4.5-2-7-6-7-10a7 7 0 0 1 14 0c0 4-2.5 8-7 10zM12 21V10",
  ensinar: "M3 9l9-5 9 5-9 5-9-5zM7 11.5V16c0 1.5 2.5 3 5 3s5-1.5 5-3v-4.5",
};

const LINKS = [
  { href: "/", label: "Separar", icon: ICON.separar },
  { href: "/impacto/", label: "Impacto", icon: ICON.impacto },
  { href: "/ensinar/", label: "Ensinar", icon: ICON.ensinar },
];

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
        <Link key={l.href} href={l.href} className={active(l.href) ? "active" : ""}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
            strokeLinejoin="round" aria-hidden><path d={l.icon} /></svg>
          {l.label}
        </Link>
      ))}
      <span className="stripe" aria-hidden />
    </nav>
  );
}
