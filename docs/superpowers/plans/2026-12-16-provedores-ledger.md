# Ledger — plan: docs/superpowers/plans/2026-12-16-provedores.md
Pre-flight: T2 consome PROVIDERS/chatComplete/validateConfig (T1); T3 consome data/providers.ts, data/llm.ts (T2) e quickTranslate (T1). Assinaturas conferidas.
Base: ad04e9c (branch main)
Task 1: complete (commits ..20e7b83, tests: node --test tests/*.test.mjs → exit 0 — 71 pass, 0 fail)
Task 2: complete (dados e roteamento; commit junto da Task 3; tsc limpo, 71 pass)
Task 2: Ruling: a tela Provedores é uma seção própria em #/ajustes (main.tsx), não dentro de Settings.tsx — arquivo menor e testável — custo: nenhum relevante.
Task 3: complete (commit 39c88cd, tests: node --test tests/*.test.mjs → 71 pass; tsc limpo; build ok). Prévia sem login (removida): tradução real do Google, cadeado, validação de endereço. CORS do endpoint compatível do Gemini: preflight 200 OK.
Final review: self-review (no subagents; user did not ask). Corrigido: status sumia ao salvar (key por updatedAt) e campos não limpavam ao apagar chaves.
Final: minor (deferred): 'Testar' e 'Salvar' não exercitados com chave real nem Firestore real; fallback MyMemory e Copiar não exercitados no navegador.
Final: minor (deferred): modelos sugeridos por provedor podem mudar; o campo é editável.
