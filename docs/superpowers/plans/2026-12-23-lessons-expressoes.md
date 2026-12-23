# Lessons de expressões — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar as Lessons de gramática por lições de uma expressão cada, criadas a partir dos textos e vídeos do usuário.

**Architecture:** O domínio novo fica em `domain/entries.mjs` (chaves, categorias, busca, exercícios) e `domain/entry-ai.mjs` (pedidos e leitura da IA). Cada lição é um documento `users/{uid}/lessons/expr-…` ou `dif-…`, com o campo `entry`; as frases do usuário ficam num mapa, para gravar por merge sem duplicar. A prática atual é reaproveitada, convertendo `entry` em `Lesson`. O pacote fixo é removido por último.

**Tech Stack:** React 19 + TypeScript, Firestore, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-lessons-expressoes-design.md`

## Global Constraints
- **Só começar quando `2026-12-23-praticar-texto.md` estiver commitado:** os dois mexem em `Reader.tsx` e `llm.ts`. Se `git status --short` listar esses arquivos, parar e avisar.
- Categorias e rótulos, nesta ordem: "Phrasal verbs", "Expressões", "Como se diz", "Qual a diferença".
- Sentidos: 1 a 8 por lição. Frases: pedir 3 a 5 por sentido; aceitar com 2 ou mais; guardar no máximo 5.
- Nada de texto ou frase copiada do site de referência, nem nos testes. O pedido à IA manda escrever frases próprias.
- IA só depois de um toque do usuário. No máximo 2 pedidos de lição ao mesmo tempo.
- Textos da tela em português. Cores só por `var(--…)`; reaproveitar `prep-group`, `text-list`, `music-tabs`, `lib-search`, `lesson-examples`.
- `git add` só dos arquivos da tarefa. `app/tsconfig.tsbuildinfo` não entra. Não publicar nem dar push sem pedido.
- Comandos rodam em `app/`. Verificação: `npm test` e `npx.cmd tsc --noEmit`, em paralelo.

## Review Focus
1. A IA devolve a expressão flexionada ou com complemento ("went on", "to look after someone"): não pode nascer lição repetida (Tarefa 1: pedido e testes de `entryId`).
2. Um de vários pedidos falha ou o painel fecha no meio: as lições prontas ficam salvas e a que falhou pode ser repetida (Tarefa 3).
3. Refazer reordena os sentidos: a frase do usuário não pode apontar para o número antigo (Tarefa 2, teste de `applySenses`).
4. Texto de origem apagado ou frase mudada: a lição abre, sem link quebrado nem erro (Tarefa 4).
5. Endereço de lição removida (`#/licoes/a1-greetings`) e "Continuar" apontando para ela: aviso claro, sem carregar para sempre (Tarefas 4 e 5).

---

### Task 1: Domínio das lições de expressão

**Files:**
- Create: `app/src/domain/entries.mjs`, `app/src/domain/entry-ai.mjs`
- Modify: `app/src/domain/lesson-ai.mjs` (exportar `readJson` e `locate`)
- Test: `app/tests/entries.test.mjs`, `app/tests/entry-ai.test.mjs`

**Interfaces — Produces:**
```ts
type Category = 'phrasal' | 'expression' | 'difference';
interface EntryExample { en: string; pt: string; target?: string; note?: string }
interface Sense { title: string; note?: string; examples: EntryExample[] }   // em 'difference', title = o termo
interface Moment { textId: string; textTitle: string; source: 'text' | 'video' | 'music'; part: number; para: number;
  offset: number; sentence: string; target: string; sense: number | null; videoId?: string; t?: number; end?: number | null }
interface Entry { phrase: string; category: Category; answer: string; pt: string[]; senses: Sense[]; similar: string[];
  moments: Record<string, Moment>; rev: number; from?: string }              // sense: índice a partir de 0

// entries.mjs
basePhrase(s: string): string
entryId(phrase: string): string                       // 'expr-<slug>'
differenceId(a: string, b: string): string            // 'dif-<slug>--<slug>', em ordem alfabética
isEntryId(id: string): boolean
momentKey(m: Moment): string                          // '<textId>_<part>_<para>_<offset>'
entryExamples(entry: Entry): (EntryExample & {sense: number})[]
entryExercises(entry: Entry): Exercise[]
entryLesson(id: string, entry: Entry): Lesson          // kind 'entry', para LessonPractice
entryList(docs, tab: 'phrasal'|'expression'|'say'|'difference', query: string): {id, title, subtitle, status}[]
// entry-ai.mjs
buildEntryPrompt(phrase: string, category: 'phrasal'|'expression', sentences: string[]): string
buildDifferencePrompt(a: string, b: string): string
parseEntry(text: string): {answer, pt, senses, similar, used: (number|null)[]} | null
buildSensePrompt(phrase: string, senses: Sense[], sentence: string): string
parseSense(text: string, count: number): {sense: number | null} | null
```

- [ ] **Step 1: Testes de `entries.mjs`**

```js
const entry = (over = {}) => ({phrase: 'go on', category: 'phrasal', answer: 'Continuar ou acontecer.', pt: ['continuar', 'acontecer'], similar: ['carry on'], moments: {}, rev: 0,
  senses: [
    {title: 'continuar', examples: [{en: 'The show went on for hours.', pt: 'O show continuou por horas.', target: 'went on'}, {en: 'Go on, I am listening.', pt: 'Continue, estou ouvindo.', target: 'Go on'}]},
    {title: 'acontecer', examples: [{en: 'Something is going on here.', pt: 'Algo está acontecendo aqui.', target: 'going on'}, {en: 'A lot went on last night.', pt: 'Muita coisa aconteceu ontem à noite.'}]}
  ], ...over});

test('entryId: mesma expressão, mesmo id', () => {
  for (const s of ['go on', 'Go On', ' to go  on ', 'go on.']) assert.equal(entryId(s), 'expr-go-on');
  assert.equal(entryId('look after someone'), 'expr-look-after');
  assert.equal(entryId('give up (something)'), 'expr-give-up');
  assert.equal(entryId('push someone over the edge'), 'expr-push-someone-over-the-edge');
  assert.equal(entryId('that’s it'), entryId("that's it"));
  assert.throws(() => entryId('…'), /Expressão inválida/);
});
test('differenceId não depende da ordem', () => {
  assert.equal(differenceId('go on', 'carry on'), 'dif-carry-on--go-on');
  assert.equal(differenceId('carry on', 'go on'), 'dif-carry-on--go-on');
});
test('entryExercises: lacuna com tradução e pergunta de sentido', () => {
  const e = entryExercises(entry());
  const fills = e.filter(x => x.type === 'fill'), mcqs = e.filter(x => x.type === 'mcq');
  assert.equal(fills.length, 3);                       // a frase sem target não vira lacuna
  assert.deepEqual(fills[0], {type: 'fill', prompt: 'The show ___ for hours. (O show continuou por horas.)', answer: 'went on', speak: 'The show went on for hours.'});
  assert.equal(mcqs.length, 4);
  assert.deepEqual(mcqs[0].options, ['continuar', 'acontecer']);
  assert.equal(mcqs[0].answer, 'continuar');
  assert.equal(entryExercises(entry({senses: [entry().senses[0]]})).filter(x => x.type === 'mcq').length, 0);
});
test('entryLesson serve à prática', () => {
  const l = entryLesson('expr-go-on', entry());
  assert.equal(l.kind, 'entry');
  assert.equal(l.examples.length, 4);
  assert.ok(buildSession(l, 'a').length > 0);
});
test('entryList: categorias, português e busca', () => {
  const docs = [{id: 'expr-go-on', entry: entry(), status: 'seen'}, {id: 'expr-x', entry: entry({phrase: 'x'}), deleted: true}, {id: 'a1-greetings', status: 'seen'},
    {id: 'dif-carry-on--go-on', entry: entry({phrase: 'carry on × go on', category: 'difference', pt: []})}];
  assert.deepEqual(entryList(docs, 'phrasal', '').map(x => x.id), ['expr-go-on']);
  assert.deepEqual(entryList(docs, 'say', '').map(x => [x.title, x.subtitle]), [['acontecer', 'go on'], ['continuar', 'go on']]);
  assert.equal(entryList(docs, 'say', 'CONTÍNUAR').length, 1);
  assert.equal(entryList(docs, 'difference', 'carry').length, 1);
  assert.equal(entryList(docs, 'phrasal', 'zzz').length, 0);
});
```

- [ ] **Step 2: Testes de `entry-ai.mjs`**

```js
const raw = {answer: 'Continuar.', pt: ['continuar', 'Continuar', ''], similar: ['carry on'], used: [1, 0, 9],
  senses: [{title: 'continuar', note: '', examples: [{en: 'We went on.', pt: 'Continuamos.', target: 'WENT ON'}, {en: 'Go on!', pt: 'Continue!', target: 'inexistente'}, {en: 'We went on.', pt: 'repetida'}]}]};
test('parseEntry confere e limpa', () => {
  const e = parseEntry('```json\n' + JSON.stringify(raw) + '\n```');
  assert.deepEqual(e.pt, ['continuar']);
  assert.equal(e.senses[0].examples.length, 2);
  assert.equal(e.senses[0].examples[0].target, 'went on');   // como está na frase
  assert.equal('target' in e.senses[0].examples[1], false);
  assert.equal('note' in e.senses[0], false);
  assert.deepEqual(e.used, [0, null, null]);                 // a IA conta a partir de 1; 0 ou fora da lista = null
});
test('parseEntry recusa lição incompleta', () => {
  assert.equal(parseEntry('lixo'), null);
  assert.equal(parseEntry(JSON.stringify({...raw, answer: ''})), null);
  assert.equal(parseEntry(JSON.stringify({...raw, senses: []})), null);
  assert.equal(parseEntry(JSON.stringify({...raw, senses: [{title: 'a', examples: [{en: 'One.', pt: 'Um.'}]}]})), null);
});
test('parseSense', () => {
  assert.deepEqual(parseSense('{"sense": 2}', 3), {sense: 1});
  assert.deepEqual(parseSense('{"sense": 0}', 3), {sense: null});
  assert.equal(parseSense('x', 3), null);
});
test('pedidos', () => {
  const p = buildEntryPrompt('go on', 'phrasal', ['What is going on?']);
  for (const s of ['go on', '1. What is going on?', '"used"', 'frases próprias', 'português do Brasil']) assert.ok(p.includes(s), s);
  assert.ok(buildDifferencePrompt('go on', 'carry on').includes('carry on'));
});
```

- [ ] **Step 3:** `node --test tests/entries.test.mjs tests/entry-ai.test.mjs`. Esperado: FAIL, módulos inexistentes.
- [ ] **Step 4: Implementar.** `basePhrase`: minúsculas, `’`→`'`, sem parênteses, sem "to " inicial, sem "someone/something/somebody/sb/sth" no **fim**, sem pontuação final. Slug: tudo fora de `a-z0-9` vira `-`, até 80 letras. `entryExercises` ordena todas as lacunas e depois as de múltipla escolha, na ordem das frases; pergunta de sentido: `Qual é o sentido de “go on” em: “<frase>”?`; em `difference`: `Qual completa melhor? <frase com ___> (<pt>)`, com os termos como opções e só para frases com `target`, sem lacunas digitadas. Sentidos de título igual entram uma vez nas opções. `entryList` ordena por título (`localeCompare` pt-BR) e busca sem acento em `phrase`, `pt` e `answer`; em `say`, só em `pt` e `phrase`, uma linha por tradução. O pedido da lição exige resposta rápida de até 2 frases em português, sentidos do mais ao menos comum, 3 a 5 **frases próprias** naturais por sentido, `target` copiado da frase, notas só para armadilhas, até 3 `similar`, e `used`: o número do sentido de cada frase numerada, ou 0. O de diferença usa um "sentido" por termo, com `title` igual ao termo, e `used` vazio. `parseEntry` troca `target` pelo trecho achado por `locate`.
- [ ] **Step 5:** repetir o comando. Esperado: PASS. Rodar `npm test`.
- [ ] **Step 6: Commit** `Lessons de expressões: domínio e pedidos à IA`.

---

### Task 2: Gravação e criação das lições

**Files:**
- Create: `app/src/data/entries.ts`
- Modify: `app/src/data/lessons.ts` (`kind` ganha `'entry'`; `LessonDoc.entry?: Entry`; tipos da Tarefa 1 exportados daqui), `app/src/data/llm.ts`, `app/src/domain/entries.mjs`
- Test: `app/tests/entries.test.mjs`

**Interfaces:**
- Consumes: Tarefa 1; `lessonDoc`, `LessonDoc`, `acked`.
- Produces:
```ts
// entries.mjs
applySenses(moments: Record<string, Moment>, keys: string[], used: (number|null)[]): Record<string, Moment>
// llm.ts
entryWithLlm(phrase, category, sentences: string[], providers): Promise<ParsedEntry>
differenceWithLlm(a: string, b: string, providers): Promise<ParsedEntry>
senseWithLlm(phrase, senses: Sense[], sentence: string, providers): Promise<{sense: number | null}>
// entries.ts
addToLessons(phrase: string, category: 'phrasal'|'expression', moments: Moment[], docs: LessonDoc[], providers): Promise<{id: string; created: boolean}>
redoEntry(d: LessonDoc, providers): Promise<void>
compareEntry(d: LessonDoc, other: string, docs: LessonDoc[], providers): Promise<string>   // id da lição de diferença
deleteEntry(id: string): Promise<unknown>
```

- [ ] **Step 1: Teste**

```js
test('applySenses: cada frase recebe o sentido novo; sem resposta fica null', () => {
  const m = {a: {sense: 3}, b: {sense: 1}, c: {sense: 0}};
  assert.deepEqual(applySenses(m, ['a', 'b'], [0, null]), {a: {sense: 0}, b: {sense: null}, c: {sense: null}});
  assert.equal(m.a.sense, 3);                                // não altera o original
});
```

- [ ] **Step 2:** rodar o teste. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - `addToLessons`: procura em `docs` a lição não apagada com `entryId(phrase)`. Existe: grava só `entry.moments[momentKey]` das frases ainda ausentes com `setDoc(…, {merge: true})`; o sentido vem de `senseWithLlm`, e erro vira `sense: null`. Não existe: `entryWithLlm`, depois `setDoc` sem merge com `{entry, status: 'seen', openedAt: now, updatedAt: now, deleted: false}`. Nunca gravar `undefined` (o Firestore recusa).
  - `redoEntry`: chama a IA **antes** de gravar; erro não muda nada. Manda até 12 frases do usuário e usa `updateDoc` em `entry.answer`, `entry.pt`, `entry.senses`, `entry.similar`, `entry.moments` e `entry.rev` (+1). Status e placar ficam. Em `difference`, usa `differenceWithLlm` com os títulos dos dois sentidos.
  - `compareEntry`: se `differenceId` já existe e não foi apagada, devolve o id sem IA. Senão cria com `phrase: '<a> × <b>'`, `category: 'difference'`, `moments: {}` e `from` com o id de origem.
- [ ] **Step 4:** `npm test` e `npx.cmd tsc --noEmit`. Esperado: PASS e sem erros.
- [ ] **Step 5: Commit** `Lessons de expressões: gravar, refazer e comparar`.

---

### Task 3: Gerar lição no leitor

**Files:**
- Modify: `app/src/domain/lesson-ai.mjs` (`buildPointsPrompt(paragraphs)`, `parsePoints`, `validatePoints(points, paragraphs)`), `app/src/data/llm.ts` (`lessonPointsWithLlm(paragraphs, providers)`), `app/src/screens/GenerateLesson.tsx`, `app/src/screens/Reader.tsx`, `app/src/styles.css`
- Test: `app/tests/lesson-ai.test.mjs`

**Interfaces — Consumes:** `addToLessons`, `entryId`, `placePoint`, `runPool`.

- [ ] **Step 1: Testes.** Trocar os casos com `trailId`/`grammar` por:

```js
test('parsePoints: só phrasal verbs e expressões', () => {
  const p = parsePoints(JSON.stringify({points: ['grammar', 'pronunciation', 'phrasal', 'expression'].map(kind => ({kind, title: 't', sentence: 's', target: kind, explanation: 'e'}))}));
  assert.deepEqual(p.map(x => x.kind), ['phrasal', 'expression']);
});
test('buildPointsPrompt: sem gramática, forma base', () => {
  const p = buildPointsPrompt(['We went on.']);
  assert.ok(!/gramática|pronúncia|trailId/i.test(p));
  assert.ok(p.includes('forma base'));
});
```
- [ ] **Step 2:** `node --test tests/lesson-ai.test.mjs`. Esperado: FAIL.
- [ ] **Step 3: Pedido e leitura.** `title` passa a ser a **forma base** no infinitivo, sem "to" e sem objeto ("went on" → "go on"). `explanation` fica em uma frase, com o sentido no trecho.
- [ ] **Step 4: `GenerateLesson`.** Agrupar os pontos por `entryId(title)`: uma linha por expressão, com todas as frases dela. Linha: caixa, expressão, categoria, primeira frase e explicação; se já tem lição, "Já tem lição: a frase será somada". Todas desmarcadas; botão "Marcar todas". O botão principal diz "Criar 1 lição" ou "Criar N lições". Criar com `runPool(…, 2)`, mostrando em cada linha `role="status"` "Criando…", "Pronta" com link para `#/licoes/<id>`, ou o erro com "Tentar de novo". Não navegar sozinho. Fechar não cancela as gravações. `GenerateLesson` recebe `lessons: LessonDoc[]`. `Moment.source`: `music` se `text.music`, senão `video` se `text.video`, senão `text`.
- [ ] **Step 5: `Reader`.** No lugar de `made`, "Lições deste texto (N)" num `<details>`, com links para as lições que têm frase deste `text.id` e as antigas com `generated.origin.textId` igual.
- [ ] **Step 6:** `npm test`, `npx.cmd tsc --noEmit`. Esperado: PASS e sem erros.
- [ ] **Step 7: Commit** `Gerar lição: uma lição por expressão`.

---

### Task 4: Página da lição

**Files:**
- Create: `app/src/screens/EntryPage.tsx`, `app/src/screens/Selectable.tsx` (componente que sai de `LessonPage.tsx`, sem mudar)
- Modify: `app/src/screens/LessonPage.tsx`, `app/src/main.tsx`, `app/src/data/texts.ts`, `app/src/domain/lesson-highlights.mjs`, `app/src/styles.css`
- Test: `app/tests/lesson-highlights.test.mjs`

**Interfaces:**
- Consumes: Tarefas 1 e 2; `LessonPractice`, `VideoPlayer`, `HearVideos`, `browserSay`, `savePractice`, `addLessonXp`, `markSeen`.
- Produces:
```ts
entryHighlight(id: string, entry: Entry): {text: string; context: string; translation: string; examples: {en: string; pt: string}[]}   // lesson-highlights.mjs
sendEntryToPrepare(id: string, entry: Entry): Promise<void>                       // texts.ts; id do grifo: `lesson-<id>`
EntryPage({doc, lessons, texts, highlights, providers, game})
```

- [ ] **Step 1: Teste**

```js
test('entryHighlight: a frase do usuário vem primeiro; sem ela, a 1ª da lição', () => {
  const senses = [{title: 'continuar', examples: [{en: 'We went on.', pt: 'Continuamos.', target: 'went on'}, {en: 'Go on!', pt: 'Continue!'}]}];
  const e = {phrase: 'go on', senses, moments: {k: {sentence: 'What is going on?', target: 'going on'}}};
  assert.deepEqual(entryHighlight('expr-go-on', e), {text: 'going on', context: 'What is going on?', translation: '', examples: [{en: 'We went on.', pt: 'Continuamos.'}, {en: 'Go on!', pt: 'Continue!'}]});
  assert.deepEqual(entryHighlight('expr-go-on', {...e, moments: {}}), {text: 'went on', context: 'We went on.', translation: 'Continuamos.', examples: [{en: 'Go on!', pt: 'Continue!'}]});
});
```
- [ ] **Step 2:** rodar. Esperado: FAIL. Implementar e rodar de novo. Esperado: PASS.
- [ ] **Step 3: `sendEntryToPrepare`.** Grava o grifo pronto (`status: 'done'`, `textId: lessonTextId(id)`, `lessonTitle: entry.phrase`, `part: 0`, `para: 0`, `start: 0`, `end: 0`), sem pedir tradução. O Preparar completa o que faltar, como já faz.
- [ ] **Step 4: `EntryPage`,** nesta ordem:
  1. Volta para Lessons; expressão, categoria e situação; botões **Praticar** (principal) e **Criar cards**. Grifo `lesson-<id>` pendente: "Ver no Preparar"; já preparado: texto "Cards criados"; descartado ou ausente: pode criar.
  2. **Resposta rápida.**
  3. **No seu conteúdo:** cada `Moment` com `target` destacado, ouvir, "Ouvir no vídeo" quando há `t`, link para o texto (`#/estudar`, `#/videos` ou `#/musicas`) e "sentido N", que rola até ele. Texto ausente de `texts`: título sem link, sem ▶ e sem grifar.
  4. **Sentidos** numerados: título, nota e frases com ouvir, tradução e nota. `Selectable` grifa com `addLessonHighlight`, usando `exampleIndex = 1000 * (entry.rev + 1) + índice`, para não colidir com frases de antes de refazer nem com o grifo do passo 3. Sentido usado no conteúdo: selo "No seu conteúdo".
  5. **Parecidas:** "Comparar com <x>" para cada `similar`; se a diferença já existe, é link. Não aparece em `difference`, que mostra "Veio de <lição>".
  6. Ver em vídeos (`HearVideos`), **Refazer lição** e **Apagar**, ambos com `confirm`. Textos: "Refazer troca a explicação e as frases da IA. Suas frases e seu progresso ficam." e "Apagar esta lição? Os grifos e cards criados a partir dela continuam."

  Praticar abre no topo e recolhe o resto em "Ver a lição inteira"; `lesson` é `useMemo(() => entryLesson(id, entry), [id, entry])`, com as dependências sem status, para não reiniciar a sessão ao salvar.
- [ ] **Step 5: Rota.** Em `main.tsx`: `isEntryId(param)` abre `EntryPage` se o doc existe e não foi apagado; `mine-…` abre `LessonPage`; qualquer outro mostra "Esta lição não existe mais." com link para Lessons. Enquanto o primeiro retorno de `watchLessons` não chega, "Carregando a lição…".
- [ ] **Step 6:** `npm test`, `npx.cmd tsc --noEmit`. Esperado: PASS e sem erros.
- [ ] **Step 7: Commit** `Lessons de expressões: página da lição`.

---

### Task 5: Tela Lessons e retirada do pacote antigo

**Files:**
- Modify: `app/src/screens/Lessons.tsx`, `LessonPage.tsx`, `LessonPractice.tsx`, `lesson-game-ui.tsx`, `Home.tsx`, `app/src/shell/Shell.tsx`, `app/src/data/lessons.ts`, `lesson-stats.ts`, `llm.ts`, `app/src/domain/lessons.mjs`, `lesson-game.mjs`, `lesson-ai.mjs`, `lesson-session.mjs`, `app/src/styles.css`
- Delete: `app/public/lessons/`, `app/scripts/build-lessons.mjs`, `app/scripts/lessons/`, `app/src/domain/lesson-pack.mjs`, `lesson-guided.mjs`, `app/src/screens/lesson-read-steps.tsx`, `app/tests/lesson-pack.test.mjs`, `lesson-guided.test.mjs`
- Test: `app/tests/lessons.test.mjs`, `lesson-game.test.mjs`, `lesson-session.test.mjs`, `lesson-ai.test.mjs`

**Interfaces — Consumes:** `entryList`. Produces: `lastOpened(docs: LessonDoc[]): string | null`, só com lições que ainda abrem.

- [ ] **Step 1: Teste**

```js
test('lastOpened ignora apagadas e lições que saíram', () => {
  assert.equal(lastOpened([{id: 'a1-greetings', openedAt: 9}, {id: 'expr-x', openedAt: 8, deleted: true, entry: {}}, {id: 'expr-go-on', openedAt: 5, entry: {}}, {id: 'mine-1', openedAt: 3, generated: {}}]), 'expr-go-on');
  assert.equal(lastOpened([]), null);
});
```
- [ ] **Step 2:** rodar. Esperado: FAIL. Implementar e rodar de novo. Esperado: PASS.
- [ ] **Step 3: `Lessons`.** Contagem e "Continuar: …"; `GamePanel`; busca (`lib-search`, rótulo "Buscar lições"); quatro botões com `aria-pressed` e a contagem de cada um, guardando a escolha em `titan-lessons-tab`; lista `text-list` com título, subtítulo e situação; por fim "Lições antigas", com renomear e apagar, só se houver. Vazios:
  - nenhuma lição: "Abra um texto ou um vídeo e toque em Gerar lição. As expressões que você escolher aparecem aqui.", com links;
  - sem diferença: "Abra uma lição e toque em Comparar com… para ver a diferença entre duas expressões.";
  - busca vazia: "Nenhuma lição com “<busca>”."
- [ ] **Step 4: Retirar o antigo.** Apagar os arquivos da lista e tudo o que só eles usavam: `loadIndex`, `lessonUrl`, `parseLessonResponse`, `listView`, `savePtExplanation`, `explainLessonWithLlm`, `buildExplainPrompt`, `parseExplain`, `pathView`, `flattenTrack`, `PATH_TRACKS`, `setTrackStart`, `LessonPath`, `canGuide`, modo `guided`, passos `read`, tabelas de itens, créditos e o CSS `lesson-path`, `lesson-node*`, `lesson-dot`, `lesson-credits`, `lesson-items`, `lesson-tracks`, `lesson-read`, `lesson-pt`. `LessonPage` fica só para `mine-…`: pontos e Praticar, sem "Lição relacionada". Não apagar documentos do Firestore. Manter os campos antigos no tipo só se as lições `mine` os usam.
- [ ] **Step 5: Textos.** `Shell`: "Phrasal verbs e expressões dos seus textos e vídeos, explicados sentido por sentido." No fim da prática: "Voltar às lições".
- [ ] **Step 6: Conferir sobras.**

Run: `git grep -nE "loadIndex|lesson-pack|lesson-guided|lesson-read-steps|LessonPath|trailId|explainLesson" -- src tests scripts`
Esperado: nada, salvo `trailId` se for preciso para ler pontos antigos.
- [ ] **Step 7:** em paralelo: `npm test`; `npx.cmd tsc --noEmit`; `npx.cmd vite build`. Esperado: tudo passa.
- [ ] **Step 8: Commit** `Lessons: só expressões; sai o pacote de gramática`.

---

### Task 6: Conferência no app e handoff

**Files:** Modify: `docs/superpowers/HANDOFF.md`

- [ ] **Step 1: Roteiro no navegador** (`preview_start` `titan-english-app`; o usuário faz o login, se preciso). Usa a IA do usuário: avisar antes e criar no máximo 3 lições.
  1. Num vídeo: Gerar lição, sem gramática na lista e tudo desmarcado. Criar 2.
  2. Abrir uma: a frase do vídeo aparece com o sentido certo e ▶ toca o trecho.
  3. Gerar de novo no mesmo trecho: "Já tem lição"; nada duplica.
  4. Praticar até o fim: XP soma e a situação muda.
  5. Criar cards: o item aparece no Preparar com as frases.
  6. Comparar com uma parecida: a diferença abre e aparece na categoria.
  7. Buscar em português sem acento em "Como se diz".
  8. `#/licoes/a1-greetings` mostra o aviso. Uma lição antiga ainda abre.
  9. Celular (375 px), tema claro e escuro, sem rolagem lateral. Console sem erros.
- [ ] **Step 2:** corrigir o que falhar, com teste quando for lógica.
- [ ] **Step 3: HANDOFF.** Atualizar a parte de Lessons: formato, onde fica cada coisa, o que saiu e o que não foi testado.
- [ ] **Step 4: Commit** `Handoff: Lessons de expressões`.
