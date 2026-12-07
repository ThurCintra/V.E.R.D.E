// Pesquisa v2 (fase 8): as perguntas de docs/pesquisa/questionario-v2.md. Os ids das opções são o que vai para o
// servidor (src/pesquisa.py); os textos são só da tela.

export type Opcao = { id: string; texto: string };
export type Pergunta =
  | { id: string; tipo: "um" | "varios"; texto: string; opcoes: Opcao[]; seNao?: string }
  | { id: string; tipo: "texto"; texto: string; adulto: true };
export type Bloco = { id: string; titulo: string; para: string; perguntas: Pergunta[] };

const o = (...pares: [string, string][]): Opcao[] => pares.map(([id, texto]) => ({ id, texto }));
const ACERTO = o(["quase_todos", "Quase todos"], ["mais_metade", "Mais da metade"], ["metade", "Mais ou menos metade"],
  ["menos_metade", "Menos da metade"], ["quase_nenhum", "Quase nenhum"], ["nao_sei", "Não sei/não conferi"]);

export const BLOCOS: Bloco[] = [
  { id: "A", titulo: "Quem é você", para: "todo mundo", perguntas: [
    { id: "chegou", tipo: "varios", texto: "Como você chegou ao V.E.R.D.E.?", opcoes: o(["escola", "Escola"], ["condominio", "Condomínio"],
      ["empresa", "Empresa"], ["cooperativa", "Cooperativa"], ["prefeitura", "Prefeitura"], ["coletivo", "Coletivo/ONG/pesquisador(a)"],
      ["sozinho", "Sozinho(a)"], ["outro", "Outro"]) },
    { id: "coleta", tipo: "um", texto: "Na sua rua, a coleta seletiva...", opcoes: o(["regular", "Passa com regularidade"],
      ["irregular", "Existe, mas não passa com regularidade"], ["nao_existe", "Não existe"], ["nao_sei", "Não sei"]) },
    { id: "aparelho", tipo: "varios", texto: "Em que aparelho você usaria?", opcoes: o(["android", "Celular Android"], ["iphone", "iPhone"],
      ["windows", "Computador Windows"], ["compartilhado", "Computador da escola ou do trabalho"], ["nenhum", "Não uso celular/computador"]) },
    { id: "municipio", tipo: "texto", texto: "Seu município (opcional; não aparece no resultado público)", adulto: true },
  ] },
  { id: "B", titulo: "O aplicativo na prática", para: "quem testou", perguntas: [
    { id: "testou", tipo: "um", texto: "Você testou o V.E.R.D.E.?", opcoes: o(["sim", "Sim"], ["nao", "Não"]), seNao: "nao" },
    { id: "fotografou", tipo: "um", texto: "O que você fotografou mais?", opcoes: o(["um", "Um objeto por foto"], ["varios", "Vários objetos juntos"], ["os_dois", "Os dois"]) },
    { id: "acerto", tipo: "um", texto: "Dos itens que você testou, quantos foram para a lixeira certa?", opcoes: ACERTO },
    { id: "acerto_um", tipo: "um", texto: "Foto de UM objeto: o acerto foi...", opcoes: [...ACERTO, { id: "nao_testei", texto: "Não testei" }] },
    { id: "acerto_varios", tipo: "um", texto: "Foto com VÁRIOS objetos: o acerto foi...", opcoes: [...ACERTO, { id: "nao_testei", texto: "Não testei" }] },
    { id: "incerteza", tipo: "um", texto: "Quando o aplicativo disse \"não tenho certeza\", você...", opcoes: o(["util", "Achou útil"], ["chato", "Achou chato"], ["nao_vi", "Não vi essa mensagem"]) },
    { id: "erra_1_em_3", tipo: "um", texto: "Se o aplicativo errar 1 em cada 3 itens, ainda serve para você?", opcoes: o(["sim", "Sim"],
      ["so_com_dicas", "Só com as dicas de descarte"], ["nao", "Não"], ["nao_sei", "Não sei"]) },
    { id: "parar", tipo: "texto", texto: "O que faria você parar de usar? (opcional)", adulto: true },
  ] },
  { id: "C", titulo: "Escola", para: "professores e gestão escolar", perguntas: [
    { id: "aparelhos", tipo: "um", texto: "Quantos aparelhos a turma teria para usar ao mesmo tempo?", opcoes: o(["nenhum", "Nenhum"],
      ["um", "1 (do professor)"], ["grupo", "1 por grupo"], ["aluno", "1 por aluno"]) },
    { id: "internet", tipo: "um", texto: "A escola tem internet na sala?", opcoes: o(["sempre", "Sempre"], ["as_vezes", "Às vezes"], ["nao", "Não"]) },
    { id: "usaria", tipo: "varios", texto: "Qual destas você usaria em aula?", opcoes: o(["quiz", "Quiz"], ["arraste", "Arrastar para a lixeira"],
      ["pre_pos", "Pré/pós-teste"], ["projetor", "Modo projetor"], ["imprimir", "Material para imprimir"], ["relatorio", "Relatório da turma"], ["nenhuma", "Nenhuma"]) },
    { id: "relatorio_ajuda", tipo: "texto", texto: "O relatório da turma ajudaria você a... (opcional)", adulto: true },
  ] },
  { id: "D", titulo: "Cooperativas e catadores", para: "quem trabalha com triagem", perguntas: [
    { id: "ameaca", tipo: "um", texto: "O aplicativo fortalece ou ameaça o trabalho da cooperativa?", opcoes: o(["fortalece", "Fortalece"],
      ["nenhum", "Nem um nem outro"], ["ameaca", "Ameaça"], ["depende", "Depende de como for usado"], ["nao_sei", "Não sei"]) },
    { id: "por_que", tipo: "texto", texto: "Por quê? (opcional)", adulto: true },
    { id: "mapa", tipo: "um", texto: "A sua cooperativa aceitaria aparecer no mapa?", opcoes: o(["sim", "Sim"], ["nao", "Prefiro não aparecer"], ["conversar", "Precisamos conversar antes"]) },
    { id: "chega_errado", tipo: "texto", texto: "O que mais chega errado na esteira?", adulto: true },
    { id: "fotos", tipo: "um", texto: "Vocês topariam ceder fotos para medir o aplicativo (sem treinar com elas)?", opcoes: o(["sim", "Sim"], ["nao", "Não"], ["talvez", "Talvez"]) },
  ] },
  { id: "E", titulo: "Prefeituras, empresas e condomínios", para: "quem decide ou paga", perguntas: [
    { id: "quem_paga", tipo: "um", texto: "Quem pagaria a hospedagem de um servidor próprio?", opcoes: o(["prefeitura", "Prefeitura"],
      ["empresa", "Empresa/condomínio"], ["universidade", "Universidade"], ["gratis", "Ninguém: tem que ser grátis"], ["nao_sei", "Não sei"]) },
    { id: "numeros", tipo: "varios", texto: "Quais números você precisa?", opcoes: o(["por_lixeira", "Itens por lixeira"],
      ["por_local", "Por bairro/andar/setor"], ["mensal", "Mês a mês"], ["contaminacao", "Taxa de contaminação"], ["confundem", "Itens que mais confundem"], ["nenhum", "Nenhum"]) },
    { id: "formato", tipo: "varios", texto: "Em que formato?", opcoes: o(["pagina", "Página na internet"], ["pdf", "PDF"],
      ["planilha", "Planilha (CSV/Excel)"], ["powerbi", "Power BI/API"]) },
    { id: "faltou", tipo: "texto", texto: "Algo que não perguntamos e deveríamos? (opcional)", adulto: true },
  ] },
];

/** O texto de uma opção pelo id, para mostrar o resultado. */
export function textoOpcao(bloco: string, pergunta: string, opcao: string): string {
  const p = BLOCOS.find((b) => b.id === bloco)?.perguntas.find((x) => x.id === pergunta);
  return (p && p.tipo !== "texto" && p.opcoes.find((x) => x.id === opcao)?.texto) || opcao;
}
export function textoPergunta(bloco: string, pergunta: string): string {
  return BLOCOS.find((b) => b.id === bloco)?.perguntas.find((x) => x.id === pergunta)?.texto ?? pergunta;
}
