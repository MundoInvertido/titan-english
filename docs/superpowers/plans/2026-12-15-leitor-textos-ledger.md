# Ledger — plan: docs/superpowers/plans/2026-12-15-leitor-textos.md
Pre-flight: T3 consome funções da T1 (cleanText, splitParagraphs, splitParts, normalizeSelection, addsHighlight) e translateHighlight da T2; T4 consome data/texts.ts (T3) e segmentsOf/normalizeSelection (T1). Assinaturas conferidas no plano.
Base: 2e32163 (branch main)
Task 1: complete (commits 2e32163..f090d97, tests: node --test tests/*.test.mjs → exit 0 — 56 pass, 0 fail). Nota: a primeira linha 'complete' foi escrita com 1 teste falhando (erro no próprio teste, posições erradas) e corrigida em seguida.
