# Pesquisa com quem vai usar: versão 2

> Escrita a partir das correções da fase 8 do plano de implementação e revisada por quem mantém o projeto em
> 7/12/2026. A versão 1 foi respondida por agentes de IA (simulação), não por pessoas: esta é a primeira que vai
> para pessoas reais. Ela é respondida **no próprio site**, na página `/pesquisa`, e as respostas ficam só no
> servidor do V.E.R.D.E. (SQLite), nunca num serviço de terceiros.

**Tempo estimado:** 8 a 12 minutos. Cada bloco pode ser pulado inteiro ("este bloco não é para mim").
**Piloto:** 20 a 30 respostas por bloco (escola, cooperativa, prefeitura), antes de qualquer conclusão.

## Antes de começar: consentimento

Texto na tela, antes da 1ª pergunta:

> Esta pesquisa ajuda a melhorar o V.E.R.D.E., um aplicativo gratuito que ajuda a separar o lixo. Responder leva
> uns 10 minutos. Não pedimos nome, e-mail ou endereço. Você pode parar quando quiser.

**C1. O que podemos fazer com as suas respostas?** (uma opção)
- Usar para melhorar o aplicativo e publicar só os números somados com as outras respostas
- Usar só nesta análise e apagar depois (até 90 dias)
- Não usar: quero só ver as perguntas

**C2. Qual a sua idade?** Menos de 12 · 12 a 17 · 18 ou mais
- Menos de 12: a pesquisa não continua ("Obrigado! Esta pesquisa é para quem tem 12 anos ou mais").
- 12 a 17: aparece "Peça para um responsável ler isto com você". As perguntas de texto livre e o município **não
  aparecem**.

Como apagar: cada envio gera um código de 6 letras. Com ele, a própria pessoa apaga as respostas na página
`/pesquisa` (opção "Apagar minhas respostas"), sem falar com ninguém. Prazo de guarda: **12 meses** a partir do envio;
quem escolheu "só nesta análise" tem as respostas apagadas em **90 dias**. O servidor apaga sozinho.

## Bloco A: quem é você (todos)

**A1. Como você chegou ao V.E.R.D.E.?** (várias) Escola · Condomínio · Empresa · Cooperativa ·
Prefeitura · Coletivo/ONG/pesquisador(a) · Sozinho(a) · Outro

**A2. Na sua rua, a coleta seletiva...** Passa com regularidade · Existe, mas não passa com regularidade ·
Não existe · Não sei

**A3. Em que aparelho você usaria?** (várias) Celular Android · iPhone · Computador Windows · Computador da escola
ou do trabalho · Não uso celular/computador

**A4. Município** (lista com busca, não texto livre; só para 18 ou mais) · Prefiro não dizer

## Bloco B: o aplicativo na prática (quem testou)

**B0. Você testou o V.E.R.D.E.?** Sim · Não → pula para o bloco C

**B1. O que você fotografou mais?** Um objeto por foto · Vários objetos juntos (uma cena) · Os dois

**B2. Dos itens que você testou, quantos foram para a lixeira certa?**
Quase todos · Mais da metade · Mais ou menos metade · Menos da metade · Quase nenhum · Não sei/não conferi

**B3. Foto de UM objeto: o acerto foi...** (mesma escala de B2, com "não testei")

**B4. Foto com VÁRIOS objetos: o acerto foi...** (mesma escala de B2, com "não testei")

**B5. Quando o aplicativo disse "não tenho certeza", você...** Achou útil · Achou chato · Não vi essa mensagem

**B6. Se o aplicativo errar 1 em cada 3 itens, ainda serve para você?** Sim · Só com as dicas de descarte ·
Não · Não sei

**B7. O que faria você parar de usar?** (texto livre, opcional)

## Bloco C: escola (professores e gestão escolar)

**C1. Quantos aparelhos a turma teria para usar ao mesmo tempo?** Nenhum · 1 (do professor) · 1 por grupo ·
1 por aluno

**C2. A escola tem internet na sala?** Sempre · Às vezes · Não

**C3. Qual destas você usaria em aula?** (várias) Quiz · Arrastar para a lixeira · Pré/pós-teste ·
Modo projetor · Material para imprimir · Relatório da turma · Nenhuma

**C4. O relatório da turma ajudaria você a...** (texto livre, opcional)

## Bloco D: cooperativas e catadores

**D1. O aplicativo fortalece ou ameaça o trabalho da cooperativa?** Fortalece · Nem um nem outro · Ameaça ·
Depende de como for usado · Não sei
- D1a. Por quê? (texto livre, opcional)

**D2. A sua cooperativa aceitaria aparecer no mapa?** Sim · Prefiro não aparecer · Precisamos conversar antes

**D3. O que mais chega errado na esteira?** (texto livre)

**D4. Vocês topariam ceder fotos para medir o aplicativo (sem treinar com elas)?** Sim · Não · Talvez

## Bloco E: prefeituras, empresas e condomínios

**E1. Quem pagaria a hospedagem de um servidor próprio?** Prefeitura · Empresa/condomínio · Universidade ·
Ninguém: tem que ser grátis · Não sei

**E2. Quais números você precisa?** (várias) Itens por lixeira · Por bairro/andar/setor · Mês a mês ·
Taxa de contaminação · Itens que mais confundem · Nenhum

**E3. Em que formato?** (várias) Página na internet · PDF · Planilha (CSV/Excel) · Power BI/API

## Fim

**F1. Algo que não perguntamos e deveríamos?** (texto livre, opcional)

Tela final: o código para apagar as respostas e o link para o resultado agregado (quando sair, em
`docs/pesquisa/`).

---

## O que mudou da versão 1

| Versão 1 | Versão 2 | Por quê |
|----------|----------|---------|
| Nota de 0 a 10 | Acerto por item (B2–B4) | Nota mistura gosto com acerto |
| Foto e cena juntas | Separadas (B3, B4) | O acerto é muito diferente nos dois casos |
| Sem "não sei" | "Não sei/não testei" em todas | Evita chute |
| Sem coletivos/ONGs | Opção própria (A1) | Faltava esse público |
| Coleta "existe/não existe" | "Existe, mas não passa com regularidade" (A2) | Caso comum |
| Consentimento sim/não | Três opções, prazo e como apagar (C1) | LGPD e o que os perfis pediram |
| Cidade em texto livre para todos | Lista; nada para menores (A4, C2) | Dado de criança (LGPD art. 14) |
| Sem tempo informado | 8–12 min e blocos puláveis | Desistência no meio |

Perguntas novas: B6, B7, A3, E1 e D1, como pedido na fase 8.
