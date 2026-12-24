# Leitor de livros em páginas — plano

**Goal:** livros abrem numa tela própria, em páginas, no estilo de leitor de EPUB.
**Architecture:** colunas de CSS com deslocamento horizontal; a posição é sempre {parte, parágrafo, offset}, e a página é
derivada dela a cada mudança de tamanho. Lógica pura em `domain/reader.mjs`. Execução direta nesta sessão.
**Spec:** docs/superpowers/specs/2026-12-24-leitor-paginado-design.md

## Review Focus
- Parágrafo maior que a página: voltar ao livro cai na mesma página, não no início do parágrafo.
- Mudar letra ou girar a tela: o trecho lido continua à vista.
- Preferências corrompidas no aparelho: o leitor abre com o padrão.
- Busca com aspas curvas ou acentos: "don't" acha "don’t", com índices certos.
- Última página do livro: 100% na estante.

### Task 1: lógica — `app/src/domain/reader.mjs`, `app/tests/reader.test.mjs`
- [x] Testes e código: `readPrefs(raw, oldSize)`, `pageLayout({width,height,fontPx,margin,paged})`,
  `bookIndex(parts)`, `fractionOf(index,pos)`, `placeAt(index,f)`, `foldText(s)`, `searchBook(parts,folded,query,limit)`,
  `tapZone(x,width)`, `swipeOf(dx,dy)`, `tocAt(toc,part,para)`.
### Task 2: peças comuns
- [x] `screens/reader-dom.ts` (seleção, trecho, ponto tocado) e `screens/HighlightDetails.tsx`, saídos do Reader.
- [x] `TextPractice`: praticar uma frase dada; sem a dica de tocar na frase nos livros. `saveReadPos` aceita `offset`.
### Task 3: tela — `screens/BookReader.tsx`, `BookPanel.tsx`, `BookSettings.tsx`, estilos `.bk-*`
- [x] Páginas, rolagem, toque, gesto, teclado, roda, progresso, posição; painéis; menu da seleção; voz e prática.
- [x] `main.tsx` abre o livro fora do Shell. `Reader` perde os ramos de livro; `BookToc.tsx` sai.
### Task 4: verificação
- [x] `npm test`, `tsc --noEmit`, `vite build`; navegador em desktop e celular, com livro de exemplo.
