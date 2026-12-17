# Ledger — plan: docs/superpowers/plans/2026-12-17-gerar-frases-audio.md

Branch: `gerar-frases-audio` (base 465fb85).

Setup: Ruling: ledger neste arquivo (como nos planos anteriores) e não em `.superpowers/sdd/` — é o padrão do projeto pedido pelo usuário — custo: nenhum.
Setup: Ruling: revisão final feita por mim, sem subagente — regra do usuário "sem subagentes a menos que peça" — custo: revisão menos independente.

## Pre-flight
| Produz | Consome | Achado |
| --- | --- | --- |
| T1 `generateWithLlm` | T2 Prepare | ok |
| T2 `Card.audioPending/audioClaim` | T3 `nextVoiceJob`, T4 `claimCard`/`saveCardAudio` | ok |
| T3 `speechRequest`, `pcmFrom`, `applyOutcome`, `freshUsage` | T4 `synthesize`, T5 fila | ok |
| T4 `voiceUsage` em Settings | T5 grava, T6 mostra; `Settings.tsx` lia `geminiVoice` | T4 já troca a leitura em Settings.tsx |
| T3 `shouldRun` (definido em T5, em voice.mjs) | T5 | ok |

Task 1: Ruling: o tsc do Task 1 só fica limpo no Task 2 (Prepare.tsx ainda importava as funções removidas); os dois vão no mesmo commit — custo: um commit maior.
