import type { Lixeira } from "@/lib/categorias";

/** O ícone de uma lixeira (traço na cor do texto). */
export function Icone({ l, size = 22 }: { l: Lixeira; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: "none" }}>
      <path d={l.icon} />
    </svg>
  );
}

/** Fundo de uma lixeira: a cor com o padrão por cima (para quem não distingue cores). */
export function fundo(l: Lixeira): React.CSSProperties {
  return { background: l.textura === "none" ? l.hex : `${l.textura}, ${l.hex}`, color: l.ink };
}

/** Selo pequeno: ícone + nome da lixeira, na cor e com o padrão. */
export function Selo({ l, curto = false }: { l: Lixeira; curto?: boolean }) {
  return (
    <span className="selo" style={fundo(l)} title={`Lixeira ${l.bin} (${l.padrao})`}>
      <Icone l={l} size={16} />
      {curto ? l.name.split("/")[0] : `Lixeira ${l.bin} · ${l.name}`}
    </span>
  );
}
