# Plano de implementação e correção — a partir da pesquisa "Pesquisa com quem vai usar"

Data: 7 de dezembro de 2026 · Fonte: `Pesquisa V.E.R.D.E. – respostas dos agentes` (13 perfis, 26 respostas)

> **Atenção sobre a fonte.** As respostas foram escritas por **agentes de IA que simulam** os grupos afetados
> (simulação MiroFish), não por pessoas reais. Elas servem para antecipar reações e organizar hipóteses, **não como
> dado de pesquisa**. Por isso este plano trata cada pedido como hipótese: as fases 0 e 1 são de baixo risco e
> valem de qualquer jeito; as demais devem ser confirmadas num **piloto real** (fase 8) antes de investir pesado.

---

## 1. O que a pesquisa disse (síntese)

Os pedidos abaixo apareceram em quase todos os perfis — moradores/condomínios, ONGs, escolas, professores,
cooperativas e catadores, ambientalistas, indústria, prefeituras, gestores públicos, pesquisadores de visão
computacional, GitHub e o próprio mantenedor.

| # | Pedido | Quem pediu | Consenso |
|---|--------|-----------|----------|
| 1 | **Cor nunca sozinha**: nome + ícone (+ padrão) em cada lixeira; daltonismo, letra maior, leitor de tela, voz alta | todos os 13 | altíssimo |
| 2 | **Dicas de descarte**: "lave, seque, amasse, separe a tampa" e **o que NÃO vai nas 5 lixeiras** | 11 de 13 | altíssimo |
| 3 | **Funcionar sem internet** é requisito, não recurso (escola pública, cooperativa, subsolo do prédio) | 11 de 13 | altíssimo |
| 4 | **Mapa de pontos de entrega com cooperativas e catadores**, não só ecoponto público — com nome, endereço, horário, o que aceita, consentimento e atualização pela própria cooperativa | 10 de 13 | alto |
| 5 | **CO₂/água/energia como ordem de grandeza**, com aviso na tela (não no rodapé) e metodologia pública; senão "é marketing" | 10 de 13 | alto |
| 6 | **Mostrar os limites e a incerteza**: "não tenho certeza" > chute confiante; "na dúvida, não jogue, pergunte" | 8 de 13 | alto |
| 7 | **Consentimento de verdade**: opt-in desligado por padrão, só o recorte, sem metadados, prazo de guarda, como apagar, base legal; dados de crianças (LGPD art. 14) | 10 de 13 | alto |
| 8 | **Itens difíceis**: embalagem de salgadinho (multicamada), isopor, tampinha, papel engordurado, pilha, lâmpada, cápsula de café, espelho/vidro temperado/cerâmica, copo com tampa, papel-toalha | 12 de 13 | altíssimo |
| 9 | **Erros do modelo**: vidro × plástico, cacos pequenos e bitucas não detectados | 8 de 13 | alto |
| 10 | **"Apoio, não substitui catadores e cooperativas"** escrito na tela e como compromisso | 9 de 13 | alto |
| 11 | **Escola**: plano de aula, atividades para imprimir, modo projetor, código da turma, relatório em 1 página (itens por categoria, evolução mensal, o que a turma mais confunde); **sem ranking individual**, apelido; uso compartilhado (um aparelho por grupo) | escolas, professores, mantenedor, GitHub | alto |
| 12 | **Medição honesta**: acerto por categoria, matriz de confusão, erro crítico × inofensivo, gabarito aberto, grupo de controle humano, versão/changelog do modelo | ONGs, ambientalistas, pesquisadores, prefeituras, GitHub | alto |
| 13 | **Relatórios**: por andar/setor (condomínio, empresa), CSV/Excel/API (Power BI), PDF; para prefeitura: por bairro, série histórica, itens mais errados, só agregados | condomínio, indústria, prefeituras | médio |
| 14 | **Regra local**: "reciclável onde?" — o destino depende do município e do comprador da cooperativa | ambientalistas, professores, indústria, prefeituras | médio |
| 15 | **Lembrete do dia da coleta** — só com calendário oficial; sem fonte confiável, não prometer | condomínio, escolas, cooperativas, gestores, GitHub | médio |
| 16 | **Repositório**: licença do código e dos dados, CONTRIBUTING, SECURITY, política de privacidade, Issues para "classificou errado", resultados da pesquisa publicados | GitHub, ONGs, pesquisadores | médio |
| 17 | **Taxa de contaminação** do material separado como métrica (preço do fardo) | indústria, prefeituras | médio |
| 18 | Câmera fixa só como **piloto com a cooperativa**, aviso visível, contagem manual como controle | cooperativas, ambientalistas, prefeituras, escolas | médio |

**O que a pesquisa pediu para NÃO fazer agora:** ranking com nome de aluno, prêmios como finalidade, uso para
fiscalização/punição de moradores, monetização por "servidor mais rápido", automação de esteira que substitua posto
de trabalho, mostrar número de impacto sem aviso.

**Ajuste numa decisão anterior:** "eletrônicos na lixeira laranja" vira **Descarte especial (laranja)** — pilhas,
baterias, lâmpadas, eletrônicos, remédios e óleo vão para **logística reversa / ponto de entrega**, não para a coleta
seletiva comum (pedido de escolas, ONGs, indústria e prefeituras). A cor laranja segue a CONAMA 275/2001 (resíduos
perigosos).

---

## 2. Fases

Esforço: **P** = até 1 dia · **M** = 2 a 4 dias · **G** = 1 semana ou mais.

### Fase 0 — Transparência e confiança (primeiro: é barato e todos pediram)

| Item | O que muda | Onde | Esforço |
|------|-----------|------|---------|
| 0.1 | **Cor + nome + ícone + padrão** em cada lixeira (5 ícones próprios e hachuras diferentes), em todas as telas, no PDF e na imagem anotada. Nunca só cor. | `web/lib/categorias.ts`, `web/components/*`, `src/detector.py` (annotate), `src/report.py` | M |
| 0.2 | **Acessibilidade WCAG 2.2 AA / eMAG**: tamanho de letra ajustável (A−/A+), alto contraste, `aria-label` em tudo, foco visível, botão **"Ouvir o resultado"** (voz do navegador, offline). Teste automático com axe no CI. | `web/`, novo workflow | M |
| 0.3 | **Incerteza na tela**: abaixo de um limite de certeza, o cartão diz **"Não tenho certeza — na dúvida, não jogue: confira a dica ou pergunte"** em vez de só a cor; mostrar a certeza em palavras (alta/média/baixa). | `web/components/Triagem.tsx`, `src/api.py` | P |
| 0.4 | **Limites antes do resultado**: uma linha fixa "Acerta cerca de 9 em 10 com **um objeto por foto**; com vários objetos juntos, erra mais. Ainda erra vidro × plástico e não vê cacos pequenos nem bitucas." + link para a página do modelo. | `web/app/page.tsx` | P |
| 0.5 | **Impacto como estimativa**: selo "**estimativa (ordem de grandeza), não medição**" colado em cada número de CO₂/água/energia, na tela e no PDF; nova página **Metodologia** com fatores por categoria, fontes (EPA WARM, CEMPRE), linha de base (aterro), pesos médios e faixa de incerteza. | `web/app/impacto`, nova `web/app/metodologia`, `src/impact.py`, `src/report.py` | M |
| 0.6 | **"O V.E.R.D.E. é apoio à separação; não substitui catadores e cooperativas."** — na tela inicial e no README, com o compromisso escrito (fase 7.6). | `web/app/page.tsx`, `README.md` | P |
| 0.7 | **Consentimento LGPD**: doação **desligada por padrão** e pedida a cada envio; texto curto na própria tela: só o recorte do objeto, sem foto inteira, **sem metadados (EXIF/GPS removidos — conferir no código)**, conjunto privado, finalidade (treinar o próximo modelo), **prazo de guarda** (proposta: 12 meses), **como pedir exclusão** (código da doação + canal), base legal. **Modo escola: doação desligada** (dados de crianças, art. 14). | `web/components/Triagem.tsx`, `src/community.py`, nova página `web/app/privacidade` | M |
| 0.8 | **Página "Sobre o modelo"**: versão em uso, data, changelog, acerto **por categoria** e matriz de confusão (já existem em `reports/`), conjunto de teste e como foi separado, resultado antes/depois de cada modelo aprovado. | nova `web/app/modelo`, `reports/` | M |

### Fase 1 — Dicas de descarte e itens difíceis (o pedido mais repetido)

| Item | O que muda | Esforço |
|------|-----------|---------|
| 1.1 | **Catálogo de descarte** (`data/descarte.json`, ~150 itens, revisado com cooperativa): para cada item, lixeira, **"antes de jogar"** (lave rápido, seque, amasse PET e latinha, separe a tampa, não ensaque com orgânico) e **"atenção"** (varia por município). | M |
| 1.2 | **Ficha no resultado**: cada item detectado mostra a dica do catálogo (pelo rótulo: garrafa → "esvazie, amasse, tampa à parte"). | P |
| 1.3 | **"Não vai nas 5 lixeiras"**: categoria **Descarte especial (laranja)** para pilha, bateria, lâmpada, eletrônicos, remédio, óleo, tinta. No detector, as classes do COCO que já existem (celular, notebook, teclado, mouse, controle remoto) passam de Orgânico/Rejeito para Descarte especial, sem passar pela textura; os 5 testes atuais são medidos de novo para garantir que não pioram. | M |
| 1.4 | **Itens que parecem recicláveis e não são** (lista das cooperativas): embalagem de salgadinho/multicamada, papel engordurado, papel-toalha, guardanapo, fralda, esponja, espelho, vidro temperado, cerâmica, acrílico, cápsula de café, isopor sujo → **Rejeito**, com o porquê ("a gordura contamina o papel"). Quando o detector vê caixa de pizza ou papel com mancha, a ficha pergunta: "está engordurado?". | M |
| 1.5 | **Itens compostos**: copo com tampa, sachê, pote com rótulo → "**separe as partes**: tampa no plástico, copo no papel…". | P |
| 1.6 | **Busca "Onde jogar?"** por texto (sem foto e sem internet): digita "isopor" e aparece a ficha. Resolve a dúvida mais comum sem câmera. | P |
| 1.7 | **Regra da sua cidade**: o usuário escolhe o município; itens marcados "varia" mostram a regra local quando houver (começar com os municípios dos pilotos). | M |

### Fase 2 — Sem internet e em aparelho simples

| Item | O que muda | Esforço |
|------|-----------|---------|
| 2.1 | **PWA instalável** (manifesto + service worker): catálogo, busca, dicas, quiz, atividades e o último mapa baixado funcionam **sem internet**; registros ficam numa fila e sincronizam depois. | M |
| 2.2 | **Detecção offline**: hoje só no app de Windows (já roda sem internet e sem administrador). Avaliar o modelo no navegador (ONNX Runtime Web com os modelos pequenos): medir tamanho do download, tempo num celular Android simples e se o acerto é o mesmo. Só adotar se o acerto não cair. | G |
| 2.3 | **Uso compartilhado**: modo "um aparelho para o grupo" (sem login, resultado grande, botão "próximo item"). | P |
| 2.4 | Mostrar o **tempo de resposta** e um aviso quando a conexão estiver lenta. | P |

### Fase 3 — Mapa de pontos de entrega

| Item | O que muda | Esforço |
|------|-----------|---------|
| 3.1 | Mapa com **OpenStreetMap** (ecopontos, PEVs, coleta de pilhas e eletrônicos), filtrado pelo tipo de resíduo; busca por endereço ou "perto de mim". | M |
| 3.2 | **Camada de cooperativas e catadores** curada: só entra com **consentimento explícito da cooperativa**; ficha com nome, endereço, horário, **o que aceita**, telefone e **data da última verificação**; a cooperativa atualiza a própria ficha por um link com código; opção "prefiro não aparecer" com o mesmo peso de "sim". | G |
| 3.3 | **Governança do mapa**: botão "este ponto fechou / está errado"; pontos sem verificação há mais de 6 meses aparecem como "não confirmado"; dados sob licença aberta (ODbL); importação da planilha oficial da prefeitura (CSV). | M |
| 3.4 | Mensagem: "**entregar direto na cooperativa gera renda para quem faz a triagem**". | P |

### Fase 4 — Escolas (público prioritário)

| Item | O que muda | Esforço |
|------|-----------|---------|
| 4.1 | **Turma com código** (ex.: VERDE-7B), aluno entra com **apelido**, sem e-mail; **placar só da turma** (nunca individual); banco gratuito Supabase (ou Postgres próprio da rede). Professor pode apagar a turma. **Alunos não enviam fotos**: o professor fotografa o resíduo. | G |
| 4.2 | **Atividades**: quiz de múltipla escolha e jogo **"arraste o lixo para a lixeira"** (funcionam offline e no projetor), com os itens difíceis da fase 1. | M |
| 4.3 | **Pré e pós-teste** (as mesmas 10 perguntas antes e depois do projeto) para o professor medir aprendizagem, não só uso. | P |
| 4.4 | **Modo projetor**: tela cheia, letra grande, um item por vez. | P |
| 4.5 | **Kit do professor** (PDF para imprimir, versionado em Releases): plano de 4 aulas (4º–9º ano e Ensino Médio; Ciências, Geografia, Matemática, Português, Artes), atividades impressas, **etiquetas para as lixeiras da escola**, modelo de **termo de autorização dos responsáveis**, e uma aula sobre **os limites da IA** (por que ela erra vidro × plástico). | M |
| 4.6 | **Relatório da turma em 1 página**: itens por categoria, evolução mês a mês, **o que a turma mais confunde**, participação, acertos nas atividades; impacto só com o selo de estimativa. | M |

### Fase 5 — Condomínios e empresas

| Item | O que muda | Esforço |
|------|-----------|---------|
| 5.1 | **Grupos** genéricos (o mesmo mecanismo das turmas): andar, bloco, setor ou unidade. | P (depois da 4.1) |
| 5.2 | **Relatório por grupo** (andar/setor), CSV/Excel e PDF; comparação entre setores. | M |
| 5.3 | **Modo treinamento de funcionário**: sequência fixa de itens para o zelador/equipe acertar, com nota e lista do que errou. | M |
| 5.4 | **Taxa de contaminação**: registrar, por lote, quantos itens estavam na lixeira errada (a partir das correções) — métrica pedida pela indústria e pelas prefeituras. | M |
| 5.5 | **API documentada** (OpenAPI em `/docs`), chave de API opcional, limite de uso, exemplos para Power BI e planilha. | M |
| 5.6 | **Lembrete do dia da coleta**: o usuário informa dia e horário do bairro (ou vem do calendário oficial, quando existir) e baixa um lembrete de calendário (.ics) ou ativa a notificação. Sem fonte oficial, o app não inventa o dia. | P |

### Fase 6 — Prefeituras e dados públicos

| Item | O que muda | Esforço |
|------|-----------|---------|
| 6.1 | **Painel agregado** por bairro/região (lista fechada, nunca endereço), com mínimo de registros por célula para não identificar ninguém; série histórica; **itens com mais erro**; escolas participantes. | G |
| 6.2 | **Exportação em dados abertos** (CSV com dicionário de dados). | P |
| 6.3 | **Hospedagem própria documentada** (o Docker já existe) para servidor público, sem dependência obrigatória de serviços externos; Supabase substituível por Postgres. | M |
| 6.4 | Integração com SINIR/SNIS: **fora do escopo agora**; documentar o formato dos dados para facilitar no futuro. | — |

### Fase 7 — Validação do modelo e governança

| Item | O que muda | Esforço |
|------|-----------|---------|
| 7.1 | **Gabarito aberto** de 100–300 fotos por material e região, montado **com cooperativas**, publicado com licença aberta, e um script que mede o acerto por categoria. | G |
| 7.2 | **Erro crítico × inofensivo**: relatório separa "rejeito/orgânico dentro do reciclável" (contamina o lote) de "reciclável na lixeira reciclável errada". | P |
| 7.3 | **Grupo de controle humano**: no piloto, medir o acerto de pessoas sem o app nas mesmas fotos. | M |
| 7.4 | **Correções da sua lacuna**: vidro × plástico, cacos pequenos e bitucas são citados por 8 perfis → próximo treino prioriza dados de vidro transparente e objetos pequenos (regra declarada antes, como o mantenedor pediu). | G |
| 7.5 | **Métrica de uso real**: taxa de correção por categoria no site (só contagem, sem foto). | P |
| 7.6 | **Repositório**: `LICENSE` (código) + licença dos dados, `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACIDADE.md`, modelo de Issue "classificou errado", Discussions; changelog de cada modelo em Releases; **compromisso escrito** de não substituir triagem manual. | P |
| 7.7 | Treino semanal: continua com **aprovação manual** e modelo anterior guardado (já existe); publicar antes/depois de cada candidato na página do modelo. | P |

### Fase 8 — Pesquisa versão 2 e piloto real

Os agentes apontaram falhas no próprio questionário. Antes do piloto:

- trocar a "nota de 0 a 10" por **acerto por item** ("dos itens que testou, quantos foram para a lixeira certa?") e
  separar **foto de um objeto** de **cena com vários**;
- incluir as opções "não sei/não testei", "coletivo/ONG/pesquisador(a)" e "existe, mas não passa com regularidade";
- consentimento em três opções (treinar / só nesta sessão / não usar), com prazo e como apagar;
- não pedir cidade em texto livre para menores; tempo real de resposta (8–12 min) ou pulos por bloco;
- perguntas novas: "o que faria você parar de usar?", "se errar 1 em 3, ainda serve?", "Windows, Android ou
  iPhone?", "quem paga a hospedagem?", "o app fortalece ou ameaça o trabalho da cooperativa?";
- **piloto real** com 20–30 respostas por bloco (escola, cooperativa, prefeitura), resultado agregado publicado em
  `docs/pesquisa/`, com a regra de decisão escrita **antes** de olhar os números.

---

## 3. Ordem sugerida

| Ordem | Entrega | Por quê |
|-------|---------|---------|
| 1 | **Fase 0** inteira + **1.1, 1.2, 1.3, 1.6** | maior consenso, baixo custo, corrige a confiança no que já existe |
| 2 | **2.1** (PWA offline) + **1.4, 1.5** | "sem internet" é requisito; itens difíceis são a dúvida nº 1 |
| 3 | **4.2, 4.4, 4.5, 4.3** (atividades, projetor, kit, pré/pós) | escola é o público prioritário e isso funciona sem banco de dados |
| 4 | **3.1** (mapa OSM) e depois **3.2–3.3** junto com cooperativas | o mapa curado depende de acordo com as cooperativas |
| 5 | **4.1, 4.6** (turmas e relatório) → **5.1–5.3** | o mesmo mecanismo serve a condomínios e empresas |
| 6 | **7.1–7.7** (validação e governança) | em paralelo, desde já os arquivos do repositório (7.6) |
| 7 | **5.4–5.6, 6.x** | depende de piloto com empresa/prefeitura |
| 8 | **2.2** (modelo no navegador) e **7.4** (novo treino) | mais caros; decidir com os dados do piloto |

## 4. Fora do escopo por enquanto

Ranking individual de alunos, prêmios, uso para fiscalização, versão paga "mais rápida", câmera em esteira sem
acordo com a cooperativa, lembrete de coleta sem calendário oficial, integração com SINIR.
