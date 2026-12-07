# Regras de decisão do piloto (RASCUNHO, escrever ANTES de olhar os números)

> **Rascunho para quem mantém o projeto decidir.** O plano pede que a regra seja escrita **antes** de ver as
> respostas, para os números não serem lidos do jeito que convém. Os limites abaixo são **propostas**: troque o
> que quiser, mas feche este arquivo (commit com data) antes de abrir os resultados.

Data em que as regras foram fechadas: **\_\_\_\_ (preencher)**

## Mínimos

- Um bloco só é analisado com **20 respostas ou mais** de pessoas reais desse bloco. Com menos, o resultado sai
  como "respostas insuficientes", sem porcentagem.
- Respostas "não usar" (C1 = não usar) não entram em nada.

## Decisões e o que as aciona

| Decisão | Pergunta | Aciona se... (proposta) |
|---------|----------|-------------------------|
| **2.2 Detecção no navegador** (modelo offline no celular) | A3, C2 | 30% ou mais dos professores sem internet na sala "às vezes/não" **e** a medição técnica mostrar que o acerto não cai |
| **7.4 Treino focado em vidro, cacos e bitucas** | B2–B4, D3 | "vidro" ou "caco" em 25% ou mais das respostas de D3, ou acerto em cena (B4) "menos da metade" em 40% ou mais |
| **Cena com vários objetos fica em segundo plano** | B1, B4 | 60% ou mais fotografam um objeto por vez (B1) |
| **Aviso de erro mais forte na tela** | B6 | 40% ou mais respondem "Não" a "se errar 1 em 3, ainda serve?" |
| **Rever o projeto com as cooperativas** antes de expandir | D1 | 30% ou mais das cooperativas respondem "Ameaça" |
| **Camada curada do mapa** ganha prioridade | D2 | 3 cooperativas ou mais respondem "Sim" |
| **Servidor próprio documentado vira prioridade** | E1 | 30% ou mais respondem "prefeitura" ou "universidade" |
| **Power BI/API como prioridade** | E3 | 30% ou mais escolhem "Power BI/API" |

## O que NÃO muda com o piloto

Compromissos que valem qualquer que seja o resultado: sem ranking individual, sem uso para fiscalização, sem
prêmio como finalidade, "apoio, não substitui catadores e cooperativas", números de impacto sempre com aviso.

## Publicação

O resultado agregado vai para `docs/pesquisa/resultado-piloto.md`, com as contagens de cada pergunta (blocos com
menos de 20 respostas aparecem só como "insuficiente") e, ao lado de cada regra acima, se ela foi acionada ou não.
