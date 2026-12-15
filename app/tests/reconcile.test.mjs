import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcile} from '../src/domain/reconcile.mjs';

const rev = (id, at, tag) => ({id, reviewedAt: at, after: {reviewId: id, tag, last_review: at}});
const card = srs => ({id: 'c', srs});

test('vale a revisão mais recente por horário', () => {
  const a = rev('r_a', '2026-12-15T10:00:00.000Z', 'pc');
  const b = rev('r_b', '2026-12-15T10:05:00.000Z', 'cel');
  const out = reconcile(card(a.after), [a, b]);
  assert.equal(out.srs.tag, 'cel');
});

test('não altera quando o card já reflete a revisão mais recente (mesma referência)', () => {
  const b = rev('r_b', '2026-12-15T10:05:00.000Z', 'cel');
  const c = card(b.after);
  assert.equal(reconcile(c, [b, rev('r_a', '2026-12-15T10:00:00.000Z', 'pc')]), c);
});

test('empate de horário desempata pelo id, igual nas duas ordens', () => {
  const x = rev('r_1', '2026-12-15T10:00:00.000Z', 'x');
  const y = rev('r_2', '2026-12-15T10:00:00.000Z', 'y');
  assert.equal(reconcile(card(null), [x, y]).srs.tag, 'y');
  assert.equal(reconcile(card(null), [y, x]).srs.tag, 'y');
});

test('revisão antiga chegando depois não desfaz a nova', () => {
  const newer = rev('r_b', '2026-12-15T10:05:00.000Z', 'cel');
  const older = rev('r_a', '2026-12-15T10:00:00.000Z', 'pc');
  const c = card(newer.after);
  assert.equal(reconcile(c, [older]).srs.tag, 'cel');
});

test('card sem revisões fica como está', () => {
  const c = card({reviewId: 'x', tag: 'k'});
  assert.equal(reconcile(c, []), c);
});
