# Explicar com IA — plano

**Goal:** botão na Revisão que explica a expressão do card e guarda a explicação nele.
**Architecture:** pedido e leitura puros em `domain/explain.mjs`; `explainWithLlm` em `data/llm.ts`; `CardExplain` em `screens/Review.tsx`, irmão de `CardTips`.
**Spec:** `docs/superpowers/specs/2026-12-23-explicar-com-ia-design.md`
**Execução:** nesta conversa, sem subagentes (regra do projeto).

## Review Focus
- card sem expressão, ou com expressão igual à frase → explica a frase;
- IA devolve sem sentido ou fora do JSON → erro, nada é salvo;
- exemplos incompletos → descartados, sem quebrar o quadro;
- Refazer que falha → explicação anterior continua;
- responder o card durante o pedido → a explicação é salva no card certo.

### Task 1: pedido e leitura
Files: `app/src/domain/explain.mjs`, `app/tests/explain.test.mjs`
- [x] Testes falhando para `explainTarget(card) → string`, `explainLabel(target) → string`, `buildCardExplainPrompt(target, front, back) → string`, `parseCardExplain(text) → {meaning, usage, examples, caution} | null`
- [x] Implementar; `npm test` passa

### Task 2: tela
Files: `app/src/data/cards.ts`, `app/src/data/llm.ts`, `app/src/screens/Review.tsx`, `app/src/styles.css`
- [x] `Card.explanation?: Explanation`, aceito por `saveCardText`; `explainWithLlm(target, front, back, providers)`
- [x] `CardExplain` abaixo da tradução; `npm run build` passa
- [x] Conferir na tela: vazio, gerando, erro, salvo, Refazer, 375 px
