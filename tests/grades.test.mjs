// Tests for the grade calculations in grades.js. Run with: npm test
// The fixtures are made-up pages with the same HTML structure as SABİS.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseDocument } from './mini-dom.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const window = {};
vm.compileFunction(read('../grades.js'), ['window'])(window);
const { parseNumber, parseGradeCards, scoreSoFar, roundAverage, termAverage, parseAkts, LETTERS, COEFFICIENTS } =
  window.BetterSabisGrades;

test('parseNumber reads SABİS numbers with a decimal comma', () => {
  assert.equal(parseNumber(' 12,5 '), 12.5);
  assert.equal(parseNumber('100'), 100);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('BA'), null);
});

test('Seçilen Dersler: grade tables and letters of every course card', () => {
  const cards = parseGradeCards(parseDocument(read('./fixtures/grades.html')))
    .map(({ card, ...rest }) => rest);
  assert.equal(cards.length, 4);

  assert.deepEqual(cards[0], {
    key: '100001',
    grupId: '100001',
    code: 'ABC101',
    name: 'ÖRNEK DERS BİR',
    rows: [
      { weight: 25, type: 'Ara Sınav', score: 80 },
      { weight: 12.5, type: 'Ödev', score: 100 },
      { weight: 12.5, type: 'Ödev', score: 90 },
      { weight: 50, type: 'Final', score: 70.5 },
    ],
    letter: 'CB',
  });
  assert.equal(cards[1].letter, 'DD');
  assert.deepEqual(cards[2].rows.map((r) => r.score), [50, 85, null, null, null]);
  assert.equal(cards[2].letter, '');
  // A course without a group gets a key of its own.
  assert.equal(cards[3].key, 'kok-55501');
  assert.equal(cards[3].grupId, null);
});

test('scoreSoFar: weighted points out of the graded part', () => {
  const cards = parseGradeCards(parseDocument(read('./fixtures/grades.html')));
  assert.deepEqual(scoreSoFar(cards[0].rows), { points: 79, weight: 100, total: 100 });
  assert.deepEqual(scoreSoFar(cards[2].rows), { points: 15.1, weight: 26, total: 100 });
  assert.deepEqual(scoreSoFar(cards[3].rows), { points: 0, weight: 0, total: 100 });
});

test('scoreSoFar: a make-up exam replaces the Final only once it has a score', () => {
  const cards = parseGradeCards(parseDocument(read('./fixtures/grades.html')));
  // 40 × 60% + 10 × 50% + 50 × 60% (Bütünleme instead of the Final's 20)
  assert.deepEqual(scoreSoFar(cards[1].rows), { points: 59, weight: 100, total: 100 });

  const waiting = [
    { weight: 50, type: 'Ara Sınav', score: 40 },
    { weight: 50, type: 'Final', score: 30 },
    { weight: 50, type: 'Bütünleme', score: null },
  ];
  assert.deepEqual(scoreSoFar(waiting), { points: 35, weight: 100, total: 100 });
});

test('roundAverage keeps three decimals and shows two, rounding half up', () => {
  assert.equal(roundAverage(2.925), 2.93);
  assert.equal(roundAverage(2.9249), 2.92);
  assert.equal(roundAverage(2.458333), 2.46);
  assert.equal(roundAverage(3.5), 3.5);
  assert.equal(roundAverage(4), 4);
});

test('termAverage weights letters by AKTS and skips what does not count', () => {
  const result = termAverage([
    { letter: 'CB', akts: 5 },
    { letter: 'DD', akts: 3 },
    { letter: 'BA', akts: 4 },
    { letter: 'MU', akts: 2 }, // exempt: not in the average
    { letter: 'AA', akts: 0 }, // AKTS unknown
    { letter: '', akts: 6 },   // no letter yet
  ]);
  // (2.5 × 5 + 1 × 3 + 3.5 × 4) / 12 = 2.4583…
  assert.deepEqual(result, { average: 2.46, akts: 12, count: 3 });
  assert.deepEqual(termAverage([{ letter: 'DZ', akts: 4 }]), { average: 0, akts: 4, count: 1 });
  assert.deepEqual(termAverage([]), { average: null, akts: 0, count: 0 });
});

test('the letter list matches the regulation', () => {
  assert.deepEqual(LETTERS, ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FD', 'FF']);
  assert.deepEqual(LETTERS.map((l) => COEFFICIENTS[l]), [4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0]);
});

test('parseAkts reads the AKTS from a course page', () => {
  assert.equal(parseAkts(parseDocument(read('./fixtures/course-info.html'))), 5);
  assert.equal(parseAkts(parseDocument(read('./fixtures/grades.html'))), null);
});
