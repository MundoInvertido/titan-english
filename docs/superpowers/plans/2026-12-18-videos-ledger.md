# SDD ledger — plan: docs/superpowers/plans/2026-12-18-videos.md
Pre-flight: a Tarefa 2 consome pickTrack/json3ToLines da 1; a 3 consome splitSentences/splitParts existentes; a 4 consome 1–3; a 5 consome youtubeId/parseCaptions/fetchCaptions/createVideo; a 6 e a 7 consomem loadPartsWithTimes, sentenceRange e videoMomentFor. Nomes e tipos conferem.
Ruling: trabalhar na main, sem ramo — HANDOFF (seção 8) fixa commit por tarefa e push na main, e outra conversa usa a mesma pasta (trocar de ramo mexeria no trabalho dela) — custo: commit ruim direto na main (revertível).
Ruling: ledger em docs/superpowers/plans (padrão do projeto) — custo: nenhum.
Task 1: complete (domain/captions.mjs; 5 testes novos; npm test → 190/190).
Task 2: Ruling: a biblioteca não diz se a legenda é manual ou automática — kind 'unknown' nesse caso — custo: o app não distingue a origem quando cai na reserva.
Task 2: Ruling: pedido sem Origin recebe 403 (só o site usa o servidor) — custo: testar no navegador direto exige o cabeçalho.
Task 2: complete (worker/ publicado como titan-legenda; 5 testes; curl com Origin → "John Piper: Don't Waste Your Life", 637 linhas manual en; sem origem/evil → 403; v=abc → 400; npm test → 195/195).
Task 3: Ruling: acrescentei acceptable(chunk, paragraphs) = sameWords + linhas dentro do pedaço e sem voltar atrás — número de linha errado daria tempo errado — custo: mais pedaços caem na reserva crua.
Task 3: Ruling: assemble supõe parágrafo menor que 300 KB (splitParts não corta) — parágrafos de 3 a 6 frases — custo: tempos desalinhados num caso impossível na prática.
Task 3: complete (domain/video-text.mjs; 7 testes; npm test → 202/202).
Task 4: Ruling: tipos CaptionLine e PolishedSentence ficam em llm.ts (junto de polishWithLlm) — custo: nenhum.
Task 4: complete (data/videos.ts, polishWithLlm, TextDoc.video, loadPartsWithTimes; tsc sem erros; npm test → 202/202).
