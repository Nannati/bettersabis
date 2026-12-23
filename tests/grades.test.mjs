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
    .map(({ card, rows, ...rest }) => ({ ...rest, rows: rows.map(({ cell, ...row }) => row) }));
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

test('openExam: the Final, or the make-up once the Final has a score', () => {
  const { openExam } = window.BetterSabisGrades;
  const mid = { weight: 50, type: 'Ara Sınav', score: 40 };
  const final = (score) => ({ weight: 50, type: 'Final', score });
  const makeup = (score) => ({ weight: 50, type: 'Bütünleme', score });
  assert.equal(openExam([mid, final(null), makeup(null)]).type, 'Final');
  assert.equal(openExam([mid, final(30), makeup(null)]).type, 'Bütünleme');
  assert.equal(openExam([mid, final(30), makeup(60)]), null);
  assert.equal(openExam([mid, final(30)]), null);
  assert.equal(openExam([mid]), null);
});

test('estimatedLetter: Tablo 1, once every score is in', () => {
  const { estimatedLetter } = window.BetterSabisGrades;
  const rows = (mid, final, makeup) => [
    { weight: 50, type: 'Ara Sınav', score: mid },
    { weight: 50, type: 'Final', score: final },
    ...(makeup === undefined ? [] : [{ weight: 50, type: 'Bütünleme', score: makeup }]),
  ];
  // Both sides of every limit.
  for (const [total, letter] of [[100, 'AA'], [90, 'AA'], [89.99, 'BA'], [85, 'BA'], [84.99, 'BB'], [80, 'BB'],
    [79.99, 'CB'], [75, 'CB'], [74.99, 'CC'], [65, 'CC'], [64.99, 'DC'], [58, 'DC'], [57.99, 'DD'], [50, 'DD'],
    [49.99, 'FD'], [40, 'FD'], [39.99, 'FF'], [0, 'FF']]) {
    assert.equal(estimatedLetter(rows(total, total)), letter, String(total));
  }
  assert.equal(estimatedLetter(rows(80, null)), null); // the Final is still to come
  assert.equal(estimatedLetter([{ weight: 40, type: 'Ara Sınav', score: 90 }]), null); // no Final in the table
  assert.equal(estimatedLetter([]), null);
  assert.equal(estimatedLetter(rows(100, 39)), 'FD'); // 69,5, but the Final is below 40
  assert.equal(estimatedLetter(rows(100, 40)), 'CC');
  assert.equal(estimatedLetter(rows(30, 39)), 'FF');
  assert.equal(estimatedLetter(rows(80, 20, null)), 'FD'); // the make-up isn't in yet
  assert.equal(estimatedLetter(rows(80, 20, 60)), 'CC'); // the make-up replaces the Final
  assert.equal(estimatedLetter(rows(100, 60, 30)), 'FD');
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

// The Transkript page.

const transcript = () => window.BetterSabisGrades.parseTranscript(parseDocument(read('./fixtures/transcript.html')));
const footerNumbers = (term) => Object.fromEntries(Object.entries(term.footer).map(([key, cells]) =>
  [key, Object.fromEntries(Object.entries(cells).map(([k, cell]) => [k, parseNumber(cell.textContent)]))]));

test('Transkript: every term with its courses, letters and AKTS', () => {
  const terms = transcript();
  assert.deepEqual(terms.map((t) => t.title), ['1. Yarıyıl', '2. Yarıyıl', '3. Yarıyıl']);
  assert.deepEqual(terms.map((t) => t.courses.length), [6, 4, 2]);

  const strip = ({ cell, ...rest }) => rest;
  assert.deepEqual(strip(terms[0].courses[0]), { name: 'ÖRNEK DERS A', letter: 'AA', akts: 4, excluded: false });
  // "*" after the name: not part of the average.
  assert.deepEqual(strip(terms[0].courses[5]), { name: 'ÖRNEK GİRİŞ DERSİ', letter: 'YT', akts: 2, excluded: true });
  // An elective not taken yet, with its group label under the name.
  assert.deepEqual(strip(terms[1].courses[3]), { name: 'SEÇMELİ DERS', letter: 'ALMADI', akts: 5, excluded: false });
  assert.equal(terms[0].courses[0].cell.textContent, 'AA');
});

test('transcriptTotals gives the same Dönem Sonu and Genel rows as SABİS', () => {
  const terms = transcript();
  const totals = window.BetterSabisGrades.transcriptTotals(terms);
  assert.deepEqual(totals, terms.map(footerNumbers));
  assert.deepEqual(totals[1], {
    term: { akts: 14, weighted: 12, average: 0.86 },     // FF and GR count as 0; ALMADI is left out
    overall: { akts: 35, weighted: 65.5, average: 1.87 },
  });
});

test('transcriptTotals with other letters: what if', () => {
  const terms = transcript();
  const [ff, , , elective] = terms[1].courses;
  const [notTaken] = terms[2].courses;
  const starred = terms[0].courses[5];
  const what = new Map([[ff, 'CC'], [notTaken, 'AA'], [elective, 'ALMADI'], [starred, 'AA']]);
  const totals = window.BetterSabisGrades.transcriptTotals(terms, (c) => what.get(c) ?? c.letter);

  assert.deepEqual(totals[0], { term: { akts: 21, weighted: 53.5, average: 2.55 }, overall: { akts: 21, weighted: 53.5, average: 2.55 } });
  // 12 + 2 × 4 = 20 over 14 AKTS
  assert.deepEqual(totals[1].term, { akts: 14, weighted: 20, average: 1.43 });
  assert.deepEqual(totals[2], {
    term: { akts: 4, weighted: 16, average: 4 },
    overall: { akts: 39, weighted: 89.5, average: 2.29 }, // 89,5 / 39 = 2,2948…
  });
});

test('announcedLetters: letters on Seçilen Dersler the transcript does not have yet', () => {
  const terms = transcript();
  const { found, unmatched } = window.BetterSabisGrades.announcedLetters(terms, [
    { name: 'Örnek  Ders A', letter: 'AA' },         // already there
    { name: 'ÖRNEK DERS B', letter: 'CC' },          // retaken: another letter now
    { name: 'SEÇMELİ DERS', letter: 'BB' },          // not taken yet in the transcript
    { name: 'ÖRNEK DERS C', letter: '' },            // no letter yet
    { name: 'ÖRNEK DERS D', letter: 'YT' },          // not part of the average
    { name: 'ÖRNEK GİRİŞ DERSİ', letter: 'AA' },     // "*": not part of the average
    { name: 'BAŞKA SEÇMELİ', letter: 'BA' },         // not in the transcript by this name
  ]);
  assert.deepEqual(found.map((f) => [f.course.name, f.course.letter, f.letter]),
    [['ÖRNEK DERS B', 'BA', 'CC'], ['SEÇMELİ DERS', 'ALMADI', 'BB']]);
  assert.deepEqual(unmatched, [{ name: 'BAŞKA SEÇMELİ', letter: 'BA' }]);
});

test('graduation: AKTS passed, the average and the courses still to pass', () => {
  const { graduation } = window.BetterSabisGrades;
  const terms = transcript();
  const names = (list) => list.map((x) => `${x.term}: ${x.course.name}`);
  const g = graduation(terms);
  // 4 + 6 + 3 + 5 + 2 (YT) in term 1, 6 in term 2; FD, FF and GR are not passed.
  assert.equal(g.akts, 26);
  assert.equal(g.average, 1.87);
  assert.equal(g.required, null); // the made-up plan has 3 terms
  assert.deepEqual(names(g.failed), ['1. Yarıyıl: ÖRNEK DERS E', '2. Yarıyıl: ÖRNEK DERS F', '2. Yarıyıl: ÖRNEK DERS G']);
  assert.deepEqual(names(g.notTaken), ['2. Yarıyıl: SEÇMELİ DERS', '3. Yarıyıl: ÖRNEK DERS I', '3. Yarıyıl: ÖRNEK DERS J']);

  const [ff] = terms[1].courses;
  const what = graduation(terms, (c) => (c === ff ? 'DD' : c.letter));
  assert.equal(what.akts, 30);
  assert.equal(what.failed.length, 2);

  const plan = (n) => graduation(Array.from({ length: n }, () => ({ title: '', courses: [] }))).required;
  assert.deepEqual([4, 8, 10, 12, 6].map(plan), [120, 240, 300, 360, null]);
});
