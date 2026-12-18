# Vídeos — desenho

Data: 18/12/2026. Situação: aprovado pelo usuário em 18/12/2026.

## Intenção
Estudar um vídeo do YouTube (por exemplo, um sermão do John Piper) do começo ao fim, do mesmo jeito que um texto: a legenda vira texto no leitor, o usuário grifa, os grifos viram cards num baralho só daquele vídeo e entram na Revisão. Ouvir a frase na voz original é boa parte do valor, por isso o vídeo fica junto do texto.

## Objetivos
- Em **Estudar**, **Adicionar vídeo**: colar o link do YouTube (PC ou celular) e o vídeo aparece na lista, ao lado dos textos.
- A legenda vem **do próprio YouTube** (decisão do usuário), por um servidor pequeno na Cloudflare.
- A IA **só ajusta o texto**: pontuação e divisão em frases e parágrafos, sem trocar palavras (decisão do usuário).
- No leitor, o player do YouTube no alto e o texto embaixo. Tocar numa frase leva o vídeo até ela; **repetir frase** toca o trecho em laço.
- Grifo, tradução rápida, Preparar, Ouvir (voz) e Ouvir em vídeos funcionam igual aos textos.
- Um baralho por vídeo. O card guarda o vídeo e o segundo; o verso tem **ouvir no vídeo**.

## Fora desta versão
- Destaque contínuo da frase enquanto o vídeo toca (exigiria tempos precisos; o usuário disse que os tempos importam pouco).
- Transcrever pela IA vídeos sem legenda.
- Playlists, canais, busca de vídeos.

## Anti-objetivos
- A IA mudar, resumir ou "corrigir" o que o pregador disse.
- Pedir cartão ou sair do plano gratuito (Cloudflare Workers grátis: 100 mil pedidos/dia).
- O servidor ficar aberto para qualquer site usar.
- Ficar sem saída quando o YouTube bloquear: sempre há a reserva de colar a transcrição.

## Restrições
- Site sem servidor próprio (Firebase Spark); o YouTube não deixa o navegador ler a legenda direto (CORS), daí o servidor na Cloudflare.
- Conta Cloudflare do usuário já criada; o Wrangler está autorizado no PC (login OAuth de 18/12). Endereço `*.nathan-nathanael.workers.dev`.
- O YouTube muda as regras com frequência; fontes de 2026 relatam bloqueio de IPs de nuvem. No teste de 18/12 não houve bloqueio (ver abaixo).
- Vídeo precisa de internet; cards e texto continuam disponíveis offline.
- Outra conversa pode estar mexendo na mesma pasta: `git add` só por arquivo.

## Teste de 18/12 (descartável, em `spike/cf-legenda`, fora do git)
Worker `titan-legenda-teste` publicado na Cloudflare (servidor no Rio, `GIG`). Dois métodos, ambos funcionaram em 3 de 3 chamadas para o sermão `JHdB1dYAteA` (639 linhas, legenda manual em inglês) e também para `jNQXAC9IVRw`:
1. biblioteca npm `youtube-transcript`;
2. pedido direto ao YouTube: `POST https://www.youtube.com/youtubei/v1/player` com cliente `ANDROID`, pega `captions.playerCaptionsTracklistRenderer.captionTracks`, escolhe a faixa em inglês e baixa `baseUrl` com `&fmt=json3`.

## Formas consideradas
- **Servidor na Cloudflare (escolhida pelo usuário).** Automático no PC e no celular. Custa uma conta (feita) e manutenção quando o YouTube mudar.
- Botão no navegador (bookmarklet): confiável no PC, ruim no celular.
- Gemini pelo link: automático, mas a transcrição é da IA, não do YouTube (contra a decisão do usuário); gasta cota.

## Como fica

### Servidor (`worker/` no repositório)
- `GET /legenda?v=<id>` devolve `{videoId, title, lang, kind: 'manual'|'asr', lines: [{start, text}]}` (segundos).
- Prefere legenda manual em inglês; senão a automática em inglês; senão erro "sem legenda em inglês".
- Tenta o método 2 (pedido direto) e, se falhar, o método 1 (biblioteca). Erro claro quando os dois falham.
- CORS só para `https://titan-english-85164.web.app`, `https://titan-english-85164.firebaseapp.com`, `https://mundoinvertido.github.io` e `http://localhost:5173`. Outras origens recebem 403.
- Publicado com `npx.cmd wrangler deploy` a partir de `worker/`. O endereço do servidor fica numa constante do app.
- Quando o novo estiver no ar, apagar o `titan-legenda-teste` (`wrangler delete`) e a pasta `spike/cf-legenda`.

### Adicionar vídeo (Estudar)
- Campo para o link (aceita `watch?v=`, `youtu.be/`, `shorts/`, `live/`; reaproveitar `youtubeId` de `spike/lib.mjs`). O título vem do YouTube e pode ser editado.
- Passos visíveis: "Buscando a legenda…", "Ajustando o texto (parte X de N)…".
- Se o servidor falhar ou não houver legenda: mensagem simples e a opção **Colar a transcrição** (texto de "Mostrar transcrição" do YouTube, `.srt` ou `.vtt`; reaproveitar `parseCaptions` de `spike/lib.mjs`).

### A IA ajusta o texto
- As linhas da legenda vão à IA (provedores de sempre, `data/llm.ts`) em pedaços (ordem de 150 linhas), numeradas.
- Pedido: devolver as frases pontuadas, agrupadas em parágrafos, cada frase com o número da linha onde começa. Proibido trocar, tirar ou acrescentar palavras (só pontuação, maiúsculas e a divisão).
- **Conferência:** comparar a sequência de palavras (sem pontuação, minúsculas) antes e depois. Se não bater, usar as linhas cruas daquele pedaço, juntadas em frases simples, e avisar "parte sem ajuste". A IA nunca troca o que foi dito.
- Cada frase recebe o `start` da linha onde começa: o tempo aproximado.

### Dados
- O vídeo é um texto (`users/{uid}/texts`) com o campo a mais `video: {id, lang, kind}`; o baralho é criado como nos textos (`createDeck`, kind `text` ou um kind `video`, a critério de quem constrói). Partes e parágrafos como hoje, e cada parte ganha os tempos das frases (`times`: para cada parágrafo, a lista de segundos de cada frase, alinhada com `domain/sentences.mjs`).
- Grifo igual ao de texto. O card criado a partir de um vídeo ganha `video: {id, t}`, com `t` = início da frase do grifo.
- Backup e restauração levam o campo `video` e os tempos.

### Leitor de vídeo
- Player oficial do YouTube (IFrame API) no alto, fixo ao rolar no celular, sem cobrir o texto; o texto embaixo é o leitor de sempre.
- Tocar numa frase: o vídeo vai até o `t` dela (com 1 s de folga antes) e toca.
- **Repetir frase**: laço do início da frase até o início da seguinte; tocar de novo desliga.
- O Ouvir (voz gerada) continua disponível; quando o vídeo toca, a voz gerada para, e vice-versa.
- Offline: o lugar do player mostra "Sem internet: o vídeo volta quando conectar"; o texto e os grifos funcionam.

### Card na Revisão
- Card de vídeo: no verso, **ouvir no vídeo** abre um player pequeno que toca do `t` até a frase seguinte (ou cerca de 10 s). Sem internet, o botão fica desligado.
- O áudio gerado de sempre continua igual.

## Chamadas minhas (o usuário pode corrigir)
- Legenda manual tem preferência sobre a automática.
- Pedido direto ao YouTube primeiro, biblioteca de reserva (o pedido direto não depende de atualizar pacote).
- Repetir frase vai até o início da frase seguinte; folga de 1 s ao pular.
- O vídeo fica na mesma lista dos textos, com um ícone de vídeo.

## Deixado para quem constrói
- Tamanho exato dos pedaços para a IA e o formato da resposta (JSON).
- Se o baralho usa kind `text` ou um kind novo `video`.
- Layout do player no PC (ao lado ou em cima) seguindo o visual do Titan Study.
- Como o leitor guarda a posição (parágrafo, como hoje) e se o player volta ao tempo dessa posição.
