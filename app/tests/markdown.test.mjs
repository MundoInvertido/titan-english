import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMarkdown, parseInline, stripFrontmatter} from '../src/domain/markdown.mjs';

test('stripFrontmatter', () => {
  const r = stripFrontmatter('---\nid: "[2.4.0]"\ntitle: The Perfect\ntags: [grammar, tenses]\n---\n# X');
  assert.deepEqual(r.meta, {id: '[2.4.0]', title: 'The Perfect', tags: ['grammar', 'tenses']});
  assert.equal(r.body.trim(), '# X');
  assert.deepEqual(stripFrontmatter('# Só corpo').meta, {});
});

test('blocos', () => {
  const b = parseMarkdown('# T\n\nUm *a* **b**.\n\n> x\n> y\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- p\n- q\n\n<Warning>\nCuidado.\n</Warning>');
  assert.deepEqual(b.map(x => x.type), ['heading', 'para', 'quote', 'table', 'list', 'callout']);
  assert.deepEqual(b[1].inline, [{t: 'text', v: 'Um '}, {t: 'i', v: 'a'}, {t: 'text', v: ' '}, {t: 'b', v: 'b'}, {t: 'text', v: '.'}]);
  assert.equal(b[2].lines.length, 2);
  assert.deepEqual(b[3].rows[0].map(c => c[0].v), ['1', '2']);
  assert.equal(b[5].kind, 'warning');
  assert.deepEqual(b[5].blocks.map(x => x.type), ['para']);
});

test('parágrafo de várias linhas, lista numerada, separador e deepdive', () => {
  const b = parseMarkdown('linha um\nlinha dois\n\n1. a\n2. b\n\n---\n\n<DeepDive>\n> q\n</DeepDive>');
  assert.deepEqual(b.map(x => x.type), ['para', 'list', 'hr', 'callout']);
  assert.equal(b[0].inline[0].v, 'linha um linha dois');
  assert.equal(b[1].ordered, true);
  assert.equal(b[3].kind, 'deepdive');
});

test('html simples e restos de mdx', () => {
  assert.deepEqual(parseInline('<i>a</i><br/><b>c</b> {v} {{c1::hearing}}'),
    [{t: 'i', v: 'a'}, {t: 'br'}, {t: 'b', v: 'c'}, {t: 'text', v: ' hearing'}]);
  assert.deepEqual(parseInline('***bold it*** e `code`'), [{t: 'b', v: 'bold it'}, {t: 'text', v: ' e '}, {t: 'code', v: 'code'}]);
});

test('nunca devolve HTML cru', () => {
  const s = JSON.stringify(parseMarkdown('<script>alert(1)</script>\n\nok <span onclick="x">y</span>'));
  assert.ok(!s.includes('<script'));
  assert.ok(!s.includes('<span'));
});
