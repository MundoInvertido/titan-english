# Titan English — handoff (2026-12-19, atualizado após a Biblioteca e o Music)

Documento para começar uma conversa nova sem perder o contexto. Leia inteiro antes de agir.

## 1. O que é
Site para estudar inglês por **texto** e por **vídeo do YouTube**, com o sistema de cards do Titan Study. Uso pessoal do dono do projeto. Plano gratuito (Spark) apenas. Idioma da conversa: português do Brasil.

Fluxo em 3 etapas: **1 Estudar** (ler e grifar, em **Textos** ou **Vídeos** — duas entradas do menu) → **2 Preparar** (grifos viram cards) → **3 Revisar** (repetição espaçada).

O visual, os menus e o dashboard replicam o Titan Study; só as cores do tema mudam. Não redesenhar.

## 2. Onde está
- Pasta: `D:\Sites_titan\Titan_english` (app em `app/`, docs em `docs/superpowers/`).
- Site (Firebase Hosting): https://titan-english-85164.web.app — projeto `titan-english-85164`.
- GitHub Pages: https://mundoinvertido.github.io/titan-english/ — repositório https://github.com/MundoInvertido/titan-english.git, branch `main` (o workflow publica no push).
- Material de estudo do usuário: `G:\Meu Drive\Second brain\01 - ÁREAS\Desenvolvimento Pessoal\Inglês` (14 notas `.md`); áudios em `G:\Meu Drive\Second brain\08 - ARQUIVOS\Audios`.
- Biblioteca e Music publicados nos dois lugares em 19/12 (Firebase e push até `20c4c3f` ou depois). Confira com `git log` e `git status`: outra conversa pode ter avançado (ver item 7). Arquivos não versionados de propósito: `app/firestore.rules` (tem o e-mail do dono), `titan-import.json`, `spike/`.

## 3. Pilha
React 19 + TypeScript + Vite 8 (PWA), Firebase 13.5 (Auth Google, Firestore com cache persistente, App Check, AI Logic via `firebase/ai`), `ts-fsrs`, `lucide-react`, fonte Outfit, rotas por hash (`#/estudar/<textId>` para textos, `#/videos/<textId>` para vídeos, `#/revisar/<deckId|todos>`). Servidor da legenda na Cloudflare (pasta `worker/`, Wrangler; publicar com `npx.cmd wrangler deploy` na pasta `worker`, login OAuth já feito no PC com a conta nathan.nathanael).

Dados em `users/{uid}/`: `cards`, `reviews` (imutável), `audio`, `settings/main`, `settings/providers`, `decks`, `texts/{id}/parts/{n}`, `highlights`. Um vídeo é um texto com `video: {id, lang, kind}` e cada parte guarda `times: {t: number[]}[]` (segundo de cada frase, por parágrafo); card de vídeo guarda `video: {id, t}`. As regras são genéricas (só o dono, `reviews` só cria e lê), então coleções novas não exigem deploy de regras.

## 4. Comandos (em `app/`)
```powershell
npm test            # node --test tests/*.test.mjs  (150 testes passando em 17/12)
npx.cmd tsc --noEmit
npx.cmd vite build
npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164
```
- Use `npx.cmd` (o PowerShell bloqueia `npx.ps1`).
- Servidor de desenvolvimento: `preview_start` com o nome `titan-english-app` (porta 5173, definido em `D:\Sites_titan\.claude\launch.json`). Há também `titan-english-teste`.
- O Firebase às vezes falha com `ECONNRESET`; repetir resolve.
- **Push ao GitHub:** o terminal do agente não consegue autenticar. Rode `git push origin main` pela ferramenta `run_in_terminal` (aba do painel Terminal do usuário); o Git Credential Manager abre o login no navegador e o usuário confirma.
- Git Bash precisa de `MSYS_NO_PATHCONV=1` para variáveis de ambiente com barras.
- O app é PWA. Desde 17/12 o `index.html` vai sem cache, então a versão nova aparece ao recarregar. Uma aba antiga pode precisar de `Ctrl+Shift+R` ou de um endereço com `?v=N`.

## 5. O que já existe (tudo publicado)
- **Backend e dados:** login Google, Firestore, sincronização, importação das notas do Obsidian, backup/restauração (decks, textos com partes, grifos; `settings` e chaves ficam de fora), conflitos de revisão reparados.
- **Revisar:** dashboard no Início, fila de revisão com FSRS, tabela de baralhos (`#/revisar`), mover card de baralho, apagar/renomear baralho.
- **Baralhos:** um por texto (kind `text`), mais os da importação e manuais. Subbaralhos ficaram para depois.
- **Estudar:** colar texto, lista de textos, leitor com posição salva. Ao selecionar um trecho: tradução rápida (Google gtx não oficial, MyMemory de reserva) com cadeado e botão Copiar. **Grifar** grava o grifo e pede à IA o sentido no contexto, 3 exemplos e pronúncia. Links para Google Tradutor e Context Reverso.
- **Provedores de IA** (Ajustes): Gemini pelo Firebase AI Logic (padrão, sem chave), OpenAI, Gemini com chave, OpenRouter, DeepSeek, Groq e endereço próprio compatível com OpenAI. As chaves ficam sincronizadas no Firestore (decisão do usuário, ciente do risco) e o usuário as digita; elas não entram no backup.
- **Preparar** (`app/src/screens/Prepare.tsx`): lista de grifos sem card, por texto. Cada frase (a do texto + 3 exemplos + as que o usuário adiciona ou a IA gera com **Gerar frases**) tem, nesta ordem: Inglês, IPA da frase inteira, Pronúncia da frase inteira (só letras do português), Português com a expressão entre `**`. **Criar cards** grava no baralho do texto; **Descartar** tira da lista. O card: frente = inglês com a expressão em negrito colorido; verso = IPA, pronúncia e português (expressão destacada). Ids de card determinísticos (grifo + frase), sem duplicar.
- Lógica pura testada em `app/src/domain/*.mjs`; IA em `app/src/data/llm.ts` e `gemini.ts`; pedidos e leitura das respostas em `domain/gemini-format.mjs` (inclui `cleanPron`, que descarta pronúncia com símbolos fora do português).

- **Gerar frases com áudio** (spec `specs/2026-12-17-gerar-frases-audio-design.md`, plano e ledger em `plans/2026-12-17-gerar-frases-audio*`): botão único **Gerar frases** no Preparar; cards nascem com `audioPending`; fila automática (`data/audio-queue.ts`, lógica em `domain/voice.mjs`) tenta Gemini pelo Firebase (10/dia), Gemini com chave (10/dia), ElevenLabs e rota compatível com OpenAI, e cai na voz do navegador quando todas acabam; MP3 no navegador com `@breezystack/lamejs` (LGPL, bloco separado); Ajustes > Voz com ordem, chaves, Testar e contador; uso do dia em `settings/main.voiceUsage`. Testado ao vivo em 17/12: 16 cards ganharam áudio pela OpenAI.
- **Voz em Ajustes (como no plugin Aloud):**
  - a frase de teste é editável;
  - na OpenAI, o modelo (`gpt-4o-mini-tts`, `tts-1`, `tts-1-hd`), a voz (Alloy, Ballad…) e as **instruções de voz** vêm em listas (só o `gpt-4o-mini-tts` usa as instruções; vazio usa o padrão "teaching another person a new language… American English");
  - no Gemini, o nome da voz é escolhido numa lista (nome inválido vira Kore);
  - com a chave da OpenAI de voz vazia, vale a chave da OpenAI de Provedores de IA.
  O usuário deixou **só a OpenAI** marcada e em 1º lugar (prefere a qualidade dela).
- **Ouvir no leitor** (spec `specs/2026-12-17-ouvir-leitor-design.md`, plano `plans/2026-12-17-ouvir-leitor.md`):
  - frases em `domain/sentences.mjs` e player em `data/reader-audio.ts`;
  - voz do navegador por padrão, e "Voz da OpenAI" opcional, com MP3 guardado no IndexedDB `titan-audio` (até cerca de 50 MB); erro da OpenAI passa para o navegador;
  - controles em **pílulas flutuantes** no rodapé, no estilo de player do usuário: título, "Frase X de N", frase anterior/próxima, play coral, ✕, barra de progresso; embaixo ‹ parte › com %, alto-falante e engrenagem (velocidade 0,8–1,2× e Voz da OpenAI);
  - destaque da frase falada com `CSS.highlights`, e toque numa frase para pular.

- **Falar** (specs `specs/2026-12-17-falar-pronuncia-design.md` e `specs/2026-12-18-falar-v2-design.md`, planos e ledger em `plans/2026-12-17-falar-pronuncia*` e `plans/2026-12-18-falar-v2.md`): na Revisão, **Ouvir**, **devagar** (tartaruga) e **Falar** (tecla `F`; depois da nota vira **Tentar de novo**). Com chave da OpenAI a nota vem da transcrição (OpenAI, Gemini de reserva, depois o navegador); sem chave, do reconhecimento do navegador. Nota em anel; palavras verde/amarelo (quase)/vermelho, cada uma abre um painel com o que soou, IPA e ouvir a palavra (`domain/speech.mjs`). Barras da voz ao gravar; linha "Junto" e ligações ‿ da fala encadeada (`domain/linking.mjs`, regras pela escrita), com a regra e "Ouvir o trecho" no painel da palavra; som e vibração com 90+ (Ajustes). **Por que errei?** manda o WAV ao gpt-audio-mini ou ao Gemini. Tentativas em `users/{uid}/speech` (fora do backup); a nota nunca mexe no agendamento.
- **Vídeos** (spec `specs/2026-12-18-videos-design.md`, plano e ledger em `plans/2026-12-18-videos*`): em **Vídeos**, cola-se o link do YouTube. A legenda vem do servidor na Cloudflare (`worker/src/handler.mjs`: pedido direto ao YouTube com cliente Android, biblioteca `youtube-transcript` de reserva, até 6 rodadas por pedido); o app repete o pedido até 4 vezes (`domain/retry.mjs`); se ainda falhar, o **Gemini** transcreve o vídeo pelo link (Firebase AI Logic, `domain/transcribe.mjs`, tempos em "MM:SS") e o app avisa que o texto veio da IA. Título pelo oEmbed do YouTube. A IA da lista de provedores só pontua e divide em frases, pedaços de 150 linhas, 3 ao mesmo tempo, conferindo que nenhuma palavra mudou (`domain/video-text.mjs`); parágrafo sem ponto final junta com o seguinte. Tempo de cada frase pela palavra (`wordClock`). No leitor: player fixo no alto, tocar numa frase leva o vídeo até ela, **Repetir frase**, voz e vídeo não tocam juntos. Card de vídeo: **Ouvir no vídeo** na Revisão. Colar a transcrição (texto de "Mostrar transcrição", .srt ou .vtt) é a saída manual. Vídeo longo: o Gemini transcreve em trechos de 10 minutos com 1 quadro a cada 10 s (`videoMetadata` fps 0.1, ~14 mil tokens por trecho), repetindo até 4 vezes quando o Gemini está sobrecarregado; um trecho depois do fim do vídeo responde 400 e encerra. A OpenAI não serve para transcrever pelo link: precisa do arquivo de áudio, e baixar o áudio esbarra no mesmo bloqueio do YouTube.
- **Biblioteca** (spec `specs/2026-12-19-biblioteca-design.md`, plano em `plans/2026-12-19-biblioteca.md`): navegador de cards no estilo do Anki em `#/biblioteca`. Grupos à esquerda (baralhos com subbaralhos, situação, origem lida do `source`, sem áudio, lixeira), busca sem acento, tabela ordenável (100 por vez), seleção com Ctrl/Shift ou caixinhas para mover ou mandar à lixeira em grupo (lotes de 200), painel do card com campos salvos ao sair (sem tocar em `srs`), Refazer áudio, e **Novo card** com "Preencher com IA" (`generateWithLlm`, os provedores de Ajustes). Lixeira = `deleted: true` com Desfazer por 8 s; Apagar de vez só na Lixeira, com confirmação, remove card e áudio (revisões ficam). Lógica pura em `domain/library.mjs` (testada), tela em `screens/Library.tsx`, gravações em `data/cards.ts`. Abaixo de 1100px os grupos viram menu; abaixo de 700px a tabela vira lista e o card abre em tela cheia. Publicada em 19/12.
- **Ouvir em vídeos** (spec `specs/2026-12-18-ouvir-em-videos-design.md`, plano e ledger em `plans/2026-12-18-ouvir-em-videos*`): no leitor, no grifo e na barra de seleção, abre o widget do YouGlish com a expressão (sotaque lembrado em `localStorage` `titan-yg-accent`) e um **Falar** com nota por palavras (alvo: a legenda atual ou **Só a expressão**). Não cria card nem grava nada. Lógica em `domain/youglish.mjs` (a legenda do widget vem codificada como endereço), carregador em `data/youglish.ts`, painel em `screens/HearVideos.tsx`. Widget sem a legenda dele (components 84) e sem altura fixa (com altura o vídeo some); "Powered by YouGlish.com" é exigência dos termos (grátis para uso educacional não comercial). Publicado em 18/12 (`18f9661`).
- **Music** (spec `specs/2026-12-19-music-design.md`, plano e ledger em `plans/2026-12-19-music*`, publicado em 19/12): menu Etapas > Music (`#/musicas`). Cola-se o link do clipe; o título limpo (`cleanVideoTitle`) busca a letra no **LRCLIB** direto do navegador (CORS aberto, sem chave, sem IA); escolhe-se um resultado (com tempo primeiro) ou cola-se a letra (LRC ou simples). A música é um texto com `video` e `music: {artist, track, lrclibId, offset, best}`, parte única, um verso por parágrafo. Aba **Jogar** (`MusicGame`): 4 níveis que escondem 15/30/60/100% de todas as palavras da letra, como o LingoClip/LyricsTraining (palavras de 3+ letras primeiro; no Extremo, todas). O recorde salvo antes de 19/12 é da regra antiga (por verso), 4 opções (teclas 1–4) ou digitar, pausa no fim do verso com lacuna. Visual próximo do LyricsTraining/LingoClip, nas cores do Titan: cartões de nível coloridos com "N palavras de M", barra de progresso e "Lacunas N · ✓ · ✗", letra em lista (2 versos anteriores, atual grande, 2 próximos), opções em botões grandes 2×2 coloridos; no Digitar, a lacuna ativa do verso é o próprio campo e confere sozinha ao completar as letras (`typedComplete`, Enter confere antes). Pontos, bônus e vida como no LyricsTraining (`domain/music-score.mjs`, medido no LingoClip em 19/12): acerto = 10 × bônus; bônus +1 a cada 5 acertos seguidos (até ×4), volta a ×1 no erro/pulo; nas 4 opções a opção errada fica desativada e o acerto depois de errar vale 5 (status `late`, entra em "Palavras que faltaram"); vida (coração) cai 1,6%/s só enquanto a música espera resposta e volta 2 por acerto; em zero, tela "Fim de jogo" (Tentar de novo / Continuar treinando sem pontos / Ver resultado). Chave "Com vida/Sem vida" no início (`titan-music-life`). Recorde de pontos em `music.top.{nível}` (`saveTop`). Também: Repetir verso, Pular, sincronia ±0,5 s e "O verso começa agora" (`music.offset`, somado aos tempos no jogo, no leitor e no card), resultado com Grifar/Grifar todas. Aba **Estudar** = leitor de sempre. Lógica em `domain/lyrics.mjs` e `domain/lyrics-game.mjs`.

## 6. Não verificado (importante)
- **Falar:** microfone real no PC e no Android, a OpenAI com a chave real (transcrição e gpt-audio-mini), a parada por silêncio com voz de verdade e o bipe/vibração num celular.
- **Áudio:** a fila gerou áudio real pela OpenAI e o Gemini com chave respondeu 200, mas o formato WAV/PCM do Gemini gravado num card não foi conferido. ElevenLabs grátis não serve (402). **Ouvir no leitor** só foi testado numa prévia: falta testar com a voz real da OpenAI e no celular (tela bloqueada pode pausar).
- A IA **real** devolvendo IPA, pronúncia e a marcação `**` no formato certo. Só foi vista com dados de exemplo; o usuário testou e disse que "deu certo", mas a qualidade da pronúncia foi criticada (letras estranhas), e o pedido foi endurecido em `867ab96` sem retestar.
- Gravação real de **Criar cards** e **Descartar** no Firestore, e o card novo na Revisão.
- Rename/delete/move de baralho no banco real; Testar/Salvar com chave real; MyMemory de reserva; Copiar; restauração da posição de leitura.
- Teste offline e em duas abas no celular (o usuário pulou).
- O nome do modelo `gemini-3.6-flash` (Firebase AI Logic) e os modelos sugeridos por provedor podem mudar; o campo é editável.

- **Biblioteca:** conferida no site real (contagens iguais às de Revisar, busca, edição salva, card manual com IA, lixeira, desfazer e apagar de vez); celular real não testado (só a tela estreita do navegador).
- **Vídeos:** celular real; a troca automática para o Gemini na tela (o Gemini foi testado à parte, com a mesma chamada, no site real); vídeos longos no Gemini devem passar da cota gratuita (4 min ≈ 14 mil tokens; um sermão de 57 min daria ~850 mil). O sermão de teste foi refeito em 19/12 com os tempos novos; a versão antiga (com o grifo "Jesus" e o card "Look to Jesus.") continua na lista.
- **Ouvir em vídeos:** reconhecimento e nota reais (o microfone fica bloqueado na prévia), celular real, e o botão dentro do leitor com login (só o painel foi testado numa prévia). Pequenos pendentes: foco do teclado não entra no painel; a página atrás rola; seleção só de pontuação buscaria vazio.
- **Music:** verificado com login em 19/12 (localhost, antes de publicar; no site real a página abre com a conta): criar música pelo LRCLIB, jogo com 4 opções e com Digitar no próprio verso (minúsculas/maiúsculas, erro mostra a palavra, cursor segue para a próxima lacuna), pausa, resultado, Grifar (o grifo chega ao Preparar com os exemplos da IA), ajuste de sincronia salvo e mantido ao recarregar, aba Estudar. Falta: celular real. As legendas do próprio YouTube, se ligadas no player, entregam a resposta (o usuário pode desligar no botão CC).

## 7. Próximos passos (ordem sugerida)
0. **Music:** publicado em 19/12. Falta testar no celular real. Ideias seguintes: recusar letra errada na hora no Digitar, ditado, karaokê com o Falar, dificuldade adaptativa.
1. **Falar:** versão 2 publicada em 18/12. Próximo passo possível: o teste rápido da Pronunciada (nota por som no navegador), que destrava fluência, nota por som e a boca (fora da v2).
2. **Biblioteca:** publicada em 19/12. Fora do escopo por enquanto: refazer áudio de vários, editar agendamento, criar/renomear baralho (continua em Revisar).
3. Testar o **Ouvir** com a voz real da OpenAI e no celular.
4. Atualizar a tabela de etapas em `docs/superpowers/specs/2026-12-14-titan-english-design.md` (não reflete baralhos, leitor, Preparar, voz, Ouvir e Falar).
5. **Ideia futura (o usuário disse "não agora" em 17/12):** voz local no navegador com Kokoro (kokoro-js) ou Piper web, grátis e sem limite; fazer antes um teste descartável de qualidade, velocidade e tamanho do download. Os plugins `obsidian-edge-voice` e `speech-kit` foram analisados: **não usam a voz do Edge**, rodam Kokoro/Piper ou Pocket TTS/Supertonic num programa local (Python ou Rust), só no desktop. Também dá para aproveitar a ideia de ajustar o texto antes de falar ("$4.99" → "4 dollars 99 cents").
6. Pequenos pendentes: no modo dev (StrictMode) a fila de voz pode disparar o 1º pedido duas vezes; offline, o erro final da IA de texto cita o último provedor em vez da falta de internet; subbaralhos; teste offline.

## 8. Como trabalhamos (regras do usuário)
- **Processo:** para funcionalidade nova, usar as skills `superpowers`: brainstorming → desenho curto em `docs/superpowers/specs/` → aprovação → plano em `docs/superpowers/plans/` → execução com testes primeiro (TDD), ledger com linhas `Ruling:`, sem subagentes a menos que o usuário peça. Cada tarefa termina com commit.
- **Publicar:** correções e ajustes do que o usuário pediu são **publicados direto, sem perguntar** (Firebase Hosting + push), e revertidos se ele pedir. Funcionalidades novas grandes passam por desenho e aprovação antes.
- **Segurança:** nunca digitar nem guardar chaves de API, senhas ou tokens no lugar do usuário; nunca registrar o valor de uma chave em console, erro ou mensagem; nunca repetir o token de depuração do App Check. Se algo pedir cartão ou cobrança, parar e avisar (o usuário quer ficar no plano gratuito). Criar conta, aceitar termos e mudar configurações exigem pedido explícito no chat.
- **Interface:** o app roda no Claude desktop; manter a lista de tarefas (`update_plan`) e fechar cada turno com `wrap_up` e uma mensagem final em português. Ao referenciar arquivos, usar links Markdown relativos.
- Pronomes: neutro (they/them) quando não forem informados; nunca deduzir pelo nome.
- Memória do projeto: `D:\Users\nathanael.lacerda_pr\.claude\projects\D--Sites-titan\memory\` (índice em `MEMORY.md`; inclui visual do Titan Study e a regra de publicar correções).

## 9. Armadilhas conhecidas
- **Cache do index.html:** até 17/12 o Firebase servia `/` com `max-age=3600`, e o usuário não via versões novas. Agora `/`, `/index.html`, `/registerSW.js` e `/manifest.webmanifest` vão com `no-cache` (`app/firebase.json`). O GitHub Pages ainda usa `max-age=600`.
- **Voz (achados de 17/12, no site real):** a cota de 10 vozes/dia do Gemini no projeto já estava esgotada; o ElevenLabs grátis responde 402 pela API (agora conta como cota e pula o provedor); o Gemini com a chave do usuário respondeu 200. Erros de provedor pulam o provedor, não o card.
- Gravações do Firestore só resolvem com confirmação do servidor; offline, `await` trava. Use `acked()` (em `data/texts.ts`). `createDeck` já trata isso.
- Restauração de textos grandes grava as partes em lotes de 5.
- Cada tela temporária de prévia sem login (`app/preview.html` + `app/src/preview.tsx`) deve ser apagada antes do commit.
- **Duas conversas na mesma pasta:** em 17/12 duas conversas mexiam em `D:\Sites_titan\Titan_english` ao mesmo tempo. Use `git add` só nos arquivos da sua tarefa (nunca `git add -A` às cegas) e confira o `git status` antes de cada commit.

- **YouTube bloqueia servidores de nuvem (18/12):** da Cloudflare, parte dos pedidos recebe "LOGIN_REQUIRED Sign in to confirm you're not a bot"; varia por vídeo e hora (num teste: vídeo curto 7 de 8, sermão 2 de 8). Repetir dentro do mesmo pedido ajuda pouco (sai pelo mesmo caminho); pedidos novos ajudam. O 502 do servidor traz `detail` com o motivo. Extensões de navegador funcionam porque pedem de dentro da aba do YouTube, com o token "pot" do player e os cookies do usuário — o site não consegue fazer isso.
- **Gemini só no site real:** no localhost o App Check recusa (401) sem o token de depuração.
- **Cópias limpas de publicação:** depois de `git worktree remove`, o Windows às vezes nega apagar; remova a junção do `node_modules` primeiro, apague a pasta com `Remove-Item -Recurse -Force` e tire o somente leitura de `.git/worktrees/<nome>` antes de apagar.
- **PWA:** depois de publicar, o navegador pode mostrar a versão antiga até atualizar o service worker e recarregar.

## 10. Primeira mensagem sugerida para a conversa nova
> Leia `D:\Sites_titan\Titan_english\docs\superpowers\HANDOFF.md` e continue o desenvolvimento do Titan English. Comece conferindo o estado (`git log`, `npm test`) e me diga o que você entendeu antes de propor o próximo passo.
