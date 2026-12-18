# Ouvir em vídeos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no leitor, um botão **Ouvir em vídeos** abre o widget do YouGlish com a expressão selecionada ou grifada, e um **Falar** embaixo dá a nota por palavras de quem repete.

**Architecture:** funções puras em `domain/youglish.mjs` (limpeza da busca e da legenda, sotaques, alvo do Falar); carregador do script do YouGlish em `data/youglish.ts`; painel `screens/HearVideos.tsx` aberto pelo `Reader.tsx`. A nota reaproveita `listen` (`data/speech.ts`) e `bestAlternative`/`scoreBand` (`domain/speech.mjs`) sem mexer em `screens/Speak.tsx`.

**Tech Stack:** React 19 + TypeScript, `node --test`, widget JS do YouGlish (`https://youglish.com/public/emb/widget.js`), `lucide-react`.

**Spec:** `docs/superpowers/specs/2026-12-18-ouvir-em-videos-design.md`

## Global Constraints
- Sem servidor, chave, conta ou cobrança. O script vem de `https://youglish.com/public/emb/widget.js`; o widget é criado dentro de `window.onYouglishAPIReady`.
- Mostrar "Powered by YouGlish.com" sempre que o widget estiver aberto (link para https://youglish.com).
- Player com pelo menos 200×200 px. Nada do YouGlish é guardado (nem legenda, nem vídeo, nem nota).
- Sotaque lembrado em `localStorage` na chave `titan-yg-accent`; padrão "Todos" (`''`).
- Não criar cards, não gravar tentativas, não chamar IA.
- Não editar `screens/Speak.tsx` nem `domain/speech.mjs` (outra conversa trabalha neles). `git add` só dos arquivos de cada tarefa.
- Visual: classes e variáveis existentes (`card`, `btn`, `btn primary`, `btn quiet`, `icon`, `muted`, `error`, `backdrop`, `score-ring band-*`, `speech-word speech-ok|near|miss`). Sem redesenho.

## Review Focus
- Expressão sem vídeos (`onFetchDone` com `totalResult` 0) → "Nenhum vídeo com essa expressão." e o Falar some. Teste: `fetchMessage` (Tarefa 1).
- Falar antes de chegar a primeira legenda → o alvo é a expressão. Teste: `sayTarget` com legenda vazia (Tarefa 1).
- Seleção com aspas, pontuação nas pontas, quebras de linha ou muito longa → busca limpa, até 80 caracteres sem cortar palavra. Teste: `queryOf` (Tarefa 1).
- Script bloqueado, offline ou lento → mensagem clara em até 15 s; reabrir tenta de novo (a promessa falha não fica guardada). Verificação manual na Tarefa 3 (bloqueando a URL no navegador).
- Fechar durante o carregamento ou abrir duas vezes → nunca dois widgets; fechar chama `widget.close()` e esvazia o contêiner. Verificação manual na Tarefa 3.

---

### Task 1: Funções puras do YouGlish

**Files:**
- Create: `app/src/domain/youglish.mjs`
- Test: `app/tests/youglish.test.mjs`

**Interfaces:**
- Produces:
  - `ACCENTS: {id: string, label: string}[]` = `['' Todos, 'us' EUA, 'uk' Reino Unido, 'aus' Austrália, 'ca' Canadá, 'ie' Irlanda, 'sco' Escócia, 'nz' Nova Zelândia]`
  - `accentOrDefault(stored: unknown): string` — id válido de `ACCENTS` ou `''`.
  - `queryOf(text: string): string` — tira espaços repetidos/quebras, aspas e pontuação nas pontas (`"“”‘’'.,;:!?()[]`), `**`; corta em 80 caracteres no último espaço.
  - `captionSegments(raw: string): {text: string, query: boolean}[]` — divide nas marcas `[[[`…`]]]`; decodifica `&amp; &quot; &#39; &lt; &gt;`; junta espaços.
  - `captionText(raw: string): string` — `captionSegments` concatenado, aparado.
  - `sayTarget(mode: 'caption' | 'expression', caption: string, expression: string): string` — `caption` aparada se `mode==='caption'` e não vazia; senão `expression`.
  - `fetchMessage(total: number): string` — `''` se `total > 0`, senão `'Nenhum vídeo com essa expressão.'`.

- [ ] **Step 1: Escrever os testes**

```js
test('queryOf limpa aspas, pontuação, quebras e corta em 80 sem partir palavra', () => {
  assert.equal(queryOf('  “take it  for\ngranted.” '), 'take it for granted');
  assert.equal(queryOf('**savor**!'), 'savor');
  const long = 'word '.repeat(30);
  assert.ok(queryOf(long).length <= 80);
  assert.ok(!queryOf(long).endsWith(' '));
  assert.match(queryOf(long), /^(word )*word$/);
});
test('captionSegments marca a busca e decodifica entidades', () => {
  assert.deepEqual(captionSegments('you [[[take it for granted]]] &amp; move on'),
    [{text: 'you ', query: false}, {text: 'take it for granted', query: true}, {text: ' & move on', query: false}]);
  assert.equal(captionText('it&#39;s  [[[fine]]] '), "it's fine");
});
test('sayTarget usa a legenda e cai na expressão sem legenda', () => {
  assert.equal(sayTarget('caption', ' I love it ', 'love'), 'I love it');
  assert.equal(sayTarget('caption', '', 'love'), 'love');
  assert.equal(sayTarget('expression', 'I love it', 'love'), 'love');
});
test('accentOrDefault aceita só sotaques da lista', () => {
  assert.equal(accentOrDefault('uk'), 'uk');
  assert.equal(accentOrDefault('xx'), '');
  assert.equal(accentOrDefault(null), '');
  assert.equal(ACCENTS[0].id, '');
});
test('fetchMessage avisa quando não há vídeos', () => {
  assert.equal(fetchMessage(3), '');
  assert.equal(fetchMessage(0), 'Nenhum vídeo com essa expressão.');
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npm test` em `app/` → FAIL (módulo inexistente).
- [ ] **Step 3: Implementar `app/src/domain/youglish.mjs`** com as assinaturas acima.
- [ ] **Step 4: Rodar e ver passar** — `npm test` → todos passando (150 + 5).
- [ ] **Step 5: Commit** — `git add app/src/domain/youglish.mjs app/tests/youglish.test.mjs` e `git commit -m "Ouvir em vídeos: busca, legenda, sotaques e alvo do Falar (funções puras)"`.

### Task 2: Carregador do widget

**Files:**
- Create: `app/src/data/youglish.ts`

**Interfaces:**
- Produces:
  - `interface YGWidget { fetch(q: string, lang: string, accent?: string): void; play(): void; pause(): void; replay(): void; next(): void; previous(): void; close(): void }`
  - `interface YGEvents { onFetchDone?(e: {totalResult: number}): void; onCaptionChange?(e: {caption: string}): void; onVideoChange?(e: {video: string}): void; onError?(e: {code: number}): void }`
  - `loadYouglish(timeoutMs = 15000): Promise<{Widget: new (id: string, opts: {width?: number; components?: number; autoStart?: number; events?: YGEvents}) => YGWidget}>` — injeta o script uma vez; resolve em `window.onYouglishAPIReady` (ou já com `window.YG` presente); rejeita com `Error('Não consegui carregar o YouGlish. Confira a internet.')` em `onerror` ou no prazo, removendo a tag e limpando a promessa guardada para permitir nova tentativa.
  - `readAccent(): string` / `saveAccent(id: string): void` — `localStorage['titan-yg-accent']` via `accentOrDefault`.

- [ ] **Step 1: Implementar** com as assinaturas acima (sem teste unitário: depende de DOM e rede; a verificação é na Tarefa 3).
- [ ] **Step 2: Checar tipos** — `npx.cmd tsc --noEmit` → sem erros.
- [ ] **Step 3: Commit** — `git add app/src/data/youglish.ts` e `git commit -m "Ouvir em vídeos: carregador do widget do YouGlish"`.

### Task 3: Painel Ouvir em vídeos e botão no leitor

**Files:**
- Create: `app/src/screens/HearVideos.tsx`
- Modify: `app/src/screens/Reader.tsx` (estado `hearing: string | null`; botão em `.hl-links` e na `.grifar-bar`)
- Modify: `app/src/styles.css` (classes `hear-*`)

**Interfaces:**
- Consumes: Tarefa 1 (`ACCENTS`, `queryOf`, `captionSegments`, `captionText`, `sayTarget`, `fetchMessage`), Tarefa 2 (`loadYouglish`, `readAccent`, `saveAccent`, `YGWidget`), `listen`, `speechSupport` (`data/speech.ts`), `bestAlternative`, `scoreBand` (`domain/speech.mjs`).
- Produces: `export function HearVideos({query, onClose}: {query: string; onClose: () => void})`.

Comportamento:
- Botão **Ouvir em vídeos** (ícone `Video` do lucide, classe `btn quiet`): em `.hl-links` com `open.text`, e na `.grifar-bar` quando há `shown.text`. Offline (`!navigator.onLine`) → mostra na barra/painel "Ouvir em vídeos precisa de internet." e não abre.
- Painel: `backdrop` + `div.card.hear-sheet[role=dialog][aria-modal][aria-labelledby]`, fixo e centrado, `width: min(94vw, 720px)`, `max-height: 92vh` com rolagem; no celular ocupa a largura. Cabeçalho: `h2` com a expressão, `select` de sotaque (`ACCENTS`), botão `icon` ✕ (`aria-label="Fechar"`). Esc e clique no fundo fecham.
- Widget num `div` com id único; `components: 92` (título 4 + legenda 8 + velocidade 16 + controles 64; sem caixa de busca, que fica com o leitor); `autoStart: 1`; `fetch(queryOf(query), 'english', accent || undefined)`. Trocar sotaque chama `fetch` de novo e `saveAccent`. Fechar/desmontar chama `widget.close()` e limpa o contêiner; um `useRef` impede criar um segundo widget.
- Estados: "Carregando vídeos…"; erro do carregador ou `onError` → mensagem em `.error` com botão **Tentar de novo**; `fetchMessage(total)`.
- Legenda atual (`onCaptionChange`) mostrada abaixo do vídeo com `captionSegments`, a parte da busca em `<strong>`.
- **Falar** (`btn primary`, ícone `Mic`) e alternância **Só a expressão** (`aria-pressed`). Ao tocar: `widget.pause()`, `listen({...}, 'recognize')`; botão vira **Parar**; resultado `bestAlternative(sayTarget(mode, captionText(caption), queryOf(query)), alternatives)` mostrado com `div.score-ring.band-${scoreBand(score)}` (número) e as palavras em `span.speech-word.speech-${status}`. Sem reconhecimento (`!speechSupport().recognition`) → "Este navegador não reconhece a voz." Erro de `listen` → mensagem dele.
- Rodapé: `<a href="https://youglish.com" target="_blank" rel="noreferrer">Powered by YouGlish.com</a>` em `.muted`.

- [ ] **Step 1: Implementar `HearVideos.tsx`, o CSS `hear-*` e o botão no `Reader.tsx`.**
- [ ] **Step 2: Checar** — `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd vite build` → tudo ok.
- [ ] **Step 3: Verificar na prévia** (`preview_start` `titan-english-app`; se o leitor exigir login, prévia temporária `app/preview.html` + `app/src/preview.tsx`, apagada antes do commit): abrir com "take it for granted" e ver vídeo e legenda; trocar sotaque; buscar algo sem resultado (ex.: "qzxv wplk"); bloquear `youglish.com` nas ferramentas de rede e ver o erro e o Tentar de novo; abrir e fechar rápido duas vezes (um widget só no DOM); 800 px escuro e 375 px claro; Falar com o reconhecimento real se o navegador da prévia permitir, senão registrar como não verificado.
- [ ] **Step 4: Commit** — `git add` dos três arquivos (nunca a prévia) e `git commit -m "Ouvir em vídeos: painel do YouGlish no leitor com Falar e nota"`.
- [ ] **Step 5: Publicar** — `npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164` (repetir se `ECONNRESET`) e `git push origin main` pelo `run_in_terminal`. Atualizar o ledger e o HANDOFF (item 5 e próximos passos).
