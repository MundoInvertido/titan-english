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
Task 5: Ruling: um só botão "Adicionar vídeo" (título vazio usa o do YouTube) em vez de buscar e depois salvar — menos passos — custo: o título só aparece depois de salvo.
Task 5: Ruling: a IA ajusta 3 partes ao mesmo tempo — na prévia cada parte levou ~40 s e o sermão de 5 partes levou ~4 min — custo: provedor com limite por minuto pode recusar e a parte cai na reserva crua.
Task 5: Ruling: ícone Video do lucide (o lucide 1.x não tem mais o ícone Youtube) — custo: nenhum.
Task 5: prévia real (logado): link inválido → "Link do YouTube inválido."; JHdB1dYAteA → legenda pelo servidor (CORS de localhost ok), 5 partes ajustadas pela IA, leitor abriu com o texto pontuado. Colar a transcrição não foi testado na prévia (parseCaptions coberto por teste).
Task 5: complete (AddVideo.tsx, Study.tsx, main.tsx; tsc sem erros; npm test → 202/202).
Task 6: Ruling: videoMomentFor recebe também o texto do parágrafo (videoMomentFor(times, part, para, paragraph, offset)) — sem ele não dá para achar a frase do offset — custo: nenhum.
Task 6: Ruling: acrescentei sentenceAtTime(times, sec) — Repetir frase repete a frase que está tocando no vídeo — custo: com tempos aproximados pode pegar a frase vizinha.
Task 6: Ruling: o VideoPlayer recebe pedidos (seek com contador n, pause com contador) em vez de expor métodos — segue o estilo de props do app — custo: nenhum.
Task 6: Ruling: tocar num grifo (mark) não move o vídeo — o toque abre o grifo — custo: nenhum.
Task 6: prévia real: player no alto e fixo ao rolar; tocar em "I can almost pinpoint the class" levou o vídeo à frase; Repetir frase ficou 16 s em "Something came alive that has never died"; ligar o Ouvir pausou o vídeo.
Task 6: complete (youtube-player.ts, VideoPlayer.tsx, Reader.tsx, styles.css, sentenceRange/videoMomentFor/sentenceAtTime com 3 testes; tsc sem erros; npm test → 205/205).
Task 7: Ruling: o momento do card é lido da parte do grifo na hora de criar (videoMomentOf em data/prepare.ts), com o parágrafo da parte (o contexto do grifo é cortado em 600 caracteres) — custo: uma leitura a mais ao criar cards de vídeo.
Task 7: Ruling: o teste de ida e volta do backup passou antes da mudança (o JSON já leva qualquer campo); a mudança real está em backup.ts (exporta partTimes e grava times ao restaurar), sem teste automático — custo: restauração de tempos só verificada pelo tipo.
Task 7: complete (prepare.mjs com video, Card.video, CardVideo na Revisão, backup com partTimes; 2 testes; tsc sem erros; npm test → 207/207). Ouvir no vídeo na Revisão fica para o teste no site real (Tarefa 8).
Final review: self-review (sem subagentes, regra do projeto).
Final: fixed Ouvir no vídeo voltava ao começo a cada 30 s (pedido recriado a cada redesenho da Revisão) — pedido fixo em useState; sem teste automático (componente), tsc e suíte 207/207.
Final: minor (deferred): frase cortada na divisa de dois pedaços de 150 linhas vira dois parágrafos (visto no sermão: "published a" / "mediocre poem").
Final: minor (deferred): colar a transcrição não foi testado na prévia.
Final: site real (após publicar 7598915): grifo "Jesus" no sermão → card "Look to Jesus." no baralho do vídeo → Ouvir no vídeo tocou e parou sozinho. Dois achados no teste:
Final: fixed tempo da frase cedo demais (todas as frases de uma linha da legenda ganhavam o início da linha; o card tocou ~10 s antes) — wordClock reparte o tempo da linha entre as palavras e assemble usa a primeira palavra de cada frase; testes "wordClock reparte…" e "assemble dá a cada frase…" RED→GREEN, suíte 208/208.
Final: Ruling: timesFor saiu (substituído por wordClock + assemble) e o teste antigo de assemble ganhou dados coerentes (as palavras da legenda iguais às do texto) — custo: nenhum.
Final: fixed duplo clique para selecionar fazia o vídeo pular — o pulo espera 350 ms e desiste se o toque virou seleção; sem teste automático (componente).
Final: minor (deferred): o sermão adicionado no teste guarda os tempos antigos (por linha); adicioná-lo de novo dá tempos melhores.
Final: minor (deferred): na Revisão, a caixa "Dicas de pronúncia" apareceu duas vezes depois de abrir Ouvir no vídeo (não investigado; pode ser do CardTips).
Final: publicado 3179150 (Firebase + push). Servidor de teste titan-legenda-teste apagado.
Final: BLOQUEIO — depois de publicar, o servidor real acertou só 1 de 8 chamadas: o YouTube responde "LOGIN_REQUIRED Sign in to confirm you're not a bot" à Cloudflare (a biblioteca: "too many requests from this IP"/"Transcript is disabled"). No PC o mesmo código funciona. O 502 agora traz `detail` com o motivo (teste escrito depois do código). Teste de outros clientes do YouTube (spike/cf-legenda) montado, mas a publicação foi barrada pelo modo automático; não rodou.
Pedido 18/12 (após o bloqueio): servidor repete até 6 rodadas (direto + biblioteca, 700 ms entre elas); se ainda falhar, o Gemini transcreve o vídeo pelo link do YouTube (Firebase AI Logic, fileData) — texto da IA, avisado ao usuário; título pelo oEmbed do YouTube; Textos e Vídeos separados no menu (#/estudar e #/videos).
Ruling: a reserva do Gemini usa sempre o Firebase AI Logic (não a lista de provedores), porque só ele aceita o link do YouTube — custo: se a cota do Gemini acabar, sobra colar a transcrição.
Ruling: tempos pedidos ao Gemini em "MM:SS" (no teste, números vieram como 103 = 1:03) — custo: nenhum, o leitor já entendia MM:SS.
Medido: vídeo de 4 min (CIMZH7DEPPQ) ≈ 14 mil tokens e 66 s no Gemini; um sermão de 57 min daria perto de 850 mil tokens e deve passar da cota gratuita.
Ruling: as 6 rodadas dentro de um pedido ao servidor deram só 2 de 5 no sermão (o pedido inteiro sai pelo mesmo caminho da Cloudflare); o app também repete o pedido até 4 vezes antes do Gemini — custo: até ~1 min de espera antes da reserva.
Pendências 18/12: fixed parágrafo cortado no meio da frase (e na divisa dos pedaços) — assemble junta parágrafo sem ponto final ao seguinte; teste "assemble junta o parágrafo…" RED→GREEN.
Pendências 18/12: fixed "Dicas de pronúncia" duas vezes na Revisão — CardTips e CardVideo tinham a mesma key (card.id) como irmãos; CardVideo usa `${card.id}-video`; sem teste automático (componente).
Pendências 18/12: cópias de publicação e registros .git/worktrees antigos apagados; HANDOFF atualizado.
18/12 (vídeo de 47 min o3lP3g7YF4g falhou): o Gemini recebia o vídeo inteiro (~700 mil tokens). Agora vai em trechos de 10 min com fps 0,1 (videoMetadata em fileData: fora do tipo do SDK, mas aceito — 13,7 mil → 4,7 mil tokens no vídeo curto; 10 min do vídeo longo ≈ 14 mil). Trecho depois do fim: 400 "empty, corrupted, or malformed" → fim. 429 "overloaded" é passageiro → o trecho é pedido de novo (até 4×, pausas de 15/30/45 s); outros erros interrompem tudo. Testes: transcribe (trechos, placeSegment) e retry (pausa) RED→GREEN.
Ruling: OpenAI não transcreve pelo link (só arquivo de áudio, e baixar o áudio do YouTube esbarra no mesmo bloqueio) — fica só o Gemini.
