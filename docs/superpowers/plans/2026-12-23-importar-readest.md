# Importar destaques do Readest — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** importar o `.json` ou `.md` do Readest quantas vezes for preciso, somando só os destaques novos, e criar cards deles no Preparar.

**Architecture:** funções puras leem o arquivo e decidem o que é novo; cada destaque vira um grifo comum com id fixo (`readest-<livro>-<destaque>`) e `textId` `readest:<livro>`. O Preparar mostra um grupo por livro e só chama a IA ao abrir um destaque.

**Tech Stack:** React 19, TypeScript, Firestore. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-23-importar-readest-design.md`

## Global Constraints

- O que já existe, em qualquer estado (preparado, descartado, apagado), nunca é regravado.
- Nada de trechos do livro nem arquivos do usuário no repositório; testes só com texto inventado.
- Frase da IA sempre identificada. Nenhum pedido de IA ao importar.
- `bookSource`, `chapter` e a origem `book` ficam iguais aos da ramificação `worktree-livros-epub`, para a junção ser simples.
- Interface em português. Textos, Vídeos, Music e Lessons não mudam.

## Review Focus

1. Importar sem internet: o cache pode não ter os destaques antigos, e gravar por cima apagaria o preparo. Exige o servidor; sem ele, aviso e nada gravado (Task 2).
2. Dois destaques iguais no mesmo ponto: o que ficou de fora não pode voltar como novo na importação seguinte (Task 1).
3. Citação com mais de 300 caracteres: frente e tradução inteiras (Tasks 1 e 2).
4. Página fechada no meio do pedido de IA: ao abrir de novo, o pedido recomeça (Task 3).
5. `.md` com nota de várias linhas ou CRLF: a nota inteira entra (Task 1).

### Task 1: ler o arquivo e escolher o que é novo

**Files:** Create `app/src/domain/readest.mjs`, `app/tests/readest.test.mjs`

**Interfaces — Produces:**

```ts
type Item = {id: string; ids: string[]; text: string; note: string; color: string | null; context: string; passage: boolean; on: boolean};
type Book = {hash: string; title: string};
parseReadest(raw: string): {book: Book; items: Item[]}     // lança Error com a mensagem para a tela
planImport(items: Item[], hash: string, known: Set<string>): {fresh: Item[]; known: number}
readestHighlight(book: Book, item: Item, now: number): object   // sem o id
highlightIdOf(hash, id): string; readestTextId(hash): string; isReadestTextId(textId): boolean; readestDeckId(textId): string
readestGroups(highlights): {text: TextDoc; items: Highlight[]}[]
```

- [ ] Testes (falham antes): os dois formatos dão os mesmos ids; marcador fora; nota igual ao trecho some; número de nota no fim sai; iguais sobrepostos viram um e `ids` guarda os dois; violeta marcado, amarelo não; sem cor, até 6 palavras; contexto vem da citação que contém a posição e não de outra igual; arquivo estranho e versão 2 lançam; `planImport` pula conhecidos por qualquer `ids`.
- [ ] Implementar. A posição é o CFI como lista de números, comparada em ordem.
- [ ] Testes passam; commit.

### Task 2: gravação, IA e origem do card

**Files:** Create `app/src/data/readest.ts`. Modify `domain/gemini-format.mjs`, `domain/prepare.mjs`, `domain/library.mjs`, `data/llm.ts`, `data/prepare.ts`, `data/texts.ts`, `screens/Library.tsx` e os testes de cada domínio.

**Interfaces — Produces:**

```ts
buildGeneratePrompt(expression, context, sentences, newCount, clue?: {title: string; note: string})
buildPassagePrompt(text, title): string; parsePassage(text): {pt: string} | null   // até 4000 caracteres
buildCards(..., {chapter})                       // chapter '' → "Livro: <título>"; h.passage → sem expressão nem negrito
knownReadestIds(hash): Promise<Set<string>>      // getDocsFromServer, inclui apagados
importReadest(book, items): Promise<number>      // relê os conhecidos antes de gravar
prepareReadest(h, providers): Promise<void>      // um pedido por vez por grifo
addBookSentence(h, sentence, providers): Promise<Example>
ensureReadestDeck(h, decks): Promise<string>
```

- [ ] Testes de pedido, leitura, `buildCards` e origem (falham antes); implementar; passam; commit.

### Task 3: telas

**Files:** Create `app/src/screens/ImportReadest.tsx`. Modify `screens/Prepare.tsx`, `styles.css`.

- [ ] Botão "Importar do Readest", conferência com contagens e lista, grupo por livro, destaque recolhido, "Frase do livro", etiqueta de origem da frase.
- [ ] tsc e build limpos; prévia sem login conferida em 375 e 1280 px, clara e escura; prévia apagada; commit.

### Task 4: conferir com os arquivos reais e atualizar o HANDOFF

- [ ] Script fora do repositório lê os dois arquivos do usuário: mesmos ids, 0 novos na segunda importação.
- [ ] Suíte inteira; HANDOFF; commit.
