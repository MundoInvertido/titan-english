# Gerar frases com áudio — Implementation Plan (Parte 1)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax. Ledger em `docs/superpowers/plans/2026-12-17-gerar-frases-audio-ledger.md`, com linhas `Ruling:` para cada decisão tomada durante a execução.

**Goal:** Um botão "Gerar frases" que traz frases com tradução, IPA e pronúncia, e uma fila automática que dá áudio aos cards criados, usando cotas grátis em camadas e a voz do navegador quando todas acabam.

**Architecture:** Pedido único da IA em `domain/gemini-format.mjs`. Lógica pura da voz (pedidos HTTP, decodificação do áudio, escolha do próximo provedor, contagem do dia) em `domain/voice.mjs`, testada com node:test. Chamadas reais, codificação MP3 e gravação em `data/voice.ts`; a fila roda em `data/audio-queue.ts`, ligada em `main.tsx`. Tela de Ajustes "Voz" em `screens/Voice.tsx`.

**Tech Stack:** React 19, TS, Firestore, Firebase AI Logic (`firebase/ai`), `@breezystack/lamejs` (LGPL-3.0, já usada no spike), node:test.

**Spec:** `docs/superpowers/specs/2026-12-17-gerar-frases-audio-design.md`

## Global Constraints
- Só cotas grátis, sem cartão. Quando todos os provedores de voz esgotam, o card fica com a voz do navegador (`playCard` já faz isso); nada de erro para o usuário.
- Nunca registrar, exibir ou incluir em mensagem de erro o valor de uma chave. Mensagens de erro são nossas, em português.
- Gravações no Firestore usam `acked()` (de `data/texts.ts`).
- Textos da interface em português do Brasil; visual do Titan Study (`card page-card`, `btn`, `muted`, `hint`, `stat`).
- Áudio: MP3 mono, 48 kbps, base64 em `audio/{cardId}` campo `mp3`; recusar acima de `MAX_AUDIO_BYTES = 700 * 1024` (de `domain/importer-plan.mjs`).
- Intervalo mínimo entre pedidos de voz: **20 s**. Limite diário: **10** para `firebase` e **10** para `gemini` (chave); os outros sem limite local (o 429 manda).
- Gemini TTS: modelo `gemini-3.8-flash-tts`, voz `Kore` (editáveis em Ajustes).
- Texto enviado à voz: a frente sem `**` e com espaços normalizados.
- `lamejs` carregada por `import()` dinâmico (bloco separado); aviso de licença LGPL no rodapé de Ajustes > Voz.
- Prévias temporárias sem login (`app/preview.html`, `src/preview.tsx`) são apagadas antes de cada commit.

## Review Focus
- **Dois aparelhos abertos ao mesmo tempo:** o mesmo card não deve gastar cota duas vezes. Teste em Task 3 (`nextVoiceJob` ignora card com `audioClaim` de outro aparelho há menos de 2 min) e reserva por transação em Task 4.
- **Sem internet:** a fila pausa, não conta uso e não mostra erro. Teste em Task 5 (`shouldRun` falso offline).
- **Provedor responde 200 sem áudio, ou áudio acima de 700 KB:** não grava, o card continua pendente e não é tentado de novo na mesma sessão. Teste em Task 3 (`applyOutcome` com `'bad-audio'`).
- **Virada do dia com o app aberto:** contadores e esgotados zeram pelo campo `day`. Teste em Task 3.
- **Card apagado ou já com áudio enquanto pendente:** não é escolhido. Teste em Task 3.

---

### Task 1: Pedido único "Gerar frases"
**Files:** Modify `src/domain/gemini-format.mjs`, `src/data/llm.ts`, `tests/gemini-format.test.mjs`
**Interfaces:** Produces
- `buildGeneratePrompt(expression: string, context: string, sentences: string[], newCount: number) → string`
- `parseGenerate(text: string, count: number) → {items: {pt, pron, ipa}[], examples: {en, pt, pron, ipa}[]} | null` — `items` tem exatamente `count` entradas na ordem das frases dadas (campos `''` se faltarem); `examples` limitado a `newCount` máx. 5, sem en/pt vazios; `null` se não for JSON ou se `items` e `examples` vierem ambos vazios.
- `generateWithLlm(expression, context, sentences, newCount, providers) → Promise<ReturnType<parseGenerate>>` (erro em português se `null`).
- Remove `buildMoreExamplesPrompt`, `parseExamples`, `buildAnnotatePrompt`, `parseAnnotations`, `moreExamplesWithLlm`, `annotateWithLlm` e os testes deles.

- [ ] Teste `buildGeneratePrompt cita expressão, frases numeradas, quantidade nova e as regras`: contém `"rough"`, `1. It was rough.`, `5 frases novas`, `"items"`, `"examples"`, `"pron"`, `"ipa"`, `**`; com `newCount = 0` não contém `frases novas`; com `sentences = []` não contém `Para cada frase abaixo` (pede só exemplos).
- [ ] Teste `parseGenerate`: lê `items` e `examples`; completa `items` até `count`; `cleanPron` descarta pronúncia com `ʃ`; aceita cerca de ```` ```json ````; `null` para `'nada'` e para `{"items": [], "examples": []}`.
- [ ] Rodar `npm test` → falha. Implementar reaproveitando `MARK`, `PRON_RULE`, `clip`, `readJson`. Rodar → passa. `npx.cmd tsc --noEmit` limpo. Commit.

### Task 2: Preparar com botão único e card pendente de áudio
**Files:** Modify `src/screens/Prepare.tsx`, `src/domain/prepare.mjs`, `src/data/cards.ts`, `tests/prepare.test.mjs`
**Interfaces:** Consumes `generateWithLlm` (Task 1). Produces `Card.audioPending?: boolean`, `Card.audioClaim?: {by: string; at: number}`; `buildCards` grava `audioPending: true`.

- [ ] Teste: `buildCards` devolve `audioPending: true` e `audio: false`. Falha; implementar; passa.
- [ ] `Prepare.tsx`: um só botão **Gerar frases** (ícone `Sparkles`, "Gerando…" enquanto roda) que chama `generateWithLlm` com as frases incompletas (mesma regra de hoje: sem pron, sem ipa, ou `auto` sem `**`) e `newCount = 5`; aplica `items` às frases (português só se `auto`) e acrescenta `examples` como linhas marcadas (`on: true, auto: false`). A geração automática ao abrir o grifo chama o mesmo com `newCount = 0` e só se houver frase incompleta. Remover os dois botões antigos.
- [ ] Subtítulo do Preparar volta a citar áudio: "Transforme o que você grifou em cards com frase, IPA, pronúncia e áudio."
- [ ] Prévia temporária sem login: botão único, linhas novas aparecem, nada quebra no celular (375 px). Apagar prévia. `npm test`, `tsc`, `vite build`. Commit.

### Task 3: Lógica pura da voz
**Files:** Create `src/domain/voice.mjs`, `tests/voice.test.mjs`
**Interfaces:** Produces
- `VOICE_PROVIDERS`: `[{id:'firebase', label:'Gemini pelo Firebase (grátis, 10 por dia)', daily:10}, {id:'gemini', label:'Google Gemini (sua chave)', daily:10}, {id:'elevenlabs', label:'ElevenLabs (plano grátis)', daily:null}, {id:'openai', label:'Compatível com OpenAI (/audio/speech)', daily:null}]`, com padrões `model`/`voice`: firebase e gemini `gemini-3.8-flash-tts`/`Kore`; elevenlabs `eleven_multilingual_v2`/`21m00Tcm4TlvDq8ikWAM`; openai base `https://api.openai.com/v1`, `gpt-4o-mini-tts`/`alloy`.
- `ttsText(front: string) → string` (sem `**`, espaços normalizados).
- `speechRequest(id, config, text) → {url, init}` para `gemini` (POST `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`, cabeçalho `x-goog-api-key`, corpo com `responseModalities: ['AUDIO']` e `speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName`), `elevenlabs` (POST `https://api.elevenlabs.io/v1/text-to-speech/<voice>?output_format=mp3_44100_64`, cabeçalho `xi-api-key`, corpo `{text, model_id}`) e `openai` (POST `<base>/audio/speech`, `Authorization: Bearer`, corpo `{model, voice, input, response_format:'mp3'}`). Lança erro em português se faltar chave.
- `pcmFrom(bytes: Uint8Array, mimeType: string) → {samples: Int16Array, rate: number}`: WAV (`RIFF`, acha o bloco `data` e a taxa no `fmt `) ou PCM cru (`audio/L16;...;rate=24000`, padrão 24000).
- `classifyStatus(status: number) → 'quota' | 'key' | 'other'` (429 → quota; 401/403 → key).
- `today(now: number) → 'YYYY-MM-DD'` (data local).
- `freshUsage(usage, day) → {day, counts: Record<string, number>, exhausted: string[]}` (zera se `usage.day !== day`).
- `nextVoiceJob(cards, order: string[], usage, day, skip: {cards: Set<string>, providers: Set<string>}, device: string, now: number) → {card, provider} | null`: card mais antigo (`createdAt`) com `audioPending && !audio && !deleted`, fora de `skip.cards`, sem `audioClaim` de outro `device` com `now - at < 120000`; provedor = primeiro de `order` fora de `usage.exhausted`, fora de `skip.providers` e abaixo do `daily`.
- `applyOutcome(usage, day, provider, outcome: 'ok' | 'quota' | 'key' | 'bad-audio' | 'other') → {usage, skipCard: boolean, skipProvider: boolean}`: `ok` soma 1 (e marca esgotado ao chegar no `daily`); `quota` marca esgotado no dia; `key` → `skipProvider`; `bad-audio` e `other` → `skipCard`.

- [ ] Testes para cada função, incluindo os cinco itens do Review Focus que caem aqui (reserva de outro aparelho, 200 sem áudio, virada do dia, card apagado ou com áudio) e: `speechRequest` nunca põe a chave na URL; WAV de 44 bytes de cabeçalho + 4 amostras → 4 amostras e taxa lida; PCM cru com `rate=16000` → taxa 16000; ordem vazia → `null`.
- [ ] Rodar → falha. Implementar. Rodar → passa. Commit.

### Task 4: Síntese, MP3 e gravação
**Files:** Create `src/data/voice.ts`; Modify `src/data/providers.ts`, `src/data/cards.ts`, `package.json`
**Interfaces:** Consumes Task 3. Produces
- `ProvidersDoc.voice?: {order: string[]; configs: Record<string, {key?: string; baseUrl?: string; model?: string; voice?: string}>}`; `saveVoice(current: ProvidersDoc, voice) → Promise<void>` (com `acked`). Chave vazia em `gemini` ou `openai` usa a de `configs[id].key` do provedor de texto.
- `Settings.voiceUsage: {day: string; counts: Record<string, number>; exhausted: string[]}` no lugar de `geminiVoice` (padrão `{day:'', counts:{}, exhausted:[]}`); `Settings.tsx` passa a ler `voiceUsage.counts.firebase`.
- `synthesize(id, config, text) → Promise<string>` (MP3 em base64). `firebase`: `getGenerativeModel` com `responseModalities: [ResponseModality.AUDIO]` e `speechConfig`, como em `spike/main.js` (`speak`). `gemini`: `fetch(speechRequest)` e lê `candidates[0].content.parts[0].inlineData`. Os dois passam por `pcmFrom` e `encodeMp3`. `elevenlabs`/`openai`: o corpo já é MP3. Erros: `Error` com `.outcome` (`'quota'|'key'|'bad-audio'|'other'`) e mensagem nossa.
- `encodeMp3(samples: Int16Array, rate: number) → Promise<Uint8Array>` com `import('@breezystack/lamejs')`, mono, 48 kbps, blocos de 1152.
- `claimCard(cardId, device) → Promise<boolean>` (transação: grava `audioClaim` se não houver reserva de outro aparelho com menos de 2 min).
- `saveCardAudio(cardId, mp3: string) → Promise<void>` (um `writeBatch`: `audio/{id}` `{mp3}` e card `{audio: true, audioPending: false, audioClaim: deleteField(), updatedAt}`, com `acked`).
- `deviceId() → string` (UUID guardado em `localStorage`, chave `titan.device`).

- [ ] `npm install @breezystack/lamejs@^1.2.7`.
- [ ] Implementar. `npm test`, `tsc` limpos.
- [ ] **Medição real com o usuário** (localhost, logado): gerar 1 áudio com `firebase` para uma frase de ~10 palavras; anotar no ledger tempo, tamanho do MP3 e se o formato veio WAV ou PCM cru. Commit.

### Task 5: Fila automática
**Files:** Create `src/data/audio-queue.ts`, `tests/audio-queue.test.mjs` (só a parte pura, se houver); Modify `src/main.tsx`
**Interfaces:** Consumes Tasks 3 e 4. Produces `startAudioQueue(get: () => {cards: Card[]; providers: ProvidersDoc; settings: Settings}) → () => void` e, em `domain/voice.mjs`, `shouldRun(online: boolean, signedIn: boolean, lastAt: number, now: number) → boolean` (falso offline, sem login ou antes de 20 s do último pedido).

- [ ] Teste `shouldRun` (offline → falso; 19 s → falso; 20 s → verdadeiro). Falha; implementar; passa.
- [ ] `startAudioQueue`: um `setInterval` de 5 s; a cada volta, se `shouldRun`, monta `freshUsage`, chama `nextVoiceJob`; se houver, `claimCard` → `synthesize` → confere tamanho (`> MAX_AUDIO_BYTES` vira `bad-audio`) → `saveCardAudio`; aplica `applyOutcome` e grava `voiceUsage` com `saveSettings`. Uma volta por vez (trava em memória); `skip` vive só na sessão. Nenhum erro chega à tela; o último erro fica em memória para Ajustes mostrar.
- [ ] `main.tsx`: iniciar depois do login com refs para o estado atual; parar ao sair.
- [ ] Verificação com o usuário: criar 2 cards no Preparar; em até 1 min o primeiro ganha áudio e toca na Revisão; contador sobe. Commit.

### Task 6: Ajustes > Voz e aviso nos baralhos
**Files:** Create `src/screens/Voice.tsx`; Modify `src/main.tsx` (renderizar abaixo de `Providers` em `ajustes`), `src/screens/Decks.tsx`, `src/styles.css`
**Interfaces:** Consumes `saveVoice`, `synthesize`, `VOICE_PROVIDERS`, `freshUsage`, último erro da fila.

- [ ] `Voice.tsx`: lista dos provedores com caixa "Usar" e botões ↑ ↓ para a ordem; para cada um marcado, campos (chave em `type="password"`, modelo, voz, URL base só em `openai`); **Testar** sintetiza "This is a test." e toca sem gravar; **Salvar**. Linha fixa ao fim: "Quando as cotas acabam, os cards usam a voz do navegador." Contador "Áudios de hoje: N de 10 (Gemini pelo Firebase)". Aviso de privacidade igual ao do Provedor de IA e nota da licença LGPL do codificador MP3.
- [ ] `Decks.tsx`: abaixo da tabela, se houver, "N cards aguardando áudio" (`muted`).
- [ ] Prévia temporária sem login (desktop e 375 px), apagar. `npm test`, `tsc`, `vite build`. Commit.
- [ ] Publicar (Firebase Hosting + `git push origin main` pelo terminal do usuário), atualizar `HANDOFF.md` e o ledger. Commit.
