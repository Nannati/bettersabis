// Tests for quizzes (kısa sınav): the course tab parser in content.js, the exam site
// parsers in esinav.js and the shared helpers in quiz.js. Run with: npm test
// All fixtures are made-up pages shaped like the real ones.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseDocument } from './mini-dom.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const local = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

const window = {};
vm.compileFunction(read('../quiz.js'), ['window'])(window);
vm.compileFunction(read('../content.js'), ['window', 'location'])(window, { pathname: '/' });
vm.compileFunction(read('../esinav.js'), ['window', 'location', 'document'])(window, {}, {});
const Q = window.BetterSabisQuiz;
const { parseQuizzes } = window.__sabisDeadlines;
const { parseQuizPage, parseQuizList } = window.__sabisEsinav;

test('quizKey matches the same quiz written two ways', () => {
  assert.equal(Q.quizKey('ING 351 İNGİLİZCE III 2. Kısa Sınav'), Q.quizKey('ING351 İNGİLİZCE III 2. Kısa  Sınav'));
  assert.notEqual(Q.quizKey('ING351 İNGİLİZCE III 1. Kısa Sınav'), Q.quizKey('ING351 İNGİLİZCE III 2. Kısa Sınav'));
  assert.deepEqual(Q.splitQuizTitle('ING 351 İNGİLİZCE III 2. Kısa Sınav'), { code: 'ING351', name: 'İNGİLİZCE III 2. Kısa Sınav' });
});

test('parseQuizzes reads a course\'s Sınavlar tab, with or without dates', () => {
  const list = parseQuizzes(parseDocument(read('fixtures/quizzes.html')), '42');
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    key: Q.quizKey('ABC101 ÖRNEK DERS III 1. Kısa Sınav'), grupId: '42',
    title: 'ABC101 ÖRNEK DERS III 1. Kısa Sınav', start: null, end: null,
    url: 'https://esinav.sabis.sakarya.edu.tr/Session/Detail/1111',
  });
  assert.equal(list[1].start, local(2027, 1, 5, 20, 0));
  assert.equal(list[1].end, local(2027, 1, 5, 20, 30));
  assert.equal(list[1].url, 'https://obs.sabis.sakarya.edu.tr/Sinav/Katil/2222');
});

test('parseQuizzes: "sınav bulunamadı" is an empty list, other pages are null', () => {
  assert.deepEqual(parseQuizzes(parseDocument(read('fixtures/quizzes-empty.html')), '42'), []);
  assert.equal(parseQuizzes(parseDocument(read('fixtures/homework.html')), '42'), null);
});

test('parseQuizPage reads a quiz info page on the exam site by its labels', () => {
  const q = parseQuizPage(parseDocument(read('fixtures/esinav-quiz.html')), 'https://esinav.example/Session/Detail/1111');
  assert.deepEqual(q, {
    key: Q.quizKey('ABC101 ÖRNEK DERS III 1. Kısa Sınav'), title: 'ABC101 ÖRNEK DERS III 1. Kısa Sınav',
    start: local(2026, 10, 23, 21, 0), end: local(2026, 10, 23, 22, 30), minutes: 30,
    url: 'https://esinav.example/Session/Detail/1111',
  });
  assert.equal(parseQuizPage(parseDocument(read('fixtures/esinav-list.html')), 'x'), null);
});

test('parseQuizList reads every quiz on the Sınav Listesi page', () => {
  const list = parseQuizList(parseDocument(read('fixtures/esinav-list.html')));
  assert.equal(list.length, 2);
  assert.equal(list[1].key, Q.quizKey('ABC101 ÖRNEK DERS III 1. Kısa Sınav'));
  assert.equal(list[1].start, local(2027, 1, 7, 17, 0));
  assert.equal(list[1].end, local(2027, 1, 10, 23, 59));
});

test('joinQuizzes fills in dates by name or by link; quizAt follows the quiz window', () => {
  const quizzes = Object.fromEntries(parseQuizzes(parseDocument(read('fixtures/quizzes.html')), '42').map((q) => [q.key, q]));
  const page = parseQuizPage(parseDocument(read('fixtures/esinav-quiz.html')), null);
  const joined = Q.joinQuizzes(quizzes, { [page.key]: page });
  assert.equal(joined[0].start, local(2026, 10, 23, 21, 0));
  assert.equal(joined[0].code, 'ABC101');

  const byLink = Q.joinQuizzes(quizzes, { other: { start: 1, end: 2, url: 'https://esinav.sabis.sakarya.edu.tr/Session/Detail/1111' } });
  assert.equal(byLink[0].start, 1);

  const q = { start: 1000, end: 2000 };
  assert.equal(Q.quizAt(q, 500), 1000);   // before: counts down to the start
  assert.equal(Q.quizAt(q, 1500), 2000);  // open: counts down to the end
  assert.equal(Q.quizAt({ start: null, end: null }), null);
});
