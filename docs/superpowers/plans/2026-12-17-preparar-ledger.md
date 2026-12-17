# SDD ledger — plan: docs/superpowers/plans/2026-12-17-preparar.md
Pre-flight: tarefas 2→3→4 consomem o que a anterior produz; interfaces conferidas (buildCards, createCards, isPending, sentenceOf).
Task 1: complete (pronúncia/IPA no pedido da IA; testes 73/73).
Task 2: complete (domain/prepare.mjs; testes 80/80).
Task 3: complete (data/prepare.ts, Highlight com pronunciation/ipa/prepared/dismissed; tsc limpo).
Task 4: complete (screens/Prepare.tsx, rota, CSS; prévia sem login em desktop e celular; build ok).
Ruling: a frase do texto usa a tradução da expressão como verso (a IA não traduz a frase inteira) — editável na tela — custo: verso menos natural até o usuário editar.
Ruling: "Gerar pronúncia" reutiliza retranslate (refaz tradução e exemplos também) — mais simples que um pedido só de pronúncia — custo: sobrescreve a tradução do grifo, não os campos já editados na tela.
Final review: self-review (sem subagente, não pedido pelo usuário).
Não verificado: gravação real no Firestore (createCards, dismiss), IA real devolvendo pronúncia, criação de card na revisão.
