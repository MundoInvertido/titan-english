# SDD ledger — plan: docs/superpowers/plans/2026-12-18-ouvir-em-videos.md
Pre-flight: a Tarefa 3 consome a 1 (queryOf, captionSegments, captionText, sayTarget, fetchMessage, ACCENTS) e a 2 (loadYouglish, readAccent, saveAccent, YGWidget); a 2 usa accentOrDefault da 1. Nomes e tipos conferem.
Ruling: trabalhar na main, sem ramo — o HANDOFF (seção 8) fixa commit por tarefa e publicação por push na main, e outra conversa commita na mesma main — custo: um commit ruim vai direto para a main (revertível).
Ruling: ledger em docs/superpowers/plans (padrão do projeto) em vez de .superpowers/sdd — custo: nenhum.
Task 1: complete (domain/youglish.mjs; 5 testes novos; npm test → 184/184).
Task 2: complete (data/youglish.ts; tsc limpo). Ruling: se onYouglishAPIReady chegar sem YG.Widget, conta como falha (permite tentar de novo) — custo: nenhum.
Task 3: Ruling: o widget manda a legenda codificada como endereço (%20, %5B…); captionSegments passou a decodificar (teste novo RED→GREEN, 185/185) — custo: legenda com "%" seguido de dois hexadecimais legítimos seria decodificada.
Task 3: Ruling: components 84 (sem a legenda do widget, componente 8), porque a nossa legenda já mostra a frase e a dele duplicava — custo: perde o destaque palavra a palavra do YouGlish.
Task 3: Ruling: sem altura fixa no widget (com height o YouGlish rola por dentro e esconde o vídeo); legenda e Falar ficam acima do vídeo e o crédito logo abaixo do título, para ficarem sempre visíveis — custo: o tutor "Stacy" do YouGlish aparece abaixo do vídeo, rolando.
Task 3: Ruling: o widget é montado num elemento criado fora do React (o YouGlish troca o elemento) — custo: nenhum.
Task 3: Ruling: anel da nota copiado (componente Ring) em vez de exportar o ScoreRing do Speak, para não mexer no Speak enquanto a outra conversa o altera — custo: duas cópias pequenas do mesmo desenho.
Task 3: complete (HearVideos.tsx, botão no Reader, CSS hear-*; npm test 185/185, tsc e build ok).
Verificação (prévia sem login, apagada): "take it for granted" com 1552 vídeos, vídeo tocando e legenda acompanhando; sotaque Reino Unido lembrado e aplicado ("British English, 1 de 124"); "qzxv wplk" → "Nenhum vídeo com essa expressão." sem Falar; script bloqueado → erro em 5 s e Tentar de novo carrega; abrir/fechar rápido → um widget e um script só; 375 px claro sem rolagem lateral; Falar sem microfone → mensagem de permissão.
Não verificado: reconhecimento real e a nota no Falar (microfone bloqueado na prévia), celular real, botão dentro do leitor com login (testado só o painel).
Final review: self-review (sem subagente; o usuário não pediu).
Final: minor (deferred): o foco do teclado não entra no painel ao abrir (nem volta ao botão ao fechar).
Final: minor (deferred): a página atrás do painel continua rolando.
Final: minor (deferred): seleção só de pontuação buscaria texto vazio no YouGlish.
Ruling: publicar a partir de uma cópia limpa do commit (git worktree), não da pasta de trabalho — a outra conversa tem gemini-format.mjs sem commit, que entraria no build — custo: nenhum.
