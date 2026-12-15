# Ledger — plan: docs/superpowers/plans/2026-12-15-baralhos.md
Pre-flight: T2 consome planDeckMigration/NO_DECK da T1; T3 consome deckRows/deckQueue (T1) e watchDecks/Deck (T2); T4 consome renameDeck/deleteDeck/moveCard (T2). Assinaturas conferidas no plano.
Base: 814eeed (branch main)
Task 1: complete (commits 814eeed..30285cc, tests: node --test tests/*.test.mjs → exit 0 — 47 pass, 0 fail)
Task 1: Ruling: buildQueue ganhou 5º parâmetro opcional inScope (filtro de cards) em vez de filtrar a fila depois — assim o limite global de novos/revisões do dia vale ao estudar um baralho e as expressões já vistas em outros baralhos continuam contando — custo: assinatura da fila mudou (compatível, parâmetro opcional).
Task 2: complete (commits ..5836f0c, tests: node --test tests/*.test.mjs → exit 0 — 48 pass, 0 fail; tsc limpo)
Task 2: Ruling: importer.ts e scripts/pack.mjs NÃO gravam deckId — a migração automática ao abrir liga qualquer card sem baralho (importado, restaurado ou criado), então há um único caminho e nada para esquecer — custo: logo após importar, há um instante em que os cards aparecem em "Sem baralho" até a migração rodar.
Task 3: complete (commits ..ffc3ca0, tests: node --test tests/*.test.mjs → exit 0 — 48 pass; tsc limpo; build ok). Conferido por prévia temporária sem login (removida): tabela, estudo de um baralho, celular. Não conferido com login real.
Task 4: complete (commits ..451a015, tests: node --test tests/*.test.mjs → exit 0 — 48 pass; tsc limpo; build ok). Regra 'baralho apagado não some de Estudar tudo' coberta em decks.test.mjs (Task 1). Ações não exercitadas no navegador (exigem Firestore/login).
Final review: self-review (no subagents; user did not ask for them). Review Focus conferido: migração idempotente (teste 'migrar de novo'); source vazio → sem-baralho (teste); baralho apagado não some de Estudar tudo (teste); limite global ao estudar um baralho (teste); backup antigo sem decks (teste). Regras do Firestore já cobrem a coleção decks (regra genérica) — não precisa publicar regras.
Final: minor (deferred): migração grava o título da nota ao criar baralho; se outro aparelho renomear o baralho no mesmo instante, o título volta ao nome da nota (janela de segundos, só na primeira abertura).
Final: minor (deferred): card importado depois de apagar o baralho da sua nota fica em 'Sem baralho' (o baralho apagado continua conhecido).
Final: minor (deferred): ações de renomear/apagar/mover usam prompt/confirm do navegador e não foram exercitadas com Firestore real.
