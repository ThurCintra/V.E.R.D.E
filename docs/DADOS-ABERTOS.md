# Dados abertos do V.E.R.D.E.

Cada servidor do V.E.R.D.E. publica os números que coletou, somados, em `GET /dados-abertos.csv`. O mesmo conteúdo
aparece na página `/painel` do site. Licença dos dados: **CC BY 4.0**. Pode usar, citando o V.E.R.D.E.

## O que entra e o que não entra

- Entra: itens que a pessoa **confirmou** ("Registrar no meu impacto"), somados por bairro/região, mês e lixeira.
- O bairro vem de uma **lista fechada** que quem roda o servidor define (`storage/regioes.txt`, veja
  `regioes.exemplo.txt`). Quem cria uma turma, andar ou setor escolhe o bairro da lista, se quiser. Nunca há
  endereço, nome de pessoa, foto ou localização do aparelho.
- **Mínimo por célula:** combinações (bairro × mês × lixeira) com menos de 10 itens são omitidas
  (`WASTE_MINIMO_CELULA`), para que não dê para saber o que uma casa ou uma pessoa separou.
- O peso é **estimado** (peso médio por tipo de item), não pesado. A classificação automática erra (veja `/modelo`),
  e só entra o que a pessoa confirmou.

## Dicionário de dados

Também disponível em `GET /dados-abertos/dicionario.csv`.

| Coluna | Tipo | Descrição |
| ------ | ---- | --------- |
| `regiao` | texto | Bairro/região da lista fechada do servidor; `não informada` = registro sem grupo ou grupo sem região |
| `mes` | texto `AAAA-MM` | Mês do registro (UTC) |
| `categoria` | texto | Lixeira: `Papel`, `Plástico`, `Vidro`, `Metal`, `Orgânico` ou `Descarte especial` |
| `itens` | inteiro | Itens registrados na célula; células abaixo do mínimo são omitidas |
| `peso_kg_estimado` | decimal (ponto) | Soma dos pesos médios por tipo de item: estimativa, não pesagem |

O arquivo é CSV em UTF-8 com BOM (abre direto no Excel), separado por vírgula, uma linha de cabeçalho.

## Exemplo

```csv
regiao,mes,categoria,itens,peso_kg_estimado
Centro,2026-11,Plástico,48,1.44
Centro,2026-11,Papel,31,1.86
Zona Norte,2026-11,Vidro,12,3.60
```

## Para o futuro: SINIR/SNIS (6.4)

A integração com o SINIR/SNIS está fora do escopo agora. O formato acima foi pensado para facilitar: as categorias
seguem a coleta seletiva da Resolução CONAMA 275/2001, o mês é o período de referência e a região pode ser trocada
pelo código do município ou do setor censitário do IBGE, se a prefeitura quiser. O que falta para declarar ao SNIS é
massa **pesada** (t/ano), que o V.E.R.D.E. não mede: ela vem da balança da cooperativa ou da prefeitura.
