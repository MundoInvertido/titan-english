# Music — desenho

Data: 19/12/2026. Situação: aprovado pelo usuário em 19/12/2026 ("Jogo + estudo juntos").
Pesquisa de origem: conversa com o ChatGPT de 19/12 (LyricsTraining e projetos abertos), conferida nesta data.

## Intenção
Treinar o ouvido com músicas de que o usuário gosta, no estilo do LyricsTraining: o clipe toca, a letra aparece verso a verso e algumas palavras somem para ele completar. O que errou vira grifo e segue o caminho de sempre (Preparar → cards → Revisar). Uso pessoal, plano gratuito.

## Objetivos
- Nova entrada **Music** no menu Etapas, depois de Vídeos (`#/musicas`, `#/musicas/<id>`).
- **Adicionar música:** colar o link do YouTube; o app busca a letra no LRCLIB e o usuário escolhe uma; reserva: colar a letra (LRC com tempos ou texto simples).
- Na música, duas abas: **Jogar** e **Estudar**.
- **Jogar:** lacunas em versos, 4 níveis, responder por 4 opções ou digitando; o vídeo pausa no fim do verso com lacuna não resolvida; Repetir verso; acertos/erros; tela de resultado com as palavras erradas e um botão por palavra para virar grifo.
- **Estudar:** o leitor de hoje (grifar, tradução rápida, Preparar, Ouvir no vídeo), sem nada novo.
- Ajuste de sincronia (letra adiantada/atrasada) guardado por música, valendo nas duas abas.

## Fora desta versão
- Ditado (digitar o verso inteiro), karaokê com o Falar, dificuldade adaptativa, estatísticas ao longo do tempo.
- Busca de músicas/vídeos dentro do app (exigiria chave da API do YouTube).
- Editor de sincronia verso a verso (tipo SyncSong).
- Tradução do verso inteiro na tela do jogo.

## Anti-objetivos
- Publicar ou compartilhar o acervo de letras (direitos autorais): elas ficam só no Firestore do usuário.
- Esconder ou travar o player do YouTube: controles sempre visíveis e utilizáveis; a pausa é pela API oficial.
- Depender do servidor da Cloudflare ou da IA para criar uma música.
- Pedir cartão ou sair do plano gratuito.

## Restrições e fatos conferidos (19/12)
- **LRCLIB** (`https://lrclib.net/api/search?q=…`, `/api/get/<id>`) responde com `access-control-allow-origin: *`: o navegador chama direto. Grátis, sem chave. Cada resultado traz `trackName`, `artistName`, `duration` (s), `plainLyrics`, `syncedLyrics` (LRC). Teste com "amazing grace": 20 resultados, 15 com tempo.
- O tempo do LRC segue a faixa de áudio; o clipe oficial pode ter introdução ou cenas extras → letra deslocada. Daí o ajuste de sincronia.
- Os navegadores não deixam mudar o cabeçalho `User-Agent` no `fetch`; o app manda o pedido sem ele (o LRCLIB pede, mas não exige).
- Políticas do YouTube: pausar pela IFrame API é permitido; não cobrir nem bloquear o player.
- Projetos abertos usados só como referência de ideia (nenhum código copiado): fluency-forge (MIT, 0 estrelas, um arquivo de 2.600 linhas; dele vêm os 4 níveis), LinguaClip (AGPL, não copiar), TypingMania (Apache-2.0), LRCLIB (MIT).
- Outra conversa pode mexer na mesma pasta: `git add` só por arquivo.

## Formas consideradas
- **Música = texto com vídeo + jogo como tela nova (escolhida).** Reaproveita leitor, grifo, Preparar, cards, baralho e "Ouvir no vídeo" sem mudança; o novo é a busca no LRCLIB e o jogo.
- Módulo separado com coleção própria (`songs`): mais limpo no papel, mas duplicaria leitor, grifos e cards.
- Trazer o fluency-forge inteiro: JavaScript sem React, 2.600 linhas num arquivo, visual diferente do Titan Study; descartado.

## Como fica

### Dados
- Uma música é um `TextDoc` com `video: {id, lang: 'en', kind: 'lrclib' | 'pasted'}` e o campo novo `music: {artist, track, lrclibId?, offset: number, best?: Record<nível, {right, wrong, at}>}`. `offset` em segundos (positivo = letra mais tarde), começa em 0.
- Listas: **Vídeos** mostra textos com `video` e sem `music`; **Music** mostra os com `music`. Textos continuam sem `video`.
- Partes e tempos no formato de hoje (`texts/{id}/parts/{n}` com `paragraphs` e `times`): cada verso do LRC é um parágrafo; linha vazia ou intervalo longo no LRC separa estrofes (decisão do construtor, sem efeito na tela). `times[para].t` alinhado com `splitSentences` do verso: se o verso tiver mais de uma frase, as seguintes recebem tempos repartidos até o verso seguinte.
- Tempos gravados como vieram do LRC; o `offset` é somado na hora de tocar (jogo e leitor), nunca regravado nos tempos.
- Um baralho por música (kind `video`, como os vídeos), criado como em `createVideo`.
- Sem `syncedLyrics` (letra simples ou colada sem tempos): a música é criada, a aba Estudar funciona; a aba Jogar mostra que precisa de letra com tempos e oferece colar um LRC.
- Regras do Firestore não mudam (genéricas).

### Adicionar música (`#/musicas`)
1. Campo do link do YouTube (`youtubeId`). Título pelo oEmbed.
2. Busca no LRCLIB com o título limpo (tirar "(Official Video)", "[Lyric Video]", "ft.", "HD" etc.; regra pura testada). Campo de busca editável para tentar de novo com artista e música.
3. Lista dos resultados: com tempo primeiro; cada um mostra artista, música, duração e um selo "com tempo"/"sem tempo".
4. Escolher → cria a música e abre em Jogar. Sem resultado bom: **Colar a letra** (LRC ou texto simples).
- Nenhuma IA nesta etapa.

### Jogar (`#/musicas/<id>`, aba padrão)
- Layout: player no alto (o `VideoPlayer` de hoje); embaixo, o verso atual com as lacunas, as opções/campo, a contagem "Verso X de N", ✓ acertos ✗ erros, nível e ajuste de sincronia.
- **Níveis** (porcentagem de versos com lacuna, palavras por verso): Fácil 30%/1, Médio 65%/1–2, Difícil 90%/2–3, Extremo 100%/até 4. Escolha das palavras determinística por música e nível (mesma partida ao repetir), preferindo palavras de 3+ letras e evitando repetir a mesma palavra em versos seguidos.
- **Responder:** 4 opções (a certa + 3 parecidas tiradas da própria letra, por tamanho e letra inicial) ou digitando (ignora maiúsculas, acentos e pontuação; apóstrofo opcional). Tecla Enter confirma; no modo opções, teclas 1–4.
- **Fluxo:** o vídeo toca; ao chegar ao fim de um verso com lacuna pendente, pausa e espera. Acertou → segue tocando. Errou → conta o erro, mostra a palavra certa por um instante e segue (sem travar). **Pular** conta como erro. **Repetir verso** volta ao início do verso.
- **Sincronia:** botões −0,5 s / +0,5 s e "o verso começa agora" (alinha o verso atual com o segundo atual do vídeo); grava `music.offset` ao soltar.
- **Resultado** (fim do vídeo ou "Terminar"): acertos, erros, porcentagem; melhor resultado do nível em `music.best`; lista das palavras erradas com o verso, cada uma com **Grifar** (cria o grifo no verso com `addHighlightTo`, que já pede o sentido à IA) e **Grifar todas**.
- A lógica (lacunas, opções, conferência da resposta, verso no segundo X com offset, limpeza do título, leitura do LRC) fica em `domain/*.mjs` pura e testada.

### Estudar (aba)
- O leitor de hoje para textos com `video`, com o `offset` somado aos tempos. O link de voltar aponta para Music.

### Interface
- Visual do Titan Study (não redesenhar): mesmos cartões, botões e pílulas; ícone `Music` do lucide. Funciona no celular (opções em grade 2×2, campo grande).

## Deixado ao construtor
- Nomes de arquivos e componentes (sugestão: `domain/lyrics.mjs`, `domain/lyrics-game.mjs`, `data/lrclib.ts`, `data/music.ts`, `screens/Music.tsx`, `screens/AddMusic.tsx`, `screens/MusicGame.tsx`).
- Como separar estrofes e como repartir tempos dentro de um verso com várias frases.
- Quanto antes do fim do verso pausar (folga para a última sílaba).
- Texto exato das mensagens.

## Não verificado ainda
- Cobertura do LRCLIB para o gosto do usuário (pop, rock, gospel/worship).
- Comportamento da pausa no celular (Android) com tela bloqueada.
