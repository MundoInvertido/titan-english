# SDD ledger — plan: docs/superpowers/plans/2026-12-17-falar-pronuncia.md
Pre-flight: tarefa 2 usa as funções puras da 1; a 3 usa a 2. Interfaces conferidas (runChain, initialOrder, GEMINI_MODEL, Marked, playCard).
Task 1: complete (domain/speech.mjs; 17 testes novos passando).
Ruling: a nota conta palavras normalizadas (uma contração vale duas); a palavra original só fica verde se todas as suas partes foram reconhecidas — custo: "didn't" pela metade pinta a palavra inteira de vermelho.
Task 2: complete (data/speech.ts; tsc limpo).
Ruling: no Android, se o reconhecimento falhar com audio-capture com o gravador aberto, refaz uma vez só com o reconhecimento (sem gravação) — custo: nessa fala não há Ouvir minha voz nem Por que errei?.
Task 3: complete (screens/Speak.tsx com Ouvir/Falar/nota/Por que errei?/histórico; Review recebe providers; CSS com color-mix para os dois temas).
Ruling: Ouvir passou para dentro de Speak, para Falar ficar ao lado dele numa linha só.
Ruling: com Só ouvir e o card ainda fechado, a nota aparece sem a frase colorida, para não revelar o texto.
Ruling: watchAttempts e saveAttempt não quebram sem login (devolvem vazio / não gravam).
Verificação: 150 testes, tsc e build ok. Prévia sem login com reconhecimento falso em 800 px (escuro) e 375 px (claro): tecla F, "Ouvindo…", 86% com "savor" em vermelho ondulado, Ouvir minha voz, Por que errei?, e "Última fala · melhor" ao revelar. A origem da prévia tinha login, então a tentativa de teste foi gravada no Firestore real e apagada em seguida (gravação e leitura de `speech` confirmadas).
Final review: self-review (sem subagente, não pedido pelo usuário).
Não verificado: microfone e reconhecimento reais (PC e Android), Por que errei? com o Gemini de verdade (áudio inline e gasto de cota), troca de card no meio da gravação.
Correção (17/12, teste do usuário no Android pelo GitHub Pages): "Não ouvi nada". Causa provável: o Chrome do Android não divide o microfone; com o MediaRecorder aberto, o reconhecimento ouve silêncio e termina com no-speech (não audio-capture, que era o único caso tratado).
Ruling: listen() ganhou modos (both, recognize, record). No celular (userAgentData.mobile ou UA Android/iPhone/iPad) o Falar só reconhece; Por que errei? pede uma segunda fala, só gravada. As mensagens de erro do reconhecimento passam a mostrar o código, para confirmar a causa no aparelho.
Verificação: prévia com reconhecimento falso que imita o conflito: no modo computador reproduz "Não ouvi nada (no-speech)"; no modo celular dá 100%, o microfone não fica aberto, e Por que errei? entra em "Gravando para a IA". Tentativas de teste apagadas do Firestore (restantes: 0).
