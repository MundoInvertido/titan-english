// Roda com: npm run test:rules (emulador do Firestore).
import test, {before, after, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment, assertSucceeds, assertFails} from '@firebase/rules-unit-testing';

const OWNER = 'dono@example.com';
const rules = readFileSync(new URL('../firestore.rules.template', import.meta.url), 'utf8').replace('OWNER_EMAIL_PLACEHOLDER', OWNER);
let env;

before(async () => {
  env = await initializeTestEnvironment({projectId: 'titan-english-rules', firestore: {rules, host: '127.0.0.1', port: 8080}});
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const owner = () => env.authenticatedContext('u1', {email: OWNER, email_verified: true}).firestore();

test('dono lê e grava seus cards', async () => {
  const db = owner();
  await assertSucceeds(db.doc('users/u1/cards/c1').set({front: 'a'}));
  await assertSucceeds(db.doc('users/u1/cards/c1').get());
  await assertSucceeds(db.doc('users/u1/audio/c1').set({mp3: 'x'}));
});

test('outro uid não lê nem grava', async () => {
  const db = env.authenticatedContext('u2', {email: OWNER, email_verified: true}).firestore();
  await assertFails(db.doc('users/u1/cards/c1').set({front: 'a'}));
  await assertFails(db.doc('users/u1/cards/c1').get());
});

test('e-mail diferente com o mesmo uid é recusado', async () => {
  const db = env.authenticatedContext('u1', {email: 'outro@example.com', email_verified: true}).firestore();
  await assertFails(db.doc('users/u1/cards/c1').set({front: 'a'}));
});

test('e-mail não verificado é recusado', async () => {
  const db = env.authenticatedContext('u1', {email: OWNER, email_verified: false}).firestore();
  await assertFails(db.doc('users/u1/cards/c1').get());
});

test('não logado é recusado', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(db.doc('users/u1/cards/c1').get());
});

test('reviews: create passa, update e delete falham', async () => {
  const db = owner();
  await assertSucceeds(db.doc('users/u1/reviews/r1').set({answer: 'easy'}));
  await assertSucceeds(db.doc('users/u1/reviews/r1').get());
  await assertFails(db.doc('users/u1/reviews/r1').update({answer: 'hard'}));
  await assertFails(db.doc('users/u1/reviews/r1').delete());
});

test('documento fora de users/{uid} é negado', async () => {
  const db = owner();
  await assertFails(db.doc('outros/x').set({a: 1}));
  await assertFails(db.doc('users/u1').get().then(() => db.doc('segredo/x').get()));
});
