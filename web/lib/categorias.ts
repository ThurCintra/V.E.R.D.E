// As 5 lixeiras da coleta seletiva (CONAMA 275/2001), as mesmas de src/recycling.py.
export const CATEGORIAS = [
  { name: "Plástico", bin: "vermelha", hex: "#D62828", ink: "#FFFFFF" },
  { name: "Papel", bin: "azul", hex: "#1D4ED8", ink: "#FFFFFF" },
  { name: "Metal", bin: "amarela", hex: "#F2C200", ink: "#16211B" },
  { name: "Vidro", bin: "verde", hex: "#2A9D3A", ink: "#FFFFFF" },
  { name: "Orgânico/Rejeito", bin: "marrom", hex: "#7B4A1E", ink: "#FFFFFF" },
] as const;

export const NAO_RESIDUO = "Não é resíduo";
export const OPCOES = [...CATEGORIAS.map((c) => c.name), NAO_RESIDUO];

export function categoria(name: string) {
  return CATEGORIAS.find((c) => c.name === name);
}

export function br(value: number, decimals = 1) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
