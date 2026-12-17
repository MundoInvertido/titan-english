# SDD ledger — plan: docs/superpowers/plans/2026-12-17-falar-pronuncia.md
Pre-flight: tarefa 2 usa as funções puras da 1; a 3 usa a 2. Interfaces conferidas (runChain, initialOrder, GEMINI_MODEL, Marked, playCard).
Task 1: complete (domain/speech.mjs; 17 testes novos passando).
Ruling: a nota conta palavras normalizadas (uma contração vale duas); a palavra original só fica verde se todas as suas partes foram reconhecidas — custo: "didn't" pela metade pinta a palavra inteira de vermelho.
