# Segurança

## Como avisar sobre uma falha

**Não abra uma Issue pública** para falhas de segurança. Use o aviso privado do GitHub: aba **Security** →
**Report a vulnerability** neste repositório.

Diga o que acontece, como reproduzir e o que poderia ser exposto. Respondemos assim que possível.

## O que nos interessa

- Vazamento de dados pessoais ou das correções doadas (`src/community.py`).
- Envio ou leitura de arquivos fora do que a API deveria permitir (`src/api.py`).
- Tokens ou segredos expostos (Hugging Face, Gemini).
- Falhas no aplicativo para Windows ou no instalador.

## Segredos

Tokens ficam em variáveis de ambiente ou nos *secrets* do GitHub, nunca no código. Use o `.env.example` como modelo
e não faça commit do `.env`.
