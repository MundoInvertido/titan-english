# SDD ledger — plan: docs/superpowers/plans/2026-12-21-responder-video.md
Setup: Ruling: commits em main, não num ramo — é a prática do projeto (HANDOFF: cada tarefa termina com commit; publicar = push de main; todos os planos anteriores foram assim) e a regra do usuário vale sobre a skill — se errado, custa um ramo a menos para revisar antes de juntar.
Setup: Ruling: revisão final feita por mim, sem subagente — regra do projeto: sem subagentes a menos que o usuário peça — revisão mais fraca que uma leitura nova.
Pre-flight: T2 consome cardId de domain/prepare.mjs (existe: cardId(highlightId,en) → "h-<id>-<hash>"); T3 consome Correction/parseCorrection de T2 e listen/transcribe/remoteScoring de data/speech.ts (existem com essas assinaturas); T4 consome questionStops/dueStop/stopKey/contextBefore de T1 e AnswerVideo/questionWithLlm de T3 — sem conflito.
Task 1: complete (commits 1b2ea3b..54ca232, tests: npm test → exit 0 — ℹ duration_ms 5837.9099 (log: task-1-tests.log))
Task 2: complete (commits 54ca232..215d5cf, tests: npm test → exit 0 — ℹ duration_ms 5407.8109 (log: task-2-tests.log))
Task 3: Ruling: AnswerVideo ganhou as props error (erro ao criar a pergunta) e correct/saveCard trocáveis para a prévia — o plano não previa onde mostrar o erro da pergunta nem como testar sem login — se errado, só props a mais.
Task 3: complete (commits 215d5cf..92cf133, tests: npm test → exit 0 — ℹ duration_ms 5593.4524 (log: task-3-tests.log))
Task 4: Ruling: Ouvir no vídeo pausa no fim da pergunta por um ref no onTime (replayEnd) — o player só pausa em end com stopAtEnd, que o leitor não usa — se errado, o vídeo segue tocando depois da pergunta.
Task 4: verificado com login na 5174: parada em 'Do people pray like Christians?', Esc/Continuar, sem repetir, parada na seguinte; Responder aqui com IA real (provedor com chave funcionou no localhost); correção real; card criado e visto na Biblioteca (card de teste no baralho do vídeo).
Task 4: complete (commits 92cf133..a746a0b, tests: npm test → exit 0 — ℹ duration_ms 5895.9359 (log: task-4-tests.log))
Final review: self-review (no subagent tool by project rule)
Final: fixed gravação interrompida a cada redesenho do leitor (efeito com [onContinue] fechava o microfone) — sem teste de componente no projeto; corrigido com ref e conferido por tsc + suíte 365/365.
Final: minor (deferred): perguntas citadas (ex.: 'Your kingdom come"?') também param o vídeo; são frases do texto que terminam com ?.
