import type { Metadata } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "V.E.R.D.E.",
  description: "Tire uma foto do lixo e veja em qual das 5 lixeiras da coleta seletiva vai cada item.",
  icons: { icon: "/icone.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <a className="pular" href="#conteudo">Pular para o conteúdo</a>
        <div className="shell">
          <Nav />
          <main className="content" id="conteudo"><div className="page">{children}</div></main>
        </div>
      </body>
    </html>
  );
}
