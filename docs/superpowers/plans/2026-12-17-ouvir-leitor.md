# Ouvir no leitor: plano de implementação

> Execução inline (executing-plans), com TDD nas partes puras.

**Objetivo:** botão Ouvir no leitor, com a voz do navegador por padrão e a voz da OpenAI opcional (guardada no aparelho), destacando a frase que está tocando.
**Spec:** `docs/superpowers/specs/2026-12-17-ouvir-leitor-design.md`
**Tecnologia:** React 19, TS, `speechSynthesis`, `HTMLAudioElement`, IndexedDB e `CSS.highlights`.

## Restrições gerais
- Sem a chave "Voz da OpenAI" ligada, nenhuma chamada paga é feita.
- Qualquer erro da OpenAI faz o resto da sessão usar o navegador e mostra um aviso.
- A seleção de texto para Grifar continua funcionando igual.
- Velocidades 0,8, 1 e 1,2. Limite do cache: cerca de 50 MB.

## Pontos de atenção na revisão
1. Parágrafo vazio ou parte sem parágrafos: avançar não pode travar nem repetir.
2. Fim do texto: o player para e limpa o destaque.
3. Parar no meio de uma geração da OpenAI: o áudio que chega atrasado não pode tocar.
4. Navegador sem `CSS.highlights` nem `caretPositionFromPoint`: a leitura toca sem destaque e sem toque na frase.
5. Sair do leitor com o player tocando: a fala para.

## Tarefa 1: frases e ordem de leitura (`src/domain/sentences.mjs`, `tests/sentences.test.mjs`)
- `splitSentences(p) → {start,end,text}[]`. Corta depois de `.`, `!` ou `?` (com aspas ou parênteses de fechamento) seguidos de espaço e de letra maiúscula, aspas ou dígito. Não corta em Mr., Mrs., Ms., Dr., St., vs., e.g., i.e., U.S., em decimais nem em `...` seguido de minúscula. `text` sai sem os espaços das pontas; `start` e `end` são índices em `p`.
- `sentenceAt(list, offset) → índice` da frase que contém o offset (ou a seguinte). Devolve -1 se a lista estiver vazia.
- `nextPos(counts, pos) → pos | null`. `counts[part][para]` é o número de frases; `pos = {part, para, sent}`. Pula parágrafos sem frases e devolve null no fim.
- `firstPos(counts, part, para) → pos | null`: a primeira frase a partir de (part, para).
- `audioKey(cfg, text) → string`, com modelo, voz, instruções e texto (o padrão preenche os vazios).
- Testes: abreviações, decimal, `?` e `!`, aspas, parágrafo sem pontuação, nextPos pulando parágrafo vazio e mudando de parte, null no fim.

## Tarefa 2: player (`src/data/reader-audio.ts`)
- Cache no IndexedDB `titan-audio` / `mp3`: `{key, b64, size, at}`. As funções são `getCached`, `putCached` e `trimCache(maxBytes)`, que apaga os mais antigos.
- `openaiVoiceReady(providers)`: true se `voiceConfig(providers,'openai').key`.
- `ReaderPlayer`:
  - `play(pos)`, `pause()`, `resume()`, `stop()`, `setRate(r)` e `useOpenAI(bool)`.
  - Recebe as frases (`getSentence(pos)`), o `counts` e os callbacks `onSentence(pos|null)` e `onNotice(msg)`.
  - Cada `play` ganha um número de geração; um resultado de geração antiga é ignorado.
  - Com a OpenAI ligada: pega do cache ou chama `synthesize('openai')` e guarda; já busca a frase seguinte enquanto a atual toca; toca com `playbackRate = rate`. No erro: desliga a OpenAI na sessão, chama `onNotice` e repete a frase com o navegador.

## Tarefa 3: barra e destaque (`src/screens/Reader.tsx`, `src/styles.css`)
- Barra fixa no topo da coluna do texto:
  - Ouvir ou Pausar/Continuar, e Parar;
  - velocidade (`select`);
  - chave "Voz da OpenAI", só quando `openaiVoiceReady`, guardada em `localStorage` `titan.readerOpenAI`; a velocidade fica em `titan.readerRate`.
- Ouvir começa no parágrafo visível (a mesma regra da posição salva).
- `onSentence` monta um `Range` sobre os nós de texto do `[data-para]` para o trecho [start,end) e o põe em `CSS.highlights.set('speaking', new Highlight(range))`. Rola com `scrollIntoView({block:'center'})` quando a frase sai da tela. Ao mudar de parte, `setPart`.
- Toque numa frase, com o player ativo e sem seleção: `caretPositionFromPoint`, com `caretRangeFromPoint` de reserva, dá o offset; `sentenceAt` dá a frase e o player toca dali.
- Ao desmontar o leitor, chamar `stop()`.
- CSS: `::highlight(speaking)` com a cor de destaque do app.

## Conferência
`npm test`, `tsc --noEmit` e `vite build` passando. Prévia sem login, com um texto de exemplo, nos tamanhos 375 px e desktop. Depois publicar (Hosting e push) e atualizar o HANDOFF.
