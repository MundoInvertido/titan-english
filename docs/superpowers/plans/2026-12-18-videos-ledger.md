# SDD ledger — plan: docs/superpowers/plans/2026-12-18-videos.md
Pre-flight: a Tarefa 2 consome pickTrack/json3ToLines da 1; a 3 consome splitSentences/splitParts existentes; a 4 consome 1–3; a 5 consome youtubeId/parseCaptions/fetchCaptions/createVideo; a 6 e a 7 consomem loadPartsWithTimes, sentenceRange e videoMomentFor. Nomes e tipos conferem.
Ruling: trabalhar na main, sem ramo — HANDOFF (seção 8) fixa commit por tarefa e push na main, e outra conversa usa a mesma pasta (trocar de ramo mexeria no trabalho dela) — custo: commit ruim direto na main (revertível).
Ruling: ledger em docs/superpowers/plans (padrão do projeto) — custo: nenhum.
Task 1: complete (domain/captions.mjs; 5 testes novos; npm test → 190/190).
