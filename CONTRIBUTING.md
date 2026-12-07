# Como contribuir com o V.E.R.D.E.

Obrigado por ajudar! O V.E.R.D.E. é **apoio à separação do lixo**: não substitui catadores e cooperativas e não
deve ser usado para fiscalizar ou punir ninguém. Contribuições que vão contra isso não serão aceitas.

## Achou um erro de classificação?

Abra uma Issue com o modelo **"Classificou errado"**. Diga o que era o objeto, em qual lixeira o V.E.R.D.E. pôs e
em qual deveria ir. **Não envie fotos com pessoas, rostos, placas, documentos ou o endereço da sua casa.** Recorte só
o objeto.

## É de uma cooperativa e quer medir o sistema com o lixo da sua região?

Veja [docs/GABARITO.md](docs/GABARITO.md): fotos separadas por vocês, só para medir (nunca para treinar).

## Achou um erro numa dica de descarte?

Abra uma Issue com o modelo **"Dica de descarte"**. O catálogo fica em `web/lib/descarte.ts`. Diga de onde vem a
informação (prefeitura, cooperativa, fabricante) e a sua cidade, se a regra for local. Regras de cidade (`web/lib/cidade.ts`)
só entram com fonte e data de verificação.

## Código

1. Rode os testes antes de abrir o PR:
   - Python: `iniciar testes` (Windows) ou `python -m pytest`
   - Site: `cd web && npm ci && npm run lint && npm run build`
   - Acessibilidade: `cd web && npx playwright install chromium && npm run a11y`
2. Textos para quem usa: português do Brasil, frases curtas, sem jargão.
3. Cor nunca sozinha: toda lixeira aparece também com nome, ícone e padrão.
4. Números de acerto e de impacto vêm de medição (`reports/`) e são mostrados com o aviso de estimativa. Não
   invente números.
5. Um modelo novo só entra com acerto **por categoria** igual ou melhor no conjunto de teste e com aprovação manual
   (veja os workflows *Treinar* e *Aprovar*).

## Compromissos do projeto

- Não substituir a triagem manual nem postos de trabalho de catadores e cooperativas.
- Não criar ranking individual de alunos nem usar o app para fiscalizar ou punir moradores.
- Dados pessoais: o mínimo possível, com consentimento, e nunca de crianças (veja `PRIVACIDADE.md`).
