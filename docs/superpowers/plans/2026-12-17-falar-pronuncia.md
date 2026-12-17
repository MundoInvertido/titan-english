# Falar a frase do card: plano de implementação

> Execução inline (executing-plans), com TDD nas partes puras. Sem subagentes.

**Objetivo:** botão Falar na Revisão. O reconhecimento de voz do navegador dá a nota (%) por palavra; **Por que errei?** manda a gravação ao Gemini; cada tentativa guarda a nota.
**Spec:** `docs/superpowers/specs/2026-12-17-falar-pronuncia-design.md`
**Tecnologia:** React 19, TS, `SpeechRecognition`/`webkitSpeechRecognition`, `MediaRecorder`, `AudioContext`/`OfflineAudioContext`, Firebase AI Logic (áudio inline) e a API nativa do Gemini com chave.

## Restrições gerais
- A nota nunca chama `answerCard` nem altera `srs`.
- O microfone só abre com o toque em **Falar** (ou `F`) e fecha ao fim de cada tentativa (`track.stop()`).
- A gravação fica só na memória da tela; nunca vai ao Firestore nem ao backup.
- A IA só é chamada com o toque em **Por que errei?**. Uma tentativa por toque, sem repetição automática.
- Tempo máximo de gravação: 15 s.

## Pontos de atenção na revisão
1. Trocar de card no meio de uma gravação ou de um pedido à IA: parar tudo e ignorar o resultado que chegar atrasado (número de geração, como no player do leitor).
2. Permissão do microfone negada, nenhum som ou erro `no-speech`: aviso curto, sem gravar tentativa.
3. A tecla `F` não pode agir dentro de `input`, `textarea` ou `select`. Espaço e 1–5 continuam como hoje.
4. Frente vazia ou só pontuação: botão Falar desabilitado.
5. Android sem microfone compartilhado: se o `MediaRecorder` falhar ao abrir junto do reconhecimento, a nota sai sem gravação e **Ouvir minha voz** e **Por que errei?** pedem uma fala só gravada.
6. Navegador sem reconhecimento: **Falar** só grava, e a nota vem da IA (`method: 'ai'`), com o aviso de que ela usa a cota.

## Tarefa 1: comparação, WAV e pedido à IA (`src/domain/speech.mjs`, `tests/speech.test.mjs`)
- `normalizeWords(text) → string[]`: tira `**`, põe em minúsculas, troca `’` por `'`, expande contrações (`n't`→` not`, `'m`→` am`, `'re`→` are`, `'ve`→` have`, `'ll`→` will`, `'d`→` would`, `can't`→`can not`, `won't`→`will not`, `let's`→`let us`; o `'s` fica como está, porque é ambíguo), escreve 0–20 por extenso e tira o resto da pontuação. Hífen vira espaço.
- `compareSpeech(target, heard) → {score, words: [{word, ok}], extra: string[]}`. Alinha pela maior subsequência comum entre `normalizeWords(target)` e `normalizeWords(heard)`. `score = round(100 × acertos ÷ palavras do alvo)`. `word` é a palavra *original* do alvo (com a pontuação e a caixa da frase), para pintar a frase como ela aparece. Uma palavra original que vira duas na normalização ("didn't") só fica `ok` se as duas forem reconhecidas.
- `bestAlternative(target, alternatives) → {heard, ...compareSpeech}`: a alternativa de maior nota; empate fica com a primeira.
- `encodeWav(samples: Int16Array, rate) → Uint8Array`: cabeçalho RIFF/PCM 16 bits mono.
- `buildFeedbackPrompt({sentence, ipa, pron}) → string`, em português: o aluno é brasileiro, compare a gravação com a frase; nota de 0 a 100; para cada palavra do alvo, `ok`, o que soou (`heard`) e uma dica curta em letras do português, na mesma notação da pronúncia dada; um resumo de uma frase. Responder SOMENTE em JSON no formato do desenho.
- `parseFeedback(text, sentence) → {score, words, summary} | null`: aceita JSON com cercas de código; `score` inteiro de 0 a 100; `words` com `word` texto e `ok` booleano (máx. 40 itens, campos cortados em 200 caracteres); qualquer outra coisa → `null`.
- `geminiAudioRequest(config, prompt, wavB64) → {url, init}`: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, cabeçalho `x-goog-api-key`, `contents: [{parts: [{text}, {inline_data: {mime_type: 'audio/wav', data}}]}]`, `generationConfig.responseMimeType: 'application/json'`. Sem chave → erro `key`. O modelo usa `config.model` ou o padrão de texto do provedor `gemini`.
- Testes: frase idêntica (100); palavra faltando; palavra trocada; ordem diferente; contração dos dois lados; número; pontuação e caixa; `bestAlternative` escolhendo a segunda; alvo vazio (score 0, sem divisão por zero); WAV com cabeçalho e tamanho certos; `parseFeedback` válido, com cerca, score fora da faixa, campos errados e texto não JSON; `geminiAudioRequest` sem a chave no corpo nem na URL.

## Tarefa 2: gravação, IA e histórico (`src/data/speech.ts`)
- `speechSupport() → {recognition: boolean, recording: boolean}`.
- `listen({onDone, onError}, maxMs = 15000) → {stop()}`:
  - abre o microfone com `getUserMedia({audio: true})` e um `MediaRecorder`;
  - quando há reconhecimento, inicia um `SpeechRecognition` com `lang='en-US'`, `interimResults=false`, `maxAlternatives=5` e `continuous=false`;
  - `onDone({alternatives: string[], blob: Blob | null})` no fim; para o gravador quando o reconhecimento termina ou no tempo máximo; fecha as trilhas do microfone sempre;
  - erros (`not-allowed`, `no-speech`, `audio-capture`, `network`) viram mensagens em português.
  - Se o gravador falhar ao abrir junto do reconhecimento, segue só com o reconhecimento (`blob: null`).
- `toWav(blob) → Promise<string>`: `decodeAudioData`, reamostra para 16 kHz mono com `OfflineAudioContext`, `encodeWav`, base64.
- `askFeedback(providers, wavB64, card) → Promise<Feedback>`:
  - lista `initialOrder(providers)` filtrada para `firebase` e `gemini`; se ficar vazia, usa `['firebase']`;
  - usa `runChain` com estado próprio (cota esgotada fica de lado até o dia mudar);
  - `firebase`: `getGenerativeModel(..., {model: GEMINI_MODEL, generationConfig: {responseMimeType: 'application/json'}}).generateContent([{text: prompt}, {inlineData: {mimeType: 'audio/wav', data}}])`, com as mesmas mensagens de cota e falha de `askGemini`;
  - `gemini`: `fetch(geminiAudioRequest(...))`, com 401/403 → `key`, 429 → `quota` e o texto de `candidates[0].content.parts[*].text`;
  - formato inesperado → `fail('other', ...)`, passa ao próximo da lista.
  - Mensagens de erro nunca incluem a chave.
- Histórico em `users/{uid}/speech`:
  - `saveAttempt(cardId, score, method)` grava `{cardId, score, method, at: Date.now()}` com `addDoc`, sem esperar o servidor (como o `acked()` de `texts.ts`; offline não trava a tela);
  - `watchAttempts(cardId, cb)` usa `query(where('cardId','==',cardId))`, sem `orderBy`, para não exigir índice composto. A última e a melhor nota são calculadas na tela.
- Aviso de privacidade: `localStorage` `titan.speechNoticeSeen`.

## Tarefa 3: tela (`src/screens/Review.tsx`, `src/styles.css`)
- Botão **Falar** (ícone `Mic`) ao lado de **Ouvir**, na frente e no verso. Durante a gravação ele vira **Parar** (ícone `Square`) com um indicador "ouvindo…". Atalho `F` (respeita o ponto de atenção 3).
- Na primeira vez, uma linha antes de gravar: "A sua voz é enviada ao Google para reconhecimento." Some depois do primeiro uso.
- Resultado abaixo da frase:
  - nota grande ("86%");
  - a frase com cada palavra em `.speech-ok` ou `.speech-miss`;
  - "Ouvi: …" em texto discreto;
  - botões **Ouvir minha voz** (quando há gravação) e **Por que errei?**.
- **Por que errei?**: estado "analisando…". O resultado mostra a nota da IA, o resumo e uma lista das palavras com `ok: false`, cada uma com `heard` e `tip` (a dica passa por `<Marked>`). Grava uma tentativa `method: 'ai'` só quando não houve nota do navegador nessa fala.
- No verso, uma linha discreta "Última fala: 86% · melhor: 92%" quando houver tentativas.
- Trocar de card limpa o resultado, para a gravação e revoga a URL do blob.
- CSS: `.speech-ok` com a cor de sucesso do tema e `.speech-miss` com a cor de erro e sublinhado ondulado, para não depender só da cor. Uma nota grande com a fonte do app. Nada de sombras ou cartões novos.

## Conferência
- `npm test`, `npx.cmd tsc --noEmit` e `npx.cmd vite build` passando.
- Prévia sem login (`preview.html`, apagada antes do commit) com um card de exemplo, em 375 px e desktop. O reconhecimento é simulado por um objeto falso em `window`, para conferir a nota, as cores, a tecla `F` e a troca de card.
- Publicar (Hosting e push) e atualizar o HANDOFF.
- Fica para o teste do usuário, no aparelho de verdade: microfone no PC e no Android, o Gemini aceitando o áudio e o gasto de cota de cada **Por que errei?**.
