# API do V.E.R.D.E.

Para quem quer ligar o V.E.R.D.E. a outra coisa: uma lixeira com câmera (ESP32), um painel da prefeitura, um app de
escola. A documentação interativa, com os campos de cada rota e exemplos, fica em `/docs` do servidor
(`http://localhost:8000/docs` no seu computador). Todas as rotas existem também com o prefixo `/api`.

Os números de impacto (CO₂, energia, água) são **estimativas de ordem de grandeza**, não medições. A classificação
erra: veja o acerto por lixeira em `/modelo` do site.

## Limite e chave

- `POST /detect` aceita **30 fotos por minuto por IP** (mude com `WASTE_LIMITE_POR_MINUTO`; `0` desliga). Passou do
  limite, a resposta é `429` com o cabeçalho `Retry-After` (segundos).
- Quem precisa de mais (uma lixeira que fotografa sem parar, por exemplo) usa uma **chave** no cabeçalho
  `X-API-Key`. Quem roda o servidor define as chaves válidas em `WASTE_API_KEYS` (separadas por vírgula). Sem
  chave, tudo funciona igual, só com o limite.
- As rotas de grupo que mostram ou apagam dados pedem a chave do grupo em `X-Chave-Grupo` (quem criou o grupo
  recebe a chave uma vez).

## Rotas

| Método | Rota | O que faz |
| ------ | ---- | --------- |
| GET | `/health` | status e modelo em uso |
| GET | `/categories` | lixeiras e cores (as 5 da coleta + descarte especial) |
| POST | `/detect` | classifica uma foto e diz a lixeira |
| POST | `/history` | grava itens já classificados (opcionalmente num grupo) |
| GET | `/history`, `/impact` | registros e impacto estimado (`?days=30`) |
| GET | `/report.csv`, `/report.pdf` | relatório dos registros |
| POST | `/corrections` | o sistema errou: manda o recorte e a categoria certa |
| GET | `/corrections/rates` | correções por categoria, só contagens |
| GET | `/model/candidates` | antes e depois de cada candidato a modelo, aprovado ou não |
| GET | `/regioes` | a lista fechada de bairros/regiões do servidor |
| GET | `/painel` | números somados por bairro e mês (células pequenas viram `null`) |
| GET | `/dados-abertos.csv` | dados abertos, CC BY 4.0 (veja `docs/DADOS-ABERTOS.md`) |
| GET | `/dados-abertos/dicionario.csv` | dicionário de dados |
| POST | `/grupos` | cria turma/andar/setor; devolve código e chave |
| GET | `/grupos/{codigo}` | nome e tipo do grupo |
| POST | `/grupos/{codigo}/entrar` | entra com um apelido (só conta participação) |
| POST | `/grupos/{codigo}/atividades` | resultado de quiz, arraste, pré e pós-teste |
| POST | `/grupos/{codigo}/auditorias` | conferência de um lote (chave do grupo) |
| GET | `/grupos/{codigo}/relatorio` | relatório de 1 página (chave do grupo) |
| GET | `/grupos/{codigo}/relatorio.csv`, `.pdf` | o mesmo, em arquivo (chave do grupo) |
| DELETE | `/grupos/{codigo}` | apaga o grupo e tudo dele (chave do grupo) |

## Exemplos

Classificar uma foto sem gravar no histórico:

```bash
curl -F file=@foto.jpg "http://localhost:8000/detect?save=false"
```

Uma lixeira com câmera, com chave, gravando no grupo do andar:

```bash
curl -H "X-API-Key: SUA_CHAVE" -F file=@foto.jpg "http://localhost:8000/detect?single_item=true"
curl -H "Content-Type: application/json" \
     -d '{"items":[{"label":"bottle","category":"Plástico","confidence":0.91,"weight_g":30}],"source":"esp32","grupo":"VERDE-A3-K3QX"}' \
     http://localhost:8000/history
```

Conferir um lote (taxa de contaminação): de 40 itens na lixeira de plástico, 3 não eram plástico:

```bash
curl -H "X-Chave-Grupo: CHAVE_DO_GRUPO" -H "Content-Type: application/json" \
     -d '{"lixeira":"Plástico","itens":40,"errados":3}' \
     http://localhost:8000/grupos/VERDE-A3-K3QX/auditorias
```

Em Python:

```python
import requests

with open("foto.jpg", "rb") as f:
    r = requests.post("http://localhost:8000/detect", params={"save": "false"}, files={"file": f})
r.raise_for_status()
acao = r.json()["action"]
print(acao["bin"] if acao else "Não reconheci nenhum resíduo")
```

A resposta de `/detect` traz `detections` (cada objeto, com `category`, `confidence`, `box` e `color`) e `action`, a
lixeira que vale para a foto (`null` se nada foi reconhecido). O formato completo está em `/docs`.

## Power BI e planilhas

Os CSVs (`/dados-abertos.csv`, `/report.csv`) abrem direto: no Excel ou no Google Planilhas, use "Importar de URL" com
`http://SEU-SERVIDOR:8000/dados-abertos.csv` (no Planilhas: `=IMPORTDATA("…/dados-abertos.csv")`); no Power BI,
**Obter dados → Web** com o mesmo endereço. Para JSON, `GET /painel` e `GET /impact` funcionam em **Obter dados → Web**.
