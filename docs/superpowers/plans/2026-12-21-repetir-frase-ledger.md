# Ledger — plan: docs/superpowers/plans/2026-12-21-repetir-frase.md
Setup: Ruling: commits em main e revisão própria, sem subagente — prática e regra do projeto — revisão mais fraca que uma leitura nova.
Setup: Ruling: segui direto do desenho ao plano e à execução, sem pedir revisão do plano — o usuário aprovou com "prossiga" e o desenho é pequeno — se errado, o usuário vê o plano só depois.
Task 1: complete (paradas por modo, readStopMode, MIN_REPEAT_WORDS) — npm test 367/367.
Task 2: Ruling: sem prévia sem login do painel Repita; conferido direto com login na Task 3 — o microfone fica bloqueado no painel do Claude de qualquer jeito — se errado, um estado visual do painel passou sem prévia.
Task 3: fixed Ouvir de novo/Devagar não pausavam no fim (o player ainda informava o tempo antigo depois do pulo e a pausa acontecia antes de tocar) — teste replayTick RED→GREEN, suíte 368/368; o mesmo conserto vale para o "Ouvir no vídeo" do Sua vez.
Task 3: verificado com login na 5174: valor antigo "on" lido como Nas perguntas; Em cada frase parou na 1ª frase; Devagar a 0,75× pausou no fim (5,1 s); R tocou a 1×; Enter continuou a 1× e parou na frase seguinte; Grifar a frase recusou corretamente frases com grifo dentro.
Final review: self-review — sem achados novos além do consertado acima.
Final: minor (deferred): Enter no painel Repita com o foco em Falar continua em vez de falar (Espaço fala).
