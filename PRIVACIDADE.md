# Privacidade

Versão inicial, a revisar. Em linguagem simples, com base na LGPD (Lei 13.709/2018). A mesma informação aparece no
site, na página **Privacidade**.

## Fotos

- A foto vai para o servidor só para achar os itens e volta com o resultado. No site público ela **não é guardada**:
  a coleta de casos para revisão vem desligada lá (`WASTE_REVIEW`).
- No aplicativo para Windows, tudo fica no computador de quem usa.

## Histórico

Ao tocar em **Registrar**, entram no histórico só o nome do item, a lixeira, a certeza, o peso estimado e a hora.
Nada de foto, nome, e-mail ou localização. Registros feitos sem internet ficam no aparelho até a conexão voltar.

## Doação de correções (opcional)

- **Desligada por padrão** e pedida de novo a cada foto. Base legal: consentimento (art. 7º, I).
- Vai **só o recorte do objeto** corrigido, sem a foto inteira e sem metadados, mais a lixeira que o modelo achou e
  a que a pessoa escolheu.
- Finalidade: treinar o próximo modelo, num conjunto **privado**. Um modelo novo só entra no ar com aprovação manual.
- **Pendente:** um jeito de pedir a exclusão de uma doação e um prazo de guarda definido. Até existir, o site diz isso
  na própria tela.
- **Crianças e adolescentes não devem doar** (art. 14). Em escolas, o modo grupo esconde a doação.

Mesmo sem doar, o servidor soma quantas vezes cada par (o que o sistema disse → o que a pessoa disse) aconteceu,
sem foto e sem quem corrigiu, para mostrar em "Sobre o modelo" onde o sistema mais erra.

## Grupos e painel público

- Turmas, andares e setores guardam o nome do grupo, um apelido por participante **só como hash** (para contar
  participação) e resultados somados do grupo. Não há ranking nem resultado individual.
- O bairro do grupo é opcional e vem de uma lista fechada. No painel público e nos dados abertos só aparecem somas por
  bairro, mês e lixeira, e números abaixo de 10 itens ficam escondidos.
- Quem criou o grupo apaga tudo dele na página do relatório.

## Pesquisa com quem vai usar (opcional)

- Sem nome, e-mail ou endereço. Só a partir de 12 anos; de 12 a 17, sem texto livre nem município.
- As respostas ficam só no servidor do V.E.R.D.E. e são apagadas sozinhas em 12 meses (ou 90 dias, se a pessoa
  escolher "só nesta análise"). Quem escolhe "não usar" não tem nada gravado.
- No fim, a pessoa recebe um código de 6 letras e com ele apaga as próprias respostas na página `/pesquisa`.
- Publicam-se só contagens de blocos com 20 respostas ou mais; o texto livre nunca é publicado.

## Limite de uso

Para evitar abuso, o servidor conta quantas fotos cada endereço IP mandou no último minuto. O IP fica só na memória,
por 1 minuto, e não vai para o banco.

## Mapa

A busca por endereço e "perto de mim" vai direto do aparelho para os serviços do OpenStreetMap (Nominatim e
Overpass). O V.E.R.D.E. não recebe nem guarda a localização.

## Preferências no aparelho

Tamanho da letra, contraste, modo grupo, cidade escolhida e resultados do pré/pós-teste ficam só no navegador
(`localStorage`) e podem ser apagados limpando os dados do site.
