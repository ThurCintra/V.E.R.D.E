# Camada curada do mapa: cooperativas, catadores e pontos oficiais

A página **Onde entregar** mostra os pontos do OpenStreetMap. Além deles, pode mostrar uma camada **curada**:
cooperativas, catadores e catadoras, e os ecopontos e PEVs da planilha oficial da prefeitura. Esses pontos aparecem
primeiro, em azul, com a data da última verificação.

## Regras

- **Só entra com consentimento explícito** de quem é o ponto. Ninguém aparece porque "é público" ou porque alguém
  conhece o endereço.
- Na conversa com a cooperativa, "**prefiro não aparecer**" tem o mesmo peso de "sim". Quem disse não fica fora do
  arquivo e do mapa; o importador só conta quantas linhas ficaram de fora.
- Cada ficha tem nome, endereço, horário, **o que aceita**, telefone (se a cooperativa quiser) e a **data da última
  verificação**. Sem verificação há mais de 6 meses, o ponto aparece como **"não confirmado"**, com o aviso
  "ligue antes de ir".
- Qualquer pessoa pode avisar que um ponto fechou ou está errado pelo link "este ponto fechou ou está errado" (abre
  uma Issue com o modelo *Ponto de entrega errado ou fechado*).
- Licença dos dados da camada: **ODbL**, a mesma do OpenStreetMap, para que possam ir para lá também se a
  cooperativa quiser.

## Perguntas para a cooperativa (modelo)

1. Vocês querem aparecer no mapa do V.E.R.D.E.? (sim / prefiro não aparecer)
2. Nome como deve aparecer.
3. Endereço de entrega (não o de pessoas).
4. Dias e horários em que recebem.
5. O que recebem e o que **não** recebem.
6. Telefone para quem quiser ligar antes (opcional).
7. Quem confirmou e em que data.

## Atualizar

1. Junte as respostas numa planilha com as colunas descritas em `scripts/importar_pontos.py` (a da prefeitura pode
   ir num arquivo separado).
2. Rode:

   ```bash
   python scripts/importar_pontos.py prefeitura.csv cooperativas.csv
   ```

   O script lista as linhas com erro (coordenada fora do Brasil, data em outro formato, tipo desconhecido) e grava
   `web/public/pontos-curados.json`.
3. Faça commit do JSON. O site publica a camada no próximo deploy.

## Ainda falta

- **A cooperativa atualizar a própria ficha** por um link com código, sem depender de quem mantém o projeto. Hoje a
  atualização passa por uma pessoa do projeto (Issue ou contato direto).
- Os acordos com as cooperativas: o arquivo começa vazio.
