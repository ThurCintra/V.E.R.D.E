# Gabarito aberto: como medir o V.E.R.D.E. com fotos reais

O acerto publicado em `/modelo` vem de conjuntos de fotos da internet (TrashNet, TrashBox, TACO). O lixo de verdade,
de cada região, é diferente. O **gabarito aberto** é um conjunto de fotos separadas por quem faz a triagem todo dia,
para medir o sistema onde ele vai ser usado.

## Para cooperativas e catadores: como ajudar

1. Fotografe um item por vez, como chega na esteira (sujo, amassado, rasgado: do jeito que é). Fundo e luz do
   dia a dia, sem arrumar.
2. Separe as fotos pela lixeira em que **vocês** colocariam o item: `papel`, `plastico`, `vidro`, `metal`,
   `organico` (orgânico e rejeito) ou `especial` (pilha, eletrônico, lâmpada, remédio, óleo).
3. De 100 a 300 fotos por lixeira já dão uma medida útil.
4. Diga quem cedeu (nome da cooperativa, ou "prefiro não ser citada") e a licença. Sugerimos **CC BY 4.0**: qualquer
   pessoa pode usar as fotos citando vocês.

Nada de rosto, placa de carro, documento ou endereço nas fotos. Quem cede pode pedir para retirar as fotos a qualquer
momento (abra uma Issue ou fale com quem mantém o projeto).

## Formato

```
gabarito/
  LICENCA.txt                   # licença das fotos e quem cedeu
  sao-paulo-zona-leste/         # uma pasta por região
    fontes.csv                  # foto,cooperativa,data,observacao
    papel/  plastico/  vidro/  metal/  organico/  especial/
```

Exemplo de `fontes.csv`:

```csv
foto,cooperativa,data,observacao
plastico/001.jpg,Cooperativa Exemplo,2026-12-01,garrafa amassada
vidro/001.jpg,Cooperativa Exemplo,2026-12-01,caco pequeno
```

## Medir

```bash
python -m src.gabarito conferir --pasta gabarito   # estrutura, contagem, fontes e licença
python -m src.gabarito medir --pasta gabarito      # acerto por lixeira e por região
```

O resultado vai para `reports/gabarito.json` e `reports/gabarito.md`, com:

- acerto por lixeira e por região;
- **erros críticos**: orgânico/rejeito ou descarte especial numa lixeira de reciclável (contamina o lote);
- **erros inofensivos**: reciclável na lixeira de outro reciclável (a triagem corrige);
- itens que o sistema não reconheceu.

As fotos do gabarito **não entram no treino**: só servem para medir. Se entrassem, a medida deixaria de valer.

## Grupo de controle humano (7.3)

Para saber se o sistema ajuda de verdade, compare com pessoas **sem** o aplicativo nas mesmas fotos:

```bash
python -m src.gabarito controle --pasta gabarito --por-lixeira 4
```

O comando sorteia 4 fotos de cada lixeira e as copia para `web/public/controle/` com nomes neutros (o nome da pasta
entregaria a resposta). No site, a atividade **Atividades → Imprimir → Grupo de controle** mostra as fotos uma a
uma, sem dica e sem dizer se acertou. No modo grupo, o resultado entra somado no relatório do grupo. Essas fotos
ficam públicas no site, então só use as que a licença do gabarito permite publicar.
