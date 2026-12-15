# Ledger — plan: docs/superpowers/plans/2026-12-15-leitor-textos.md
Pre-flight: T3 consome funções da T1 (cleanText, splitParagraphs, splitParts, normalizeSelection, addsHighlight) e translateHighlight da T2; T4 consome data/texts.ts (T3) e segmentsOf/normalizeSelection (T1). Assinaturas conferidas no plano.
Base: 2e32163 (branch main)
Task 1: complete (commits 2e32163..f090d97, tests: node --test tests/*.test.mjs → exit 0 — 56 pass, 0 fail). Nota: a primeira linha 'complete' foi escrita com 1 teste falhando (erro no próprio teste, posições erradas) e corrigida em seguida.
Task 2: complete (commits ..5797762, tests: node --test tests/*.test.mjs → exit 0 — 60 pass, 0 fail; tsc limpo)
Task 2: Ruling: modelo = 'gemini-3.6-flash' (nome citado na documentação do SDK firebase/ai instalado) com responseMimeType application/json — não pude confirmar a cota gratuita sem o console — custo: se o modelo não existir/estiver fora da cota gratuita, o grifo fica 'error' com mensagem clara e basta trocar a constante GEMINI_MODEL.
Task 3: complete (commits ..6ebff1d, tests: node --test tests/*.test.mjs → exit 0 — 61 pass; tsc limpo). Funções do Firestore (createText, addHighlightTo etc.) só verificadas por tipos, não contra o banco real.
Task 3: Ruling: restoreBackup grava as partes de texto em lotes de 5, depois dos demais — partes de até 300 KB x 200 operações passariam do limite de 10 MB por lote — custo: restaurar textos grandes é um pouco mais lento.
