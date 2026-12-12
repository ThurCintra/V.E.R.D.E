// Catálogo de descarte: para cada item, a lixeira, o que fazer antes de jogar e o que costuma confundir.
// Funciona sem internet (vai junto com a página) e alimenta a busca "Onde jogar?" e a dica de cada item detectado.
//
// Fontes: CONAMA 275/2001 (cores), PNRS (Lei 12.305/2010, logística reversa) e orientações de cooperativas e do
// CEMPRE. O destino de alguns itens depende do município e de quem compra o material da cooperativa: esses vêm com
// `varia: true` e o aviso "confira a regra da sua cidade". Rascunho a revisar com uma cooperativa (plano, item 1.1).

import { CATEGORIAS, ESPECIAL, type Lixeira } from "./categorias";

export type ItemDescarte = {
  id: string;
  nome: string;
  /** Outros nomes, para a busca */
  outros?: string[];
  lixeira: string;
  /** O que fazer antes de jogar */
  antes?: string;
  /** O porquê, ou o que costuma confundir */
  porque?: string;
  /** Costuma confundir (parece reciclável e não é, ou o contrário) */
  pegadinha?: boolean;
  /** O destino muda de cidade para cidade */
  varia?: boolean;
  /** Partes que vão para lixeiras diferentes */
  partes?: string;
  /** Rótulos do detector (COCO, TrashNet, vocabulário aberto) que mostram esta ficha */
  labels?: string[];
  /** Sugerida por um visitante e aprovada na revisão (biblioteca colaborativa) */
  comunidade?: boolean;
  /** Se a regra sugerida vale só numa cidade */
  cidade?: string;
};

const PLASTICO = "Plástico", PAPEL = "Papel", METAL = "Metal", VIDRO = "Vidro", REJEITO = "Orgânico/Rejeito";
const ESP = ESPECIAL.name;
const ESPECIAL_ANTES = "Não jogue no lixo comum nem na coleta seletiva: leve a um ponto de entrega (lojas que vendem o produto são obrigadas a receber, pela logística reversa).";

export const DESCARTE: ItemDescarte[] = [
  // ---------------------------------------------------------------- Plástico
  { id: "garrafa-pet", nome: "Garrafa PET", outros: ["garrafa de refrigerante", "garrafa de água", "garrafa plástica"],
    lixeira: PLASTICO, antes: "Esvazie, amasse e feche com a tampa (ou ponha a tampa à parte, também no plástico).",
    labels: ["bottle", "plastic bottle", "pet bottle", "plastic"] },
  { id: "tampinha-plastica", nome: "Tampinha de plástico", outros: ["tampa de garrafa"], lixeira: PLASTICO,
    antes: "Pode ir junto da garrafa. Muitas escolas e ONGs juntam tampinhas para projetos.",
    labels: ["bottle cap", "plastic lid"] },
  { id: "copo-descartavel", nome: "Copo descartável de plástico", outros: ["copinho", "copo plástico"],
    lixeira: PLASTICO, antes: "Esvazie e empilhe os copos, um dentro do outro.", labels: ["cup", "plastic cup"] },
  { id: "pote-plastico", nome: "Pote de plástico", outros: ["pote de sorvete", "pote de margarina", "marmita"],
    lixeira: PLASTICO, antes: "Raspe a sobra de comida e passe uma água rápida. Não precisa ficar brilhando.",
    labels: ["bowl", "plastic container"] },
  { id: "pote-iogurte", nome: "Pote de iogurte", lixeira: PLASTICO, antes: "Raspe e passe uma água. A tampinha de alumínio vai no metal.",
    partes: "Tampa de alumínio no metal, pote no plástico.", labels: ["yogurt cup"] },
  { id: "sacola-plastica", nome: "Sacola plástica", outros: ["sacolinha de mercado", "saco plástico"], lixeira: PLASTICO,
    antes: "Junte várias sacolas dentro de uma só, para não voarem na triagem.", labels: ["plastic bag"] },
  { id: "frasco-limpeza", nome: "Frasco de produto de limpeza", outros: ["detergente", "amaciante", "água sanitária", "xampu"],
    lixeira: PLASTICO, antes: "Esvazie bem e enxágue. Não misture restos de produtos diferentes.", labels: ["detergent bottle"] },
  { id: "talher-descartavel", nome: "Talher descartável", outros: ["garfo de plástico", "colher de plástico", "faca de plástico"],
    lixeira: PLASTICO, antes: "Limpe a sobra de comida. Talher de metal de verdade vai no metal.", labels: ["fork", "knife", "spoon"] },
  { id: "canudo", nome: "Canudo de plástico", lixeira: PLASTICO,
    porque: "É tão pequeno que quase sempre se perde na triagem. Melhor evitar.", labels: ["plastic straw"] },
  { id: "isopor-limpo", nome: "Isopor limpo", outros: ["EPS", "isopor de eletrodoméstico", "bandeja de isopor"],
    lixeira: PLASTICO, varia: true, pegadinha: true,
    antes: "Só limpo e seco. Bandeja de carne ou de comida, suja, vai no rejeito.",
    porque: "É reciclável, mas muitas cooperativas não têm quem compre. Confira se a sua aceita.", labels: ["styrofoam"] },
  { id: "embalagem-plastica", nome: "Embalagem plástica de produto", outros: ["embalagem de biscoito", "plástico filme", "embalagem de arroz"],
    lixeira: PLASTICO, antes: "Sacuda as migalhas. Se for brilhante por dentro (prateada), veja \"embalagem de salgadinho\".",
    labels: ["plastic wrapper"] },
  { id: "escova-dentes", nome: "Escova de dentes", lixeira: REJEITO, pegadinha: true,
    porque: "Mistura plásticos diferentes e cerdas; quase nenhuma cooperativa recicla.", labels: ["toothbrush"] },
  { id: "brinquedo-plastico", nome: "Brinquedo de plástico", outros: ["bola", "frisbee"], lixeira: PLASTICO, varia: true,
    antes: "Se ainda funciona, doe. Tire pilhas e baterias (descarte especial).", labels: ["frisbee", "sports ball"] },

  // ---------------------------------------------------------------- Papel
  { id: "papelao", nome: "Caixa de papelão", outros: ["papelão", "caixa de entrega"], lixeira: PAPEL,
    antes: "Desmonte e achate a caixa. Pode deixar a fita adesiva.", labels: ["cardboard", "cardboard box"] },
  { id: "jornal-revista", nome: "Jornal e revista", lixeira: PAPEL, antes: "Seco. Não precisa tirar os grampos.",
    labels: ["newspaper", "magazine"] },
  { id: "folha", nome: "Folha de papel", outros: ["caderno", "papel de escritório", "papel amassado"], lixeira: PAPEL,
    antes: "Seca e sem comida. Caderno pode ir inteiro; a espiral de metal, se der, vai no metal.",
    labels: ["paper", "crumpled paper"] },
  { id: "livro", nome: "Livro", lixeira: PAPEL, antes: "Se ainda está bom, doe para uma biblioteca ou escola.", labels: ["book"] },
  { id: "caixa-leite", nome: "Caixa de leite ou de suco", outros: ["longa vida", "tetra pak", "caixinha"], lixeira: PAPEL,
    antes: "Esvazie, enxágue, abra as pontas e achate.",
    porque: "É papel com plástico e alumínio, mas vai no papel: as fábricas separam as camadas.",
    labels: ["milk carton", "juice carton"] },
  { id: "caixa-ovos", nome: "Caixa de ovos de papelão", lixeira: PAPEL, varia: true,
    porque: "A fibra é curta e algumas cooperativas não aceitam. Também serve para compostagem.", labels: ["egg carton"] },
  { id: "saco-papel", nome: "Saco de papel", outros: ["saco de pão"], lixeira: PAPEL,
    antes: "Sem farelo nem gordura. Saco engordurado vai no rejeito.", labels: ["paper bag"] },
  { id: "copo-papel", nome: "Copo de papel", lixeira: REJEITO, pegadinha: true, varia: true,
    porque: "Tem uma película de plástico por dentro, e poucas cooperativas aceitam. Confira na sua cidade.",
    labels: ["paper cup"] },
  { id: "papel-engordurado", nome: "Papel engordurado", outros: ["caixa de pizza suja", "guardanapo sujo", "papel de pão com gordura"],
    lixeira: REJEITO, pegadinha: true,
    antes: "Caixa de pizza: a parte limpa (a tampa) pode ir no papel; a parte com gordura vai no rejeito.",
    porque: "A gordura não sai na reciclagem e estraga o lote inteiro de papel.", labels: ["pizza box"] },
  { id: "papel-toalha", nome: "Papel-toalha e guardanapo usados", outros: ["lenço de papel", "papel higiênico"],
    lixeira: REJEITO, pegadinha: true, porque: "As fibras são curtas e estão sujas: não dá para reciclar.",
    labels: ["used tissue"] },
  { id: "papel-foto", nome: "Foto, papel plastificado, adesivo e papel carbono", lixeira: REJEITO, pegadinha: true,
    porque: "Têm química ou plástico grudados no papel." },

  // ---------------------------------------------------------------- Metal
  { id: "lata-aluminio", nome: "Lata de alumínio", outros: ["latinha", "lata de refrigerante", "lata de cerveja"],
    lixeira: METAL, antes: "Esvazie e amasse. O lacre pode ficar na lata.",
    labels: ["aluminum can", "soda can", "metal"] },
  { id: "lata-aco", nome: "Lata de conserva", outros: ["lata de milho", "lata de sardinha", "lata de leite em pó"],
    lixeira: METAL, antes: "Raspe e passe uma água. Cuidado com a borda cortante: dobre a tampa para dentro.",
    labels: ["tin can", "food can"] },
  { id: "tampa-metal", nome: "Tampa de metal", outros: ["tampinha de cerveja", "tampa de pote de vidro"], lixeira: METAL,
    antes: "Separe do pote de vidro.", labels: ["metal lid"] },
  { id: "papel-aluminio", nome: "Papel-alumínio e marmitex de alumínio", lixeira: METAL,
    antes: "Limpo e amassado como uma bola. Sujo de gordura vai no rejeito.", labels: ["aluminum foil"] },
  { id: "aerossol", nome: "Lata de aerossol", outros: ["desodorante", "spray", "inseticida"], lixeira: METAL, varia: true,
    antes: "Só totalmente vazia. Não fure nem amasse: pode explodir.", labels: ["aerosol can"] },
  { id: "panela", nome: "Panela, talher de metal e ferramenta", outros: ["sucata", "prego", "parafuso"], lixeira: METAL,
    antes: "Se ainda funciona, doe. Sucata grande vai para o ecoponto ou ferro-velho.", labels: ["metal scrap", "scissors"] },
  { id: "guarda-chuva", nome: "Guarda-chuva quebrado", lixeira: METAL, varia: true,
    antes: "Separe o pano (rejeito) da armação (metal), se der.", partes: "Armação no metal, tecido no rejeito.",
    labels: ["umbrella"] },

  // ---------------------------------------------------------------- Vidro
  { id: "garrafa-vidro", nome: "Garrafa de vidro", outros: ["garrafa de cerveja", "garrafa de vinho", "long neck"],
    lixeira: VIDRO, antes: "Esvazie e tire a tampa (metal ou plástico, cada uma na sua lixeira). Não quebre.",
    partes: "Tampa no metal ou no plástico, garrafa no vidro.",
    labels: ["glass bottle", "wine bottle", "beer bottle", "glass"] },
  { id: "pote-vidro", nome: "Pote de vidro", outros: ["vidro de conserva", "pote de geleia", "vidro de palmito"],
    lixeira: VIDRO, antes: "Raspe e passe uma água. A tampa de metal vai no metal.", labels: ["glass jar"] },
  { id: "copo-vidro", nome: "Copo e taça de vidro", lixeira: VIDRO, varia: true,
    porque: "Copo comum vai no vidro; cristal e vidro temperado (copo americano costuma ser) nem sempre. Na dúvida, pergunte.",
    labels: ["wine glass", "drinking glass"] },
  { id: "vidro-quebrado", nome: "Vidro quebrado", outros: ["caco de vidro"], lixeira: VIDRO,
    antes: "Embrulhe em jornal ou ponha numa caixa e escreva \"VIDRO\": protege quem faz a coleta.",
    labels: ["broken glass"] },
  { id: "espelho", nome: "Espelho, vidro temperado e vidro de janela", outros: ["box de banheiro", "tampo de mesa"],
    lixeira: REJEITO, pegadinha: true, varia: true,
    antes: "Embrulhe bem. Pedaço grande vai para o ecoponto ou entulho.",
    porque: "A composição é diferente do vidro de embalagem e atrapalha a reciclagem dele." },
  { id: "ceramica", nome: "Cerâmica, porcelana e louça", outros: ["prato quebrado", "xícara", "azulejo", "vaso de barro"],
    lixeira: REJEITO, pegadinha: true, antes: "Embrulhe se estiver quebrada.",
    porque: "Parece vidro, mas não derrete junto: um caco estraga uma fornada de vidro novo.", labels: ["vase"] },
  { id: "lampada", nome: "Lâmpada", outros: ["lâmpada fluorescente", "lâmpada LED", "lâmpada econômica"], lixeira: ESP,
    pegadinha: true, antes: ESPECIAL_ANTES + " Não quebre: a fluorescente tem mercúrio.",
    porque: "Não é vidro comum. A fluorescente tem mercúrio; a de LED tem eletrônica." },

  // ---------------------------------------------------------------- Orgânico
  { id: "resto-comida", nome: "Resto de comida", outros: ["sobra", "casca", "borra de café", "folhas", "comida"],
    lixeira: REJEITO, antes: "Se puder, faça compostagem. Senão, num saco separado do reciclável.",
    labels: ["banana", "apple", "orange", "broccoli", "carrot", "sandwich", "hot dog", "pizza", "donut", "cake",
      "food waste", "banana peel", "fruit", "apple core", "vegetable", "leftover food"] },
  { id: "planta", nome: "Planta, folhas e galhos", lixeira: REJEITO,
    antes: "Ótimo para compostagem. Galho grande: poda é recolhida à parte em muitas cidades.", varia: true,
    labels: ["potted plant"] },

  // ---------------------------------------------------------------- Rejeito (parece reciclável e não é)
  { id: "salgadinho", nome: "Embalagem de salgadinho", outros: ["pacote de bolacha prateado", "embalagem metalizada", "sachê", "café a vácuo"],
    lixeira: REJEITO, pegadinha: true, varia: true,
    porque: "É plástico com alumínio grudado (multicamada): quase nenhuma cooperativa vende. Algumas aceitam, confira.",
    labels: ["crisp packet", "chips bag"] },
  { id: "capsula-cafe", nome: "Cápsula de café", lixeira: REJEITO, pegadinha: true, varia: true,
    antes: "Algumas marcas recebem de volta na loja (logística reversa). Veja na embalagem.",
    porque: "Alumínio ou plástico com pó de café dentro: a cooperativa não consegue separar." },
  { id: "bituca", nome: "Bituca de cigarro", lixeira: REJEITO, antes: "Apagada, num pote fechado.",
    porque: "Tem substâncias tóxicas; nunca jogue no chão ou no ralo.", labels: ["cigarette butt", "cigarette"] },
  { id: "fralda", nome: "Fralda e absorvente", lixeira: REJEITO, labels: ["diaper"] },
  { id: "esponja", nome: "Esponja de cozinha e palha de aço", lixeira: REJEITO, pegadinha: true,
    porque: "Suja e de materiais misturados." },
  { id: "isopor-sujo", nome: "Bandeja de isopor suja", outros: ["bandeja de carne", "marmita de isopor"], lixeira: REJEITO,
    pegadinha: true, porque: "Comida e sangue contaminam: ninguém compra." },
  { id: "acrilico", nome: "Acrílico, adesivo e etiqueta", lixeira: REJEITO, pegadinha: true, varia: true },
  { id: "roupa", nome: "Roupa, sapato e tecido", outros: ["pano", "gravata", "bicho de pelúcia"], lixeira: REJEITO, varia: true,
    antes: "Se ainda dá para usar, doe. Muitas lojas e bazares recolhem tecido para reaproveitar.",
    labels: ["tie", "teddy bear", "shoe"] },
  { id: "rejeito-geral", nome: "Rejeito em geral", lixeira: REJEITO, labels: ["trash"],
    antes: "O que está sujo, misturado ou não tem reciclagem. Na dúvida entre reciclável e rejeito, prefira o rejeito: um item errado estraga o lote." },

  // ---------------------------------------------------------------- Itens compostos
  { id: "copo-tampa", nome: "Copo de café ou de milk-shake com tampa", lixeira: REJEITO, varia: true,
    partes: "Tampa e canudo no plástico; o copo de papel (com película) no rejeito, salvo se a sua cooperativa aceitar.",
    antes: "Separe as partes." },
  { id: "pote-rotulo", nome: "Pote com rótulo", lixeira: PLASTICO,
    partes: "Não precisa tirar o rótulo: a fábrica separa. Só esvazie e passe uma água." },
  { id: "blister", nome: "Cartela de remédio", outros: ["blister"], lixeira: ESP, pegadinha: true,
    antes: "Cartela vazia: rejeito na maioria das cidades. Com comprimidos dentro: leve à farmácia (descarte de remédio)." },

  // ---------------------------------------------------------------- Descarte especial
  { id: "pilha", nome: "Pilha e bateria", outros: ["bateria de celular", "bateria de relógio"], lixeira: ESP,
    antes: ESPECIAL_ANTES + " Muitos supermercados têm um coletor de pilhas.",
    porque: "Têm metais pesados que contaminam o solo e a água.", labels: ["battery"] },
  { id: "celular", nome: "Celular e carregador", lixeira: ESP, antes: ESPECIAL_ANTES + " Apague os seus dados antes.",
    labels: ["cell phone"] },
  { id: "eletronico", nome: "Eletrônico pequeno", outros: ["controle remoto", "mouse", "teclado", "fone", "cabo", "notebook"],
    lixeira: ESP, antes: ESPECIAL_ANTES + " Tire as pilhas antes.", labels: ["remote", "mouse", "keyboard", "laptop"] },
  { id: "remedio", nome: "Remédio vencido", outros: ["medicamento", "comprimido", "xarope"], lixeira: ESP,
    antes: "Leve a uma farmácia com coletor de medicamentos. Não jogue na pia nem no vaso." },
  { id: "oleo", nome: "Óleo de cozinha usado", lixeira: ESP,
    antes: "Espere esfriar, guarde numa garrafa PET fechada e leve a um ponto de coleta de óleo. Nunca na pia.",
    porque: "Um litro de óleo pode contaminar milhares de litros de água." },
  { id: "tinta", nome: "Tinta, solvente e veneno", outros: ["lata de tinta", "thinner", "agrotóxico"], lixeira: ESP,
    antes: "Na embalagem original e fechada, para o ecoponto ou a loja." },
  { id: "termometro", nome: "Termômetro de mercúrio", lixeira: ESP, antes: "Num pote fechado, para a farmácia ou o ecoponto." },
];

const NORMAL = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** A lixeira de uma ficha (Lixeira com cor, ícone e padrão). */
export function lixeiraDe(item: ItemDescarte): Lixeira {
  return [...CATEGORIAS, ESPECIAL].find((l) => l.name === item.lixeira) ?? CATEGORIAS[4];
}

/** Busca por nome ou sinônimo, sem acento e sem diferenciar maiúsculas. Os que começam com o texto vêm primeiro. */
export function buscar(texto: string, max = 12, extras: ItemDescarte[] = []): ItemDescarte[] {
  const q = NORMAL(texto);
  if (q.length < 2) return [];
  const palavras = q.split(/\s+/);
  const pontos = (it: ItemDescarte) => {
    const nomes = [it.nome, ...(it.outros ?? [])].map(NORMAL);
    if (nomes.some((n) => n === q)) return 3;
    if (nomes.some((n) => n.startsWith(q))) return 2;
    if (nomes.some((n) => palavras.every((p) => n.includes(p)))) return 1;
    return 0;
  };
  return [...DESCARTE, ...extras].map((it) => ({ it, p: pontos(it) })).filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p).slice(0, max).map((x) => x.it);
}

const POR_LABEL = new Map<string, ItemDescarte>();
for (const it of DESCARTE) for (const l of it.labels ?? []) if (!POR_LABEL.has(l)) POR_LABEL.set(l, it);

/** A dica de um item detectado: pela classe do detector; se não houver, a dica geral da lixeira. */
export function dicaPara(label: string, lixeira: string): ItemDescarte | undefined {
  const it = POR_LABEL.get(label);
  if (it && it.lixeira === lixeira) return it;
  return DICA_GERAL[lixeira];
}

/** Quando o objeto tem uma ficha que manda para outra lixeira (caixa de pizza engordurada, copo de papel…), o aviso. */
export function alertaPara(label: string, lixeira: string): string | undefined {
  const it = POR_LABEL.get(label);
  if (!it || it.lixeira === lixeira) return undefined;
  const l = lixeiraDe(it);
  return `Se for ${it.nome.toLowerCase()}: lixeira ${l.bin} (${l.name}).${it.porque ? " " + it.porque : ""}`;
}

const DICA_GERAL: Record<string, ItemDescarte> = {
  [PLASTICO]: { id: "g-plastico", nome: "Plástico", lixeira: PLASTICO, antes: "Esvazie, passe uma água rápida e amasse. Tampa também vai no plástico." },
  [PAPEL]: { id: "g-papel", nome: "Papel", lixeira: PAPEL, antes: "Seco e sem gordura. Caixas, desmontadas e achatadas." },
  [METAL]: { id: "g-metal", nome: "Metal", lixeira: METAL, antes: "Esvazie e amasse as latas. Dobre bordas cortantes para dentro." },
  [VIDRO]: { id: "g-vidro", nome: "Vidro", lixeira: VIDRO, antes: "Sem tampa e sem quebrar. Vidro quebrado: embrulhe em jornal." },
  [REJEITO]: { id: "g-rejeito", nome: "Orgânico e rejeito", lixeira: REJEITO, antes: "Comida: compostagem, se puder. Separe do reciclável, em outro saco." },
  [ESP]: { id: "g-especial", nome: "Descarte especial", lixeira: ESP, antes: ESPECIAL_ANTES },
};
