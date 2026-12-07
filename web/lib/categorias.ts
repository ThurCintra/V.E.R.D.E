// As 5 lixeiras da coleta seletiva (CONAMA 275/2001), as mesmas de src/recycling.py, e o Descarte especial
// (laranja: pilhas, baterias, lâmpadas, eletrônicos, remédios e óleo, que vão para logística reversa).
// Cor nunca sozinha: cada lixeira tem também nome, ícone e um padrão (listras, pontos…) para quem não distingue cores.

export type Lixeira = {
  name: string;
  bin: string;
  hex: string;
  ink: string;
  /** Desenho do ícone (viewBox 0 0 24 24, traço) */
  icon: string;
  /** Nome do padrão, para quem usa leitor de tela */
  padrao: string;
  /** Padrão em CSS, por cima da cor */
  textura: string;
  /** Uma linha: o que vai nesta lixeira */
  resumo: string;
};

const claro = "rgba(255,255,255,0.28)";
const escuro = "rgba(0,0,0,0.22)";

export const CATEGORIAS: readonly Lixeira[] = [
  {
    name: "Plástico", bin: "vermelha", hex: "#D62828", ink: "#FFFFFF",
    icon: "M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3zM8 12h8",
    padrao: "listras inclinadas",
    textura: `repeating-linear-gradient(45deg, ${claro} 0 4px, transparent 4px 12px)`,
    resumo: "garrafas PET, potes, sacolas, embalagens de produtos de limpeza",
  },
  {
    name: "Papel", bin: "azul", hex: "#1D4ED8", ink: "#FFFFFF",
    icon: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8",
    padrao: "linhas deitadas",
    textura: `repeating-linear-gradient(0deg, ${claro} 0 3px, transparent 3px 10px)`,
    resumo: "papelão, jornal, revista, caixas, folhas (limpos e secos)",
  },
  {
    name: "Metal", bin: "amarela", hex: "#F2C200", ink: "#16211B",
    icon: "M6 5c0-1.7 12-1.7 12 0v14c0 1.7-12 1.7-12 0zM6 5c0 1.7 12 1.7 12 0M6 10h12",
    padrao: "pontos",
    textura: `radial-gradient(${escuro} 2px, transparent 2.5px) 0 0 / 10px 10px`,
    resumo: "latas de alumínio e de aço, tampas de metal, papel-alumínio limpo",
  },
  {
    name: "Vidro", bin: "verde", hex: "#2A9D3A", ink: "#FFFFFF",
    icon: "M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 21h8",
    padrao: "quadriculado",
    textura: `repeating-linear-gradient(0deg, ${claro} 0 2px, transparent 2px 10px), repeating-linear-gradient(90deg, ${claro} 0 2px, transparent 2px 10px)`,
    resumo: "garrafas, potes e frascos de vidro (sem tampa)",
  },
  {
    name: "Orgânico/Rejeito", bin: "marrom", hex: "#7B4A1E", ink: "#FFFFFF",
    icon: "M5 19C5 10 11 5 20 4c-1 9-6 15-15 15zM5 19l8-8",
    padrao: "linhas em pé",
    textura: `repeating-linear-gradient(90deg, ${claro} 0 3px, transparent 3px 10px)`,
    resumo: "restos de comida e o que não é reciclável (papel engordurado, fralda, bituca)",
  },
];

export const ESPECIAL: Lixeira = {
  name: "Descarte especial", bin: "laranja", hex: "#E8740C", ink: "#16211B",
  icon: "M7 6h10v15H7zM10 3h4v3M12.5 10l-2 4h3l-2 4",
  padrao: "zigue-zague",
  textura: `repeating-linear-gradient(135deg, ${escuro} 0 3px, transparent 3px 9px), repeating-linear-gradient(45deg, ${escuro} 0 3px, transparent 3px 9px)`,
  resumo: "pilhas, baterias, lâmpadas, eletrônicos, remédios e óleo: ponto de entrega, não a coleta comum",
};

/** As 6 lixeiras que aparecem para quem usa: as 5 da coleta seletiva e o Descarte especial. */
export const LIXEIRAS: readonly Lixeira[] = [...CATEGORIAS, ESPECIAL];

export const NAO_RESIDUO = "Não é resíduo";
export const FORA: Lixeira = {
  name: NAO_RESIDUO, bin: "fora", hex: "#8a938d", ink: "#ffffff",
  icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12",
  padrao: "liso", textura: "none", resumo: "não é lixo (pessoa, mesa, fundo)",
};

/** As classes que os modelos aprendem com as correções (o Descarte especial não é uma delas). */
export const OPCOES = [...CATEGORIAS.map((c) => c.name), NAO_RESIDUO];

export function categoria(name: string) {
  return LIXEIRAS.find((c) => c.name === name);
}

/** "Lixeira vermelha (Plástico)": o nome da lixeira por extenso, para leitor de tela e para a voz. */
export function falaLixeira(l: Lixeira) {
  return l === FORA ? "Não é resíduo" : `lixeira ${l.bin}, ${l.name.replace("/", " ou ")}`;
}

// Certeza em palavras. Abaixo de MEDIA o cartão diz "não tenho certeza" em vez de só mostrar a cor.
export const CERTEZA_ALTA = 0.8;
export const CERTEZA_MEDIA = 0.6;

export function certeza(p: number): { nivel: "alta" | "média" | "baixa"; texto: string } {
  if (p >= CERTEZA_ALTA) return { nivel: "alta", texto: "certeza alta" };
  if (p >= CERTEZA_MEDIA) return { nivel: "média", texto: "certeza média" };
  return { nivel: "baixa", texto: "não tenho certeza" };
}

export function br(value: number, decimals = 1) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
