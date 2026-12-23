# Livros (EPUB) no leitor — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** abrir livros `.epub` no Titan, ler por capítulos e grifar expressões direto neles, até virarem cards.

**Architecture:** o foliate-js lê o EPUB no navegador; funções puras transformam cada capítulo em parágrafos de texto com marcas de formatação à parte. O livro é gravado como um `TextDoc` com o campo `book`, então leitor, grifos, voz, Preparar e lições funcionam sobre o mesmo texto e os mesmos índices.

**Tech Stack:** React 19, TypeScript, Vite 8, Firestore, foliate-js (copiado), `fflate` 0.8.4 (ZIP, MIT), `jsdom` 31.3.0 (só testes).

**Spec:** `docs/superpowers/specs/2026-12-23-livros-epub-design.md`

## Global Constraints

- **Não começar antes** de o plano `2026-12-23-praticar-texto.md` estar concluído e com commit: ele altera `Reader.tsx`, `answer.mjs` e `AnswerVideo.tsx` nesta mesma pasta. Releia esses arquivos antes da Task 4.
- Nenhum código do Readest (AGPL-3.0). foliate-js: commit `78914aef4466eb960965702401634c2cb348e9b1`, só `epub.js`, `epubcfi.js` e `LICENSE`, sem alterações.
- O EPUB nunca entra na página como HTML: nada de `innerHTML` nem `dangerouslySetInnerHTML`.
- O texto de um parágrafo gravado é exatamente o texto renderizado: os grifos dependem dos índices.
- Firestore: sem lista dentro de lista; cada parte com até 250.000 bytes de texto; capa em data URL com até 60.000 caracteres.
- Nenhum `.epub` no repositório. Os testes montam EPUBs sintéticos em memória.
- Textos da interface em português do Brasil. Textos, Vídeos e Music não mudam.
- Comandos em `app/`: `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd vite build`. Commits só com os arquivos da tarefa (`git add -- <caminhos>`).

## Review Focus

1. Livro com DRM: aviso claro, nada gravado (teste na Task 2).
2. XHTML malformado (`&nbsp;` sem DTD): o capítulo aparece, não some (Task 2).
3. Sumário com vários capítulos no mesmo arquivo ou um capítulo em vários arquivos: divisão correta (Task 1).
4. Grifo que atravessa um itálico: o texto grifado é igual ao selecionado (Task 1).
5. Queda da internet no meio da importação: nenhum livro pela metade na estante (Task 3, ordem de gravação).

## Arquivos

| Arquivo | Papel |
|---|---|
| `app/src/vendor/foliate/{epub.js,epubcfi.js,LICENSE}` | Motor copiado |
| `app/src/domain/book.mjs` | Puro: parágrafos, capítulos, partes, marcas, progresso |
| `app/src/epub/open.mjs` | Bytes do EPUB → livro (ZIP, DRM, foliate) |
| `app/src/data/books.ts` | Capa, gravação e leitura no Firestore |
| `app/src/screens/Books.tsx` | Estante e Adicionar livro |
| `app/src/screens/BookToc.tsx` | Sumário no leitor |
| `app/scripts/epub-report.mjs` | Relatório de um EPUB real no terminal |

---

### Task 1: Transformar capítulos em texto (domínio)

**Files:** Create `app/src/domain/book.mjs`, `app/tests/book.test.mjs`. Modify `app/package.json` e o lock (`npm install -D jsdom@31.3.0`).

**Interfaces — Produces:**

```ts
type Mark = {s: number; e: number; b?: true};            // sem b = itálico; b = negrito
type Fmt = {kind?: 'h1'|'h2'|'h3'|'quote'|'li'; marks?: Mark[]};
type Block = {text: string} & Fmt;
type Section = {href: string; blocks: Block[]; anchors: Record<string, number>}; // id → índice do bloco
type TocIn = {label: string; href: string; depth: number};
type Chapter = {title: string; blocks: Block[]};
type TocOut = {title: string; depth: number; part: number; para: number};
type BookPart = {title: string; paragraphs: string[]; format: ({para: number} & Fmt)[]}; // format só com parágrafos formatados

extractBlocks(body: Element): {blocks: Block[]; anchors: Record<string, number>}
buildBook(sections: Section[], toc: TocIn[], maxBytes = 250000): {parts: BookPart[]; toc: TocOut[]}
styledSegments(paragraph: string, highlights: Highlight[], marks?: Mark[]): {text: string; highlightId?: string; em?: true; strong?: true}[]
bookProgress(sizes: {chars: number; paras: number}[], pos: {part: number; para: number}): number // 0 a 100
```

- [ ] **Step 1: testes que falham** (`new JSDOM(html).window.document.body` como entrada):

```js
test('blocos: título, itálico com índices, espaços colapsados', () => {
  const {blocks} = extractBlocks(body('<h2>One</h2><p>He  was\n <i>very</i> <b>tired</b>.</p>'));
  assert.deepEqual(blocks, [{text: 'One', kind: 'h2'},
    {text: 'He was very tired.', marks: [{s: 7, e: 11}, {s: 12, e: 17, b: true}]}]);
});
test('capitular não ganha espaço; hífen opcional some; nbsp vira espaço', () => {
  assert.equal(extractBlocks(body('<p><span>I</span>t was won\u00ADder\u00A0ful</p>')).blocks[0].text, 'It was wonder ful');
});
test('nota de rodapé, script, nav e página saem', () => {
  const h = '<nav epub:type="toc">X</nav><p>word<sup><a href="#n1">12</a></sup> next<a epub:type="noteref" href="#n2">*</a><script>x</script><span epub:type="pagebreak">9</span></p>';
  assert.deepEqual(extractBlocks(body(h)).blocks, [{text: 'word next'}]);
});
test('br simples é espaço; br duplo separa', () => {
  assert.deepEqual(extractBlocks(body('<p>a<br>b<br><br>c</p>')).blocks.map(b => b.text), ['a b', 'c']);
});
test('texto solto em div, listas, citação e tabela', () => {
  const h = '<div>loose<p>in</p>tail</div><ul><li>x</li></ul><blockquote><p>q</p></blockquote><table><tr><td>a</td><td>b</td></tr></table>';
  assert.deepEqual(extractBlocks(body(h)).blocks, [{text: 'loose'}, {text: 'in'}, {text: 'tail'},
    {text: 'x', kind: 'li'}, {text: 'q', kind: 'quote'}, {text: 'a · b'}]);
});
test('âncora aponta para o bloco onde está ou para o seguinte', () => {
  const {anchors} = extractBlocks(body('<p id="a">x</p><a id="b"></a><p>y <span id="c">z</span></p>'));
  assert.deepEqual(anchors, {a: 0, b: 1, c: 1});
});

const sec = (href, texts, anchors = {}) => ({href, blocks: texts.map(text => ({text})), anchors});
test('capítulo em vários arquivos se junta; matéria inicial vira Início', () => {
  const r = buildBook([sec('f', ['cover']), sec('a', ['1']), sec('a2', ['2']), sec('b', ['3'])],
    [{label: 'One', href: 'a', depth: 0}, {label: 'Two', href: 'b', depth: 0}]);
  assert.deepEqual(r.parts.map(p => [p.title, p.paragraphs]), [['Início', ['cover']], ['One', ['1', '2']], ['Two', ['3']]]);
  assert.deepEqual(r.toc.map(t => [t.title, t.part, t.para]), [['One', 1, 0], ['Two', 2, 0]]);
});
test('primeiro nível no meio do arquivo divide; subitem só navega', () => {
  const r = buildBook([sec('a', ['1', '2', '3'], {two: 1, sub: 2})],
    [{label: 'One', href: 'a', depth: 0}, {label: 'Two', href: 'a#two', depth: 0}, {label: 'Sub', href: 'a#sub', depth: 1}]);
  assert.deepEqual(r.parts.map(p => p.paragraphs), [['1'], ['2', '3']]);
  assert.deepEqual(r.toc[2], {title: 'Sub', depth: 1, part: 1, para: 1});
});
test('parte e capítulo no mesmo ponto: um capítulo, dois itens no sumário', () => {
  const r = buildBook([sec('a', ['1'])], [{label: 'Part I', href: 'a', depth: 0}, {label: 'Ch 1', href: 'a', depth: 1}]);
  assert.equal(r.parts.length, 1); assert.equal(r.parts[0].title, 'Ch 1'); assert.equal(r.toc.length, 2);
});
test('sem sumário usa o título do arquivo; arquivo vazio some', () => {
  const r = buildBook([{href: 'a', blocks: [{text: 'Hello', kind: 'h1'}, {text: 'x'}], anchors: {}}, sec('b', []), sec('c', ['y'])], []);
  assert.deepEqual(r.parts.map(p => p.title), ['Hello', 'Seção 2']);
});
test('capítulo grande vira várias partes e o sumário acompanha', () => {
  const r = buildBook([sec('a', ['x'.repeat(60), 'y'.repeat(60)]), sec('b', ['z'])],
    [{label: 'One', href: 'a', depth: 0}, {label: 'Two', href: 'b', depth: 0}], 100);
  assert.deepEqual(r.parts.map(p => p.title), ['One (1/2)', 'One (2/2)', 'Two']);
  assert.equal(r.toc[1].part, 2);
});
test('grifo que atravessa itálico mantém o texto', () => {
  const s = styledSegments('He was very tired.', [{id: 'h', start: 3, end: 11}], [{s: 7, e: 11}]);
  assert.deepEqual(s, [{text: 'He '}, {text: 'was ', highlightId: 'h'}, {text: 'very', highlightId: 'h', em: true}, {text: ' tired.'}]);
});
test('progresso por caracteres; fim é 100', () => {
  const z = [{chars: 100, paras: 2}, {chars: 300, paras: 3}];
  assert.equal(bookProgress(z, {part: 0, para: 0}), 0);
  assert.equal(bookProgress(z, {part: 1, para: 0}), 25);
  assert.equal(bookProgress(z, {part: 1, para: 2}), 100);
  assert.equal(bookProgress([], {part: 0, para: 0}), 0);
});
```

- [ ] **Step 2:** `node --test tests/book.test.mjs` → FAIL (módulo não existe).
- [ ] **Step 3: implementar `book.mjs`.** Regras que os testes não fixam:
  - `extractBlocks` percorre os nós com um buffer; elementos de bloco descarregam o buffer ao entrar e ao sair. Usa `localName` em minúsculas e `getAttribute('epub:type')`, que valem em XHTML e HTML.
  - Ignora `script, style, head, nav, svg, math, rt, rp, img`, `[hidden]`, `epub:type` com `pagebreak` ou `noteref`, e `sup` com link cujo texto seja só dígitos ou `* † ‡`.
  - `h4` a `h6` viram `h3`. Dentro de `blockquote` ou `li`, o tipo do bloco interno é `quote` ou `li`.
  - Marcas iguais e vizinhas se juntam; as pontas são ajustadas depois de aparar espaços.
  - Âncora sem bloco seguinte aponta para o último; livro sem blocos em nenhuma seção devolve `parts: []`.
  - Âncora inexistente vale início do arquivo; item para arquivo inexistente é descartado; item para arquivo vazio aponta para o próximo bloco do livro.
  - Parágrafo maior que `maxBytes`: divide com `splitParts([text], maxBytes)` de `texts.mjs`, sem as marcas.
  - `styledSegments` parte de `segmentsOf` e corta cada fatia nas bordas das marcas.
- [ ] **Step 4:** `node --test tests/book.test.mjs` → PASS.
- [ ] **Step 5:** commit `Livros: capítulos do EPUB em texto (domínio)`.

---

### Task 2: Abrir o arquivo EPUB

**Files:** Create `app/src/vendor/foliate/*`, `app/src/epub/open.mjs`, `app/scripts/epub-report.mjs`, `app/tests/epub.test.mjs`. Modify `app/package.json` e o lock (`npm install fflate@0.8.4`), `.gitignore` (linha `*.epub`).

**Interfaces**
- Consumes: `extractBlocks`, `buildBook` (Task 1).
- Produces: `openEpub(bytes: Uint8Array): Promise<{title: string; author: string; parts: BookPart[]; toc: TocOut[]; cover: Blob | null}>`

- [ ] **Step 1:** baixar os três arquivos de `https://raw.githubusercontent.com/johnfactotum/foliate-js/78914aef4466eb960965702401634c2cb348e9b1/` e anotar commit e origem num comentário no topo de `open.mjs`.
- [ ] **Step 2: testes que falham.** O teste define `globalThis.DOMParser` pelo jsdom e um auxiliar `epub(extra = {})` que monta, com `zipSync`, `mimetype`, `META-INF/container.xml`, `OEBPS/book.opf` (título `Test Book`, autor `Jane Doe`), `OEBPS/nav.xhtml` e dois capítulos; `extra` substitui ou soma arquivos.

```js
test('lê título, autor, capítulos e sumário', async () => {
  const b = await openEpub(epub());
  assert.equal(b.title, 'Test Book'); assert.equal(b.author, 'Jane Doe');
  assert.deepEqual(b.parts.map(p => p.title), ['Chapter 1', 'Chapter 2']);
  assert.equal(b.toc.length, 2);
});
test('XHTML com &nbsp; ainda abre', async () => {
  const b = await openEpub(epub({'OEBPS/c1.xhtml': '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>a&nbsp;b</p></body></html>'}));
  assert.deepEqual(b.parts[0].paragraphs, ['a b']);
});
const enc = alg => `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:e="http://www.w3.org/2001/04/xmlenc#"><e:EncryptedData><e:EncryptionMethod Algorithm="${alg}"/><e:CipherData><e:CipherReference URI="OEBPS/c1.xhtml"/></e:CipherData></e:EncryptedData></encryption>`;
test('DRM é recusado; fonte embaralhada não é DRM', async () => {
  await assert.rejects(openEpub(epub({'META-INF/encryption.xml': enc('http://www.w3.org/2001/04/xmlenc#aes128-cbc')})), /proteção \(DRM\)/);
  assert.equal((await openEpub(epub({'META-INF/encryption.xml': enc('http://www.idpf.org/2008/embedding')}))).title, 'Test Book');
});
test('arquivo que não é EPUB e livro sem texto', async () => {
  await assert.rejects(openEpub(new Uint8Array([1, 2, 3])), /não é um EPUB válido/);
  const empty = '<html xmlns="http://www.w3.org/1999/xhtml"><body><img src="x.png"/></body></html>';
  await assert.rejects(openEpub(epub({'OEBPS/c1.xhtml': empty, 'OEBPS/c2.xhtml': empty})), /não tem texto/);
});
```

- [ ] **Step 3:** `node --test tests/epub.test.mjs` → FAIL.
- [ ] **Step 4: implementar `openEpub`.**
  - `fflate.unzip` com `filter`: na primeira passada, só `.xml .opf .ncx .xhtml .html .htm`; a capa é extraída depois, sozinha, por `loadBlob`.
  - `new EPUB({loadText, loadBlob, getSize}).init()`. `loadText` devolve `null` se o arquivo não existe; o nome é procurado como veio e depois com `decodeURIComponent`.
  - DRM: qualquer `Algorithm` em `META-INF/encryption.xml` fora de `http://www.idpf.org/2008/embedding` e `http://ns.adobe.com/pdf/enc#RC`.
  - Pular seções com `linear === 'no'`. Se o documento tiver `parsererror`, ler de novo como `text/html`.
  - Título e autor podem ser texto, objeto por idioma ou lista; vários autores são unidos por `, `. Sem título: `Livro sem título`.
  - Capa com erro devolve `null` e não impede o livro.
  - Mensagens: `Este livro tem proteção (DRM) e não pode ser aberto aqui.` · `Este arquivo não é um EPUB válido.` · `Este livro não tem texto para estudar (só imagens).`
- [ ] **Step 5:** `node --test tests/epub.test.mjs` → PASS.
- [ ] **Step 6:** `epub-report.mjs <arquivo>` (jsdom) imprime título, autor, se há capa, e por parte: título, nº de parágrafos, nº de caracteres e as primeiras 60 letras.
- [ ] **Step 7: conferir com EPUBs reais do usuário.** Pedir o caminho de 2 ou 3 livros dele e rodar `node scripts/epub-report.mjs "<caminho>"`. Esperado: capítulos iguais aos do sumário do livro. Se algum sair errado, criar um teste sintético com o caso e corrigir **antes** da Task 3. Não gravar trechos dos livros no repositório.
- [ ] **Step 8:** commit `Livros: abrir EPUB com o foliate-js`.

---

### Task 3: Gravar o livro, estante e backup

**Files:** Create `app/src/data/books.ts`, `app/src/screens/Books.tsx`. Modify `app/src/data/texts.ts` (tipos), `app/src/data/backup.ts`, `app/src/shell/Shell.tsx`, `app/src/main.tsx`, `app/src/screens/Study.tsx:9`, `app/src/styles.css`.

**Interfaces**
- Consumes: `openEpub`, `BookPart`, `TocOut`, `bookProgress`.
- Produces em `texts.ts`:

```ts
export interface BookInfo {author: string; cover: string; chapters: string[]; toc: TocOut[]; sizes: {chars: number; paras: number}[]}
export type ParaFormat = {para: number; kind?: 'h1'|'h2'|'h3'|'quote'|'li'; marks?: {s: number; e: number; b?: true}[]};
// TextDoc ganha: book?: BookInfo   (chapters e sizes têm um item por parte; toc do tipo TocOut)
```

- Produces em `books.ts`: `readBook(file: File): Promise<OpenedBook>`, `saveBook(book: OpenedBook): Promise<string>`, `loadBookParts(textId: string): Promise<{paragraphs: string[][]; formats: ParaFormat[][]}>`.

- [ ] **Step 1: `books.ts`.**
  - `readBook` importa `../epub/open.mjs` com `import()` dinâmico, para não pesar no pacote principal. Recusa arquivos acima de 200 MB: `Este arquivo é grande demais (limite de 200 MB).`
  - Capa: `createImageBitmap` → canvas com até 240 px de largura → JPEG qualidade 0,75; acima de 60.000 caracteres, tenta 0,5; ainda acima ou com erro, `''`.
  - `saveBook` grava nesta ordem: partes `{n, paragraphs, format}` em lotes de 5, baralho (`createDeck(title, 'text')`), e **por último** o documento do texto com `book`. Usar `acked`, como `createText`. Um erro antes do último passo não deixa livro na estante.
- [ ] **Step 2: `Books.tsx`** (`Books({texts, highlights})`), no padrão de `Study.tsx`:
  - Grade com capa (ou título, sem capa), título, autor, `N% lido`, `N grifos`, link para `#/livros/<id>` e Apagar com a mesma confirmação dos textos, trocando por `o livro`.
  - **Adicionar livro:** `<input type="file" accept=".epub,application/epub+zip">`. Estados `Abrindo o livro…` e `Salvando…`; ao fim, abre o livro.
  - Mesmo título e autor na estante: `confirm('Este livro já está na estante. Adicionar de novo?')`.
  - Estante vazia: `Adicione um arquivo EPUB para começar. Livros com proteção (DRM), como muitos da Kindle, não abrem.`
  - Aviso de privacidade igual ao de `Study.tsx`, e: `O arquivo fica no seu aparelho; só o texto e a capa vão para a sua conta.`
- [ ] **Step 3: rota e listas.** `ROUTES` ganha `livros`; menu entre Textos e Vídeos com o ícone `BookMarked`; título `Livros` e subtítulo `Leia seus livros grifando o que você ainda não domina.` Em `main.tsx`, `#/livros` abre `Books` e `#/livros/<id>` abre `Reader`; sem o livro, `Livro não encontrado.` com link de volta. `Study` passa a excluir `t.book`.
- [ ] **Step 4: backup.** O texto exporta também `partFormats: (ParaFormat[] | null)[]` quando alguma parte tem `format`; `readBackup` aceita o campo opcional e `restoreBackup` o grava de volta em cada parte. Backups antigos seguem valendo.
- [ ] **Step 5: verificar.** `npm test` e `npx.cmd tsc --noEmit` sem erros. No navegador (`preview_start` `titan-english-app`): adicionar um EPUB sintético ou de domínio público, ver capa e %, recarregar e ver o livro na estante; tentar um `.txt` renomeado e ver a mensagem de erro. Conferir que Textos e Vídeos não listam o livro.
- [ ] **Step 6:** commit `Livros: estante, importação e backup`.

---

### Task 4: Ler o livro no leitor

**Files:** Create `app/src/screens/BookToc.tsx`. Modify `app/src/screens/Reader.tsx`, `app/src/screens/GenerateLesson.tsx:56`, `app/src/data/lessons.ts:26`, `app/src/screens/LessonPage.tsx:154`, `app/src/styles.css`.

**Interfaces**
- Consumes: `loadBookParts`, `styledSegments`, `TextDoc.book`.
- Produces: `BookToc({toc, part, onPick}: {toc: TocOut[]; part: number; onPick: (part: number, para: number) => void})`.

- [ ] **Step 1: carregar e desenhar.** Com `text.book`, o leitor usa `loadBookParts` e guarda `formats`. Cada parágrafo usa `styledSegments` e a tag do tipo (`h2` para `h1`, `h3` para `h2`, `h4` para `h3`, `blockquote`, `p`), sempre com `data-para` e a classe `para`. Itálico e negrito são `em` e `strong` dentro do `span` ou `mark`. Sem `book`, a saída continua a de hoje.
- [ ] **Step 2: capítulos.** O cabeçalho mostra `← Livros · <título> · <capítulo>`; os botões viram `Capítulo anterior` e `Próximo capítulo`. `BookToc` é um `<details>` com o título `Sumário`, recuo por `depth` e `aria-current` no capítulo aberto; escolher um item fecha a lista, para a voz, muda a parte e rola até o parágrafo depois de desenhado.
- [ ] **Step 3: posição.** Em livros, mudar de capítulo grava `{part, para}` na hora, mesmo sem rolagem. No fim da página do último capítulo, grava o último parágrafo, para a estante chegar a 100%.
- [ ] **Step 4: tamanho da letra.** Só em livros, nos Ajustes da leitura: `A−` e `A+` entre 0,95 / 1,05 / 1,2 / 1,35 / 1,5 rem, pela variável CSS `--reader-font`, com padrão 1,05 e lembrado em `localStorage` (`titan.readerFont`).
- [ ] **Step 5: lições.** `origin` ganha `book?: true`; o link "De …" da lição aponta para `#/livros/<id>`.
- [ ] **Step 6: verificar no navegador**, em tamanho de computador e de celular e nos dois temas:
  - grifar uma expressão que atravessa um itálico: tradução certa e grifo no lugar após recarregar;
  - Ouvir destaca a frase certa em parágrafo com itálico e passa para o capítulo seguinte;
  - ir a um subitem do sumário; trocar de capítulo sem rolar, recarregar e voltar ao mesmo ponto;
  - abrir um texto, um vídeo e uma música: nada mudou, e a prática de fala do texto continua funcionando.

  Depois, `npm test` e `npx.cmd tsc --noEmit` sem erros.
- [ ] **Step 7:** commit `Livros: capítulos, sumário e formatação no leitor`.

---

### Task 5: Cards com a origem do livro

**Files:** Modify `app/src/domain/prepare.mjs`, `app/src/domain/answer.mjs`, `app/src/domain/library.mjs`, `app/src/data/prepare.ts`, `app/src/screens/Prepare.tsx`, `app/src/screens/AnswerVideo.tsx`, `app/src/screens/Library.tsx`. Test `app/tests/prepare.test.mjs`, `app/tests/answer.test.mjs`, `app/tests/library.test.mjs`.

**Interfaces — Produces:** `buildCards(h, items, {deckId, title, now, video, chapter})` e `buildAnswerCard({…, chapter})`, com `chapter?: string`. Quando `chapter` é texto (mesmo vazio), a origem é de livro.

- [ ] **Step 1: testes que falham.**

```js
// prepare.test.mjs
const [c] = buildCards({id: 'h1', text: 'give up'}, [{en: 'Never give up.', pt: 'Nunca desista.'}], {deckId: 'd', title: 'Emma', now: 1, chapter: 'Chapter 2'});
assert.equal(c.source, 'Livro: Emma — Chapter 2');
// answer.test.mjs: buildAnswerCard com chapter: 'Chapter 2' e title: 'Emma' → source 'Livro: Emma — Chapter 2'
// library.test.mjs
assert.equal(originOf({source: 'Livro: Emma — Chapter 2'}), 'book');
```

- [ ] **Step 2:** `node --test tests/prepare.test.mjs tests/answer.test.mjs tests/library.test.mjs` → FAIL.
- [ ] **Step 3: implementar.** Capítulo vazio dá `Livro: Emma`. `ORIGINS` vira `['text', 'book', 'video', 'obsidian', 'manual']` e `ORIGIN_LABELS` ganha `['book', 'Livros']` depois de Textos. `createCards` recebe `chapter?: string` como último parâmetro. O Preparar passa `text.book?.chapters[h.part]`; o painel Sua vez passa o capítulo da pergunta, com o leitor informando a parte.
- [ ] **Step 4:** `npm test` e `npx.cmd tsc --noEmit` → tudo passa.
- [ ] **Step 5: verificar no navegador:** grifo do livro → Preparar → criar card → Biblioteca, origem Livros, com o capítulo na linha de origem.
- [ ] **Step 6:** commit `Livros: cards com livro e capítulo de origem`.

---

### Task 6: Fechamento

**Files:** Modify `docs/superpowers/HANDOFF.md`.

- [ ] **Step 1:** `npm test`, `npx.cmd tsc --noEmit` e `npx.cmd vite build` sem erros. No resultado do build, o foliate e o fflate ficam num bloco separado do principal.
- [ ] **Step 2: ida e volta do backup** com o emulador ou uma conta de teste, nunca restaurando sobre os dados reais: baixar, restaurar e conferir sumário, itálicos e grifos do livro.
- [ ] **Step 3:** registrar Livros no HANDOFF: rota, campo `book`, `format` das partes, commit do foliate e limites conhecidos. Commit `Handoff dos Livros`.
- [ ] **Step 4:** publicar no Firebase e no GitHub **só com o sim do usuário**.
