# Cards — barra gamificada: plano

**Goal:** barra com etapas, XP e nível próprios no estudo dos cards.
**Spec:** docs/superpowers/specs/2026-12-24-cards-jogo-design.md

## Atenção
- As revisões chegam depois dos cards ao abrir: a contagem salta e não pode comemorar.
- Card difícil volta para a fila: a barra recua e a etapa continua acesa.
- Responder o mesmo card de novo no dia: sem XP.
- Sem internet: o XP vai no lote da resposta.

- [x] **1. Regras** — `src/domain/card-game.mjs` (`CARD_XP`, `marksFor`, `crossedMark`, `answerXp`), testes em `tests/card-game.test.mjs`.
- [x] **2. Dados** — `src/data/card-stats.ts` (`watchCardStats`, `cardXpPatch`, `addFinishBonus`) e parâmetro `xp` em `answerCard`.
- [x] **3. Tela** — `StudyProgress` (barra), `CardSummary` (fim), ligação em `Review` e `main`.
- [x] **4. Conferir** — testes, tipos e tela com dados simulados.
