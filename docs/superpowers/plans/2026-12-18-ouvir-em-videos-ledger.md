# SDD ledger — plan: docs/superpowers/plans/2026-12-18-ouvir-em-videos.md
Pre-flight: a Tarefa 3 consome a 1 (queryOf, captionSegments, captionText, sayTarget, fetchMessage, ACCENTS) e a 2 (loadYouglish, readAccent, saveAccent, YGWidget); a 2 usa accentOrDefault da 1. Nomes e tipos conferem.
Ruling: trabalhar na main, sem ramo — o HANDOFF (seção 8) fixa commit por tarefa e publicação por push na main, e outra conversa commita na mesma main — custo: um commit ruim vai direto para a main (revertível).
Ruling: ledger em docs/superpowers/plans (padrão do projeto) em vez de .superpowers/sdd — custo: nenhum.
Task 1: complete (domain/youglish.mjs; 5 testes novos; npm test → 184/184).
Task 2: complete (data/youglish.ts; tsc limpo). Ruling: se onYouglishAPIReady chegar sem YG.Widget, conta como falha (permite tentar de novo) — custo: nenhum.
