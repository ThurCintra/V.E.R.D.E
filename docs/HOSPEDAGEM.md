# Hospedagem própria

Para uma prefeitura, escola, universidade ou ONG rodar o seu próprio V.E.R.D.E., num servidor seu, **sem depender
de nenhum serviço externo**. Tudo fica numa imagem Docker: a API (Python) e o site (Next.js, já gerado), na porta
8000. Os dados ficam num arquivo SQLite (`storage/detections.db`), no seu disco.

## O que precisa

- Um computador ou servidor Linux com Docker (x86_64 ou ARM64; um Raspberry Pi 4/5 com 4 GB serve para uso leve).
- 2 GB de RAM livres e uns 4 GB de disco para a imagem e os modelos.
- Sem placa de vídeo: roda na CPU.

## Subir

```bash
git clone https://github.com/ThurCintra/V.E.R.D.E.git
cd V.E.R.D.E
mkdir -p storage && cp regioes.exemplo.txt storage/regioes.txt   # troque pelos bairros da sua cidade
docker compose up -d --build
```

O site abre em `http://SEU-SERVIDOR:8000` e a documentação da API em `/docs`. Para HTTPS, ponha na frente um
proxy reverso (Caddy, nginx ou Traefik) com o certificado do seu domínio.

Os pesos dos modelos são baixados na primeira vez (`scripts/download_model.py`) e ficam em `models/`. Num servidor
sem internet, copie a pasta `models/` de outra máquina antes de subir.

## Serviços externos: todos opcionais

| Serviço | Para quê | Sem ele |
| ------- | -------- | ------- |
| Hugging Face (`HF_TOKEN`, `HF_DATASET_REPO`, `HF_MODEL_REPO`) | receber correções doadas e o modelo aprovado no site público | as correções ficam no seu servidor (`storage/corrections`) |
| Gemini (`GEMINI_API_KEY`) | segunda opinião em casos duvidosos | o sistema decide sozinho |
| OpenStreetMap (Overpass, Nominatim, mapas) | página "Onde entregar" | o mapa não abre; o resto funciona. A busca vai direto do navegador de quem usa, não do servidor |
| Vercel | hospedar só o site, separado da API | o próprio container serve o site |

Não há Supabase nem outro banco na nuvem: turmas, grupos, histórico e painel usam o SQLite da API. Para trocar por
Postgres, o acesso ao banco está concentrado em `src/database.py`, `src/grupos.py` e `src/painel.py` (SQL simples,
sem recursos exclusivos do SQLite além do `ON CONFLICT`, que o Postgres também tem).

## Configuração

Variáveis de ambiente (no `docker-compose.yml` ou num `.env`, a partir do `.env.example`):

| Variável | Padrão | O que faz |
| -------- | ------ | --------- |
| `WASTE_PUBLIC` | 0 | 1 = site público: sem re-treino pela interface; correções só por doação |
| `WASTE_REGIOES` | `storage/regioes.txt` | lista fechada de bairros/regiões do painel |
| `WASTE_MINIMO_CELULA` | 10 | mínimo de itens para um número aparecer no painel e nos dados abertos |
| `WASTE_LIMITE_POR_MINUTO` | 30 | fotos por minuto por IP em `POST /detect`; 0 = sem limite |
| `WASTE_API_KEYS` | vazio | chaves que passam do limite (cabeçalho `X-API-Key`) |
| `WASTE_CORS_ORIGINS` | `*` | de onde o site pode chamar a API, se ficarem em endereços diferentes |
| `WASTE_DB_PATH` | `storage/detections.db` | onde fica o banco |

As demais (modo de detecção, modelos) estão no README.

## Backup e privacidade

- Faça cópia de `storage/` (banco, correções e a lista de regiões). Com o container parado, basta copiar a pasta;
  com ele rodando, use `sqlite3 storage/detections.db ".backup backup.db"`.
- O servidor não guarda fotos de quem usa o site (só as correções doadas ou as do próprio aplicativo), nem IP no
  banco. O limite por minuto guarda o IP só na memória, por 1 minuto. Veja `PRIVACIDADE.md`.
- Quem cria um grupo pode apagá-lo com tudo o que foi registrado nele (página do relatório).
- Os dados abertos (`/dados-abertos.csv`) são públicos por desenho: só somas, com o mínimo por célula.

## Atualizar

```bash
git pull
docker compose up -d --build
```

O banco é migrado sozinho (colunas novas são adicionadas sem apagar nada).
