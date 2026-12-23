import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {extractBlocks, buildBook, styledSegments, bookProgress, bookInfo} from '../src/domain/book.mjs';

const body = html => new JSDOM(html).window.document.body;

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

test('nota com o sup dentro do link também sai; expoente comum fica', () => {
  assert.equal(extractBlocks(body('<p>word<a href="#n1"><sup>3</sup></a> and x<sup>2</sup></p>')).blocks[0].text, 'word and x2');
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
  const {anchors} = extractBlocks(body('<p id="a">x</p><a id="b"></a><p>y <span id="c">z</span></p><a id="d"></a>'));
  assert.deepEqual(anchors, {a: 0, b: 1, c: 1, d: 1});
});

test('itálicos vizinhos se juntam e perdem os espaços das pontas', () => {
  const {blocks} = extractBlocks(body('<p><i> one</i><em> two </em>three</p>'));
  assert.deepEqual(blocks, [{text: 'one two three', marks: [{s: 0, e: 7}]}]);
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
  assert.equal(r.parts.length, 1);
  assert.equal(r.parts[0].title, 'Ch 1');
  assert.equal(r.toc.length, 2);
});

test('sem sumário usa o título do arquivo; arquivo vazio some', () => {
  const r = buildBook([{href: 'a', blocks: [{text: 'Hello', kind: 'h1'}, {text: 'x'}], anchors: {}}, sec('b', []), sec('c', ['y'])], []);
  assert.deepEqual(r.parts.map(p => p.title), ['Hello', 'Seção 2']);
});

test('item de arquivo vazio vai ao próximo bloco; de arquivo inexistente some; âncora perdida vale o início', () => {
  const r = buildBook([sec('img', []), sec('a', ['1', '2'])],
    [{label: 'Cover', href: 'img', depth: 0}, {label: 'Ghost', href: 'nope', depth: 0}, {label: 'One', href: 'a#lost', depth: 0}]);
  assert.deepEqual(r.toc.map(t => [t.title, t.part, t.para]), [['Cover', 0, 0], ['One', 0, 0]]);
  assert.equal(r.parts.length, 1);
});

test('livro sem texto não tem partes', () => {
  assert.deepEqual(buildBook([sec('a', [])], [{label: 'One', href: 'a', depth: 0}]), {parts: [], toc: []});
});

test('capítulo grande vira várias partes e o sumário acompanha', () => {
  const r = buildBook([sec('a', ['x'.repeat(60), 'y'.repeat(60)]), sec('b', ['z'])],
    [{label: 'One', href: 'a', depth: 0}, {label: 'Two', href: 'b', depth: 0}], 100);
  assert.deepEqual(r.parts.map(p => p.title), ['One (1/2)', 'One (2/2)', 'Two']);
  assert.equal(r.toc[1].part, 2);
});

test('parágrafo maior que o limite é dividido sem perder texto, e o que vem depois segue no lugar', () => {
  const r = buildBook([sec('a', ['Um dois. '.repeat(30).trim(), 'fim'], {end: 1})], [{label: 'One', href: 'a', depth: 0}, {label: 'End', href: 'a#end', depth: 1}], 100);
  assert.equal(r.parts.flatMap(p => p.paragraphs).slice(0, -1).join(' '), 'Um dois. '.repeat(30).trim());
  assert.equal(r.parts[r.toc[1].part].paragraphs[r.toc[1].para], 'fim');
});

test('formato guarda só os parágrafos formatados, sem lista dentro de lista', () => {
  const r = buildBook([{href: 'a', blocks: [{text: 'T', kind: 'h1'}, {text: 'x'}, {text: 'yes', marks: [{s: 0, e: 3}]}], anchors: {}}], []);
  assert.deepEqual(r.parts[0].format, [{para: 0, kind: 'h1'}, {para: 2, marks: [{s: 0, e: 3}]}]);
});

test('grifo que atravessa itálico mantém o texto', () => {
  const s = styledSegments('He was very tired.', [{id: 'h', start: 3, end: 11}], [{s: 7, e: 11}]);
  assert.deepEqual(s, [{text: 'He '}, {text: 'was ', highlightId: 'h'}, {text: 'very', highlightId: 'h', em: true}, {text: ' tired.'}]);
});

test('negrito e itálico no mesmo trecho; sem marcas é igual a hoje', () => {
  assert.deepEqual(styledSegments('abc', [], [{s: 0, e: 2}, {s: 1, e: 3, b: true}]),
    [{text: 'a', em: true}, {text: 'b', em: true, strong: true}, {text: 'c', strong: true}]);
  assert.deepEqual(styledSegments('abc', []), [{text: 'abc'}]);
});

test('progresso por caracteres; fim é 100', () => {
  const z = [{chars: 100, paras: 2}, {chars: 300, paras: 3}];
  assert.equal(bookProgress(z, {part: 0, para: 0}), 0);
  assert.equal(bookProgress(z, {part: 1, para: 0}), 25);
  assert.equal(bookProgress(z, {part: 1, para: 2}), 100);
  assert.equal(bookProgress([], {part: 0, para: 0}), 0);
});

test('bookInfo resume o livro para a estante e o leitor', () => {
  const {parts, toc} = buildBook([sec('a', ['12345', '678']), sec('b', ['9'])],
    [{label: 'One', href: 'a', depth: 0}, {label: 'Two', href: 'b', depth: 0}]);
  assert.deepEqual(bookInfo({author: 'Jane', parts, toc}, 'data:x'), {
    author: 'Jane', cover: 'data:x', chapters: ['One', 'Two'], toc, sizes: [{chars: 8, paras: 2}, {chars: 1, paras: 1}]
  });
});

test('arquivo final só com imagem não rouba o último parágrafo', () => {
  const r = buildBook([sec('a', ['1', 'The end.']), sec('back', [])], [{label: 'One', href: 'a', depth: 0}, {label: 'Back Cover', href: 'back', depth: 0}]);
  assert.deepEqual(r.parts.map(p => [p.title, p.paragraphs]), [['One', ['1', 'The end.']]]);
  assert.deepEqual(r.toc[1], {title: 'Back Cover', depth: 0, part: 0, para: 1});
});

test('âncora perdida não muda o nome do capítulo', () => {
  const r = buildBook([sec('a', ['1', '2'])], [{label: 'Chapter 1', href: 'a', depth: 0}, {label: 'Section 1.9', href: 'a#lost', depth: 1}, {label: 'Extra', href: 'a#gone', depth: 0}]);
  assert.deepEqual(r.parts.map(p => p.title), ['Chapter 1']);
  assert.equal(r.toc.length, 3);
});

test('livro sem sumário ganha um com os capítulos encontrados', () => {
  const r = buildBook([sec('a', ['1']), sec('b', ['2'])], []);
  assert.deepEqual(r.toc, [{title: 'Seção 1', depth: 0, part: 0, para: 0}, {title: 'Seção 2', depth: 0, part: 1, para: 0}]);
});

test('número de nota em link colado à palavra sai, sem juntar as palavras; link numérico comum fica', () => {
  const t = h => extractBlocks(body(h)).blocks[0].text;
  assert.equal(t('<p>He prayed.<a href="n.html#f2">2</a> Then left.</p>'), 'He prayed. Then left.');
  assert.equal(t('<p>He prayed.<a href="n.html#f2">2 </a>Then <i>left</i><a href="#f3">3</a></p>'), 'He prayed. Then left');
  assert.equal(t('<p>See chapter <a href="c3.html#x">3</a> now.</p>'), 'See chapter 3 now.');
  assert.equal(t('<p><a href="#r1">1</a> The note.</p>'), '1 The note.');
});

test('nota com a pontuação dentro do link, ou depois do ponto final com espaço', () => {
  const t = h => extractBlocks(body(h)).blocks[0].text;
  assert.equal(t('<p>says Phelps<a href="n.html#p">.2</a> His point</p>'), 'says Phelps. His point');
  assert.equal(t('<p>the work. <a href="n.html#p">1</a>  One work</p>'), 'the work. One work');
  assert.equal(t('<p>“all of it.” <a href="n.html#p">16</a></p>'), '“all of it.”');
  assert.equal(t('<p>See p. <a href="c.html#p">16</a> and Fig. <a href="c.html#f">2</a></p>'), 'See p. 16 and Fig. 2');
  assert.equal(t('<p>version 3<a href="c.html#p">.2</a></p>'), 'version 3.2');
});
