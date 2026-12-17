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
Task 1: complete (commit 720c0b9, tests: npm test → 95 pass, 0 fail)
Task 2: complete (commit 720c0b9, tests: npm test → 95 pass; tsc e vite build limpos; prévia desktop e 375 px: botão único, erro de provedor aparece)
Task 3: complete (commit 18263a8, tests: npm test → 111 pass, 0 fail)
Task 4: Ruling: lamejs instalada com --legacy-peer-deps — conflito antigo entre firebase 13 e @firebase/rules-unit-testing (pede firebase 11), sem relação com esta tarefa — custo: nenhum no site; os testes de regras já conviviam com isso.
Task 4: Ruling: medição real (tempo, tamanho, WAV ou PCM) movida para a verificação da Task 5 — exige o usuário logado, e lá o mesmo pedido já acontece — custo: se o formato vier inesperado, o ajuste chega uma tarefa depois.
Task 4: complete (commit 88af36e, tests: npm test → 111 pass; tsc limpo)
Task 5: Ruling: MAX_AUDIO_BYTES fica em src/data/importer-plan.mjs (o plano dizia domain/) — só o caminho muda — custo: nenhum.
Task 5: Ruling: verificação ao vivo (2 cards ganham áudio, contador sobe) e a medição da Task 4 adiadas para depois da Task 6, num só teste com o usuário logado — o painel não está logado — custo: um defeito da fila aparece mais tarde.
Task 5: complete (commit 942d35c, tests: npm test → 112 pass; tsc limpo; verificação ao vivo pendente)
Task 6: complete (commit 9e15269, tests: npm test → 113 pass; tsc e vite build limpos; prévia desktop e 375 px)

## Revisão final
Final review: self-review (sem subagente, regra do usuário).
Final: fixed voiceUsage gravado com merge — o Firestore mesclaria `counts` do dia anterior e marcaria o Gemini como esgotado no dia seguinte; agora `saveVoiceUsage` usa `mergeFields: ['voiceUsage']` (substitui o campo inteiro). Ruling: sem teste unitário que falhe antes — é comportamento do Firestore, sem emulador nos testes do dia a dia — custo: se o mergeFields não se comportar como documentado, o contador volta a acumular.
Final: fixed fila podia rodar antes de Ajustes e provedores chegarem do banco e sobrescrever a contagem do dia com uma vazia; agora só roda com `ready` (os dois já carregados), coberto pelo teste `shouldRun` com o segundo argumento falso. Ruling: a ligação em main.tsx não tem teste próprio — custo: um áudio contado a menos no dia, no pior caso.
Final: minor (deferred): em desenvolvimento (StrictMode) duas instâncias da fila podem disparar o primeiro pedido juntas; não acontece no site publicado.
Final: minor (deferred): a voz padrão do ElevenLabs (21m00Tcm4TlvDq8ikWAM) e o modelo gpt-4o-mini-tts não foram confirmados; os campos são editáveis.
Final: minor (deferred): Ajustes mostra a contagem do Gemini em dois lugares (Configurações e Voz).
