# Método: ouvir o público com o MiroFish antes de mudar um projeto

Passo a passo, com os prompts prontos, para repetir com outros projetos o que foi feito com o V.E.R.D.E. em 6 e 7
de dezembro de 2026. Troque o que está entre `{{chaves}}`.

```
1. Descrição do projeto  →  2. Simulação no MiroFish  →  3. Perguntas às personas
        →  4. Relatório do que mudar  →  5. Implementar e confirmar com pessoas reais
```

> **Importante.** As personas do MiroFish são **agentes de IA que simulam** os grupos afetados. O que elas dizem
> serve para antecipar reações e organizar hipóteses, **não é dado de pesquisa**. Toda conclusão importante tem
> de ser confirmada com pessoas reais (etapa 5).

> **Modo automático.** Com a skill `pesquisa-mirofish` instalada no Claude Code (`~/.claude/skills/pesquisa-mirofish/`),
> basta mandar o link de um repositório público na conversa: o Claude lê o repositório, escreve a semente, sobe o
> MiroFish, roda a simulação, entrevista as personas e entrega o `plano-de-atualizacoes.md` (etapas 1 a 4), tudo em
> `Desktop\pesquisas\<nome-do-repo>\`. Precisa do `.env` do MiroFish com as chaves preenchidas e do PC ligado
> durante a simulação.

---

## Etapa 1: descrição do projeto (a "semente")

É o único texto que o MiroFish lê sobre o projeto: as personas, o debate e o relatório saem dele. Por isso tem de
ser **honesta**: números como declarados, limites ditos às claras e uma seção do que **não** se sabe. Uma
descrição de marketing gera personas que só elogiam.

**Prompt** (num chat com acesso ao repositório do projeto):

```text
Leia o repositório {{caminho ou link}} e escreva uma descrição do projeto {{NOME}} para servir de semente
numa simulação social (MiroFish). Regras:

- Português do Brasil, linguagem simples, no máximo 4.000 caracteres, em Markdown.
- Só fatos que estão no repositório. Nada de adjetivo de marketing. Números como foram declarados, dizendo de
  onde vêm (ex.: "em fotos de teste com um único objeto").
- Diga os limites e o que ainda erra, com a mesma ênfase dos acertos.
- Seções, nesta ordem:
  1. O que faz
  2. Como funciona (sem jargão)
  3. Como é distribuído (app, site, API...)
  4. Dados e privacidade (o que é coletado, com que consentimento)
  5. Resultados declarados
  6. Quem é afetado: 5 a 8 grupos, cada um com 1 frase sobre o que ganha ou o que teme
  7. O que não se sabe (usuários, preço, testes reais, avaliação independente...)
- Primeira frase: o que é, quem fez e "as informações vêm da documentação do projeto, sem auditoria externa".
```

**No V.E.R.D.E.:** `MiroFish/sementes/verde.md` (4 KB). A seção "Quem é afetado" listou catadores e
cooperativas, escolas e professores, prefeituras e gestores, ambientalistas e ONGs, desenvolvedores e
pesquisadores, moradores e condomínios, e indústria da reciclagem. Foi dela que saíram as 13 personas.

---

## Etapa 2: simulação no MiroFish

1. Suba o MiroFish (`npm run dev` na pasta `MiroFish`) e abra a interface.
2. **Novo projeto:** envie a semente (.md) e escreva o **requisito da simulação** (abaixo).
3. Deixe o MiroFish montar o grafo e **gerar as personas**. Confira a lista: se faltar um grupo importante,
   volte à seção "Quem é afetado" da semente.
4. **Simule** nas duas plataformas (Twitter e Reddit). No V.E.R.D.E., a simulação usada no relatório teve
   **72 rodadas**. Rodadas a menos dão um debate raso; quedas no meio são comuns (foram seis tentativas), então
   anote o id da simulação que terminou.
5. Gere o **relatório** e salve como `Relatorio {{NOME}} - MiroFish.md`.

**Requisito da simulação** (modelo):

```text
Simule como {{grupo 1}}, {{grupo 2}}, {{grupo 3}}, {{grupo 4}} e {{grupo 5}} no Brasil reagem nas redes sociais
ao anúncio público do {{NOME}}. Preveja quem mais adotaria a ferramenta, como {{o principal limite do projeto}}
afeta a confiança, e quais críticas ou apoios surgiriam sobre {{o tema sensível do projeto}}.
```

**No V.E.R.D.E.:**

```text
Simule como catadores e cooperativas de reciclagem, escolas, gestores públicos, ambientalistas e desenvolvedores
no Brasil reagem nas redes sociais ao anúncio público do V.E.R.D.E. Preveja quem mais adotaria a ferramenta, como
os limites de precisão em cenas reais afetam a confiança, e quais críticas ou apoios surgiriam sobre o uso de IA
na coleta seletiva.
```

Resultado: relatório de ~40 KB em quatro partes. Principais achados: apoio **condicional** das cooperativas
("ferramenta de apoio sim, substituição de catador não"), adoção puxada por escolas e condomínios, e ceticismo das
ONGs sobre precisão e impacto.

---

## Etapa 3: perguntas às personas

O relatório mostra o debate; o questionário mostra o que **cada grupo** quer. Escreva as perguntas e mande para
**todas** as personas na etapa de interação do MiroFish (a mesma pergunta para todos). Junte as respostas num
documento (no V.E.R.D.E. virou um PDF de 49 páginas).

**Prompt para escrever o questionário:**

```text
Com base na descrição do projeto {{NOME}} (anexa) e no relatório da simulação (anexo), escreva um questionário
para as personas da simulação responderem. Regras:

- Português do Brasil, perguntas curtas, de 10 a 15 minutos de resposta.
- Bloco A para todos (perfil, onde usaria, como é a internet, se já testou, o que confundiu, o que faria usar
  mais, acessibilidade, consentimento de dados, comentário livre).
- Um bloco para cada grupo afetado ({{lista de grupos}}), com perguntas que só esse grupo sabe responder.
- Evite nota de 0 a 10: pergunte por casos concretos ("dos itens que testou, quantos acertou?").
- Separe situações que dão resultados diferentes (ex.: um objeto × vários objetos).
- Sempre ofereça "não sei / não testei".
- Inclua: "o que faria você parar de usar?" e "o que mais o projeto deveria fazer?".
- Opções de marcar em "( )", para facilitar a contagem.
```

**No V.E.R.D.E.:** 13 personas, cada uma nas duas plataformas: **26 respostas** (simulação `sim_525b4ff61591`).
Arquivo: `Pesquisa V.E.R.D.E. - respostas dos agentes.pdf`. As personas também **criticaram o questionário**
(a "nota de 0 a 10" não mede acerto, faltava "não sei", o consentimento era vago). Essas críticas viraram a
versão 2 (`questionario-v2.md`).

---

## Etapa 4: relatório do que mudar

Dê ao assistente o relatório da simulação **e** as respostas, e peça um plano de mudanças, não um resumo.

**Prompt:**

```text
Anexos: (1) a descrição do projeto {{NOME}}, (2) o relatório da simulação MiroFish e (3) as respostas das
personas ao questionário. Leia o repositório {{caminho}} para saber o que já existe. Escreva
docs/pesquisa/plano-de-implementacao.md, em português do Brasil, com:

1. Um aviso no topo: as respostas vêm de agentes de IA que simulam os grupos, não de pessoas reais; cada
   pedido é hipótese a confirmar num piloto real.
2. "O que a pesquisa disse": tabela com # | Pedido | Quem pediu | Consenso (altíssimo/alto/médio), ordenada pelo
   número de grupos que pediram. Cite quantos grupos pediram cada coisa.
3. "O que a pesquisa pediu para NÃO fazer agora".
4. Ajustes em decisões anteriores do projeto, se a pesquisa contrariar alguma.
5. Fases de trabalho (0 = correções baratas e de consenso; a última = piloto real com pessoas). Em cada fase,
   tabela Item | O que muda | Esforço (P/M/G), com itens numerados (1.1, 1.2...).
6. "Ordem sugerida" e por quê.
7. "Fora do escopo por enquanto".

Não invente números. Quando algo já existe no código, diga e só proponha o ajuste.
```

**No V.E.R.D.E.:** `docs/pesquisa/plano-de-implementacao.md` (branch `claude/plano-pesquisa`): **18 pedidos**,
de "cor nunca sozinha" (os 13 grupos) a "câmera fixa só como piloto com a cooperativa"; o que não fazer (ranking
de aluno, fiscalização de morador, automação que tire posto de trabalho); e **9 fases**, de 0 a 8.

---

## Etapa 5: implementar e confirmar com pessoas reais

**Prompt para implementar:**

```text
Leia docs/pesquisa/plano-de-implementacao.md e implemente seguindo a "Ordem sugerida". Ao terminar cada fase,
rode os testes e o build, faça commit e push e comece a próxima, sem me perguntar. O que depender de gente de
fora (parceiros, piloto), deixe com a infraestrutura pronta e me diga o que falta. Responda em português do
Brasil.
```

Antes de ir a campo:

1. **Questionário versão 2**, corrigido com as críticas que as próprias personas fizeram ao questionário.
2. **Regras de decisão escritas ANTES de ver as respostas** ("se 30% ou mais disserem X, fazemos Y"), com commit
   e data, para os números não serem lidos do jeito que convém.
3. **Piloto real**: 20 a 30 respostas por grupo; abaixo do mínimo, o grupo sai como "insuficiente".

**No V.E.R.D.E.:** as fases 0 a 7 foram implementadas no PR #1. A pesquisa v2 está em `/pesquisa`, e as regras
foram fechadas em 7/12/2026 (`regras-de-decisao.md`), antes de qualquer resposta real.

---

## Checklist

- [ ] A semente diz os limites e o que não se sabe?
- [ ] A lista de personas cobre quem perde, não só quem ganha?
- [ ] A simulação terminou todas as rodadas? (anote o id)
- [ ] O questionário tem "não sei" e evita nota de 0 a 10?
- [ ] O plano avisa que as respostas são simuladas?
- [ ] As regras de decisão foram fechadas antes do piloto real?
- [ ] O resultado do piloto foi publicado, inclusive o que não acionou nenhuma regra?

## Arquivos do V.E.R.D.E. (exemplo completo)

| Etapa | Arquivo |
| ----- | ------- |
| 1 | `MiroFish/sementes/verde.md` |
| 2 | `Relatorio V.E.R.D.E. - MiroFish.md` (Área de Trabalho) |
| 3 | `Pesquisa V.E.R.D.E. - respostas dos agentes.pdf` (Área de Trabalho) |
| 4 | `docs/pesquisa/plano-de-implementacao.md` (branch `claude/plano-pesquisa`) |
| 5 | PR #1, `docs/pesquisa/questionario-v2.md`, `docs/pesquisa/regras-de-decisao.md`, página `/pesquisa` |
