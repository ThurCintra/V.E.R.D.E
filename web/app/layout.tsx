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
        <div className="shell">
          <Nav />
          <div className="content"><div className="page">{children}</div></div>
        </div>
      </body>
    </html>
  );
}
