// Tests for the page parsers in content.js. Run with: npm test
// The fixtures are made-up pages with the same HTML structure as SABİS.
// SABİS times are local times, so the expected values are built in local time too:
// the tests pass in any time zone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseDocument } from './mini-dom.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Load content.js outside the extension: it then only exposes its parsers.
// (compileFunction runs it in this context, so its objects compare equal with ours.)
const window = {};
vm.compileFunction(read('../content.js'), ['window', 'location'])(window, { pathname: '/' });
const { parseTrDate, parseCourseInfo, parseHomework, parseExams, splitCourse, grupIdFromPath, courseIds } =
  window.__sabisDeadlines;

const local = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

test('parseTrDate reads SABİS dates and defaults to 23:59 without a time', () => {
  assert.equal(parseTrDate('18.12.2026 23:59:00'), local(2026, 12, 18, 23, 59));
  assert.equal(parseTrDate('  05.01.2027 08:30 '), local(2027, 1, 5, 8, 30));
  assert.equal(parseTrDate('02.01.2027'), local(2027, 1, 2, 23, 59));
  assert.equal(parseTrDate('no date'), null);
});

test('grupIdFromPath and splitCourse', () => {
  assert.equal(grupIdFromPath('/Ders/Grup/753316'), '753316');
  assert.equal(grupIdFromPath('/Program'), null);
  assert.deepEqual(splitCourse('ABC123 ÖRNEK DERS'), { code: 'ABC123', name: 'ÖRNEK DERS' });
  assert.deepEqual(splitCourse('1. Oturum İNGİLİZCE III'), { code: '', name: '1. Oturum İNGİLİZCE III' });
});

test('homework page: course info and assignments', () => {
  const doc = parseDocument(read('./fixtures/homework.html'));
  assert.deepEqual(parseCourseInfo(doc), { code: 'ABC123', name: 'ÖRNEK DERS' });

  const list = parseHomework(doc.getElementById('icerik'), '111111');
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    id: '111111-222222',
    grupId: '111111',
    title: '1. Ödev',
    start: local(2026, 11, 1, 9, 0),
    end: local(2026, 12, 18, 23, 59),
    url: 'https://obs.sabis.sakarya.edu.tr/Odev/Detay/111111/222222',
  });
  // No "Detay" link: the id falls back to title + deadline, the deadline to 23:59.
  assert.equal(list[1].url, null);
  assert.equal(list[1].end, local(2027, 1, 2, 23, 59));
  assert.match(list[1].id, /^111111-Proje Raporu\|/);
});

test('parseHomework returns null on other pages and [] for an empty homework card', () => {
  assert.equal(parseHomework(parseDocument(read('./fixtures/exams.html')), '1'), null);
  const empty = parseDocument('<div class="card"><h3 class="card-label">Ödevler</h3><p>Ödev yok</p></div>');
  assert.deepEqual(parseHomework(empty, '1'), []);
});

test('exam calendar: every exam with time, place and seat', () => {
  const exams = parseExams(parseDocument(read('./fixtures/exams.html')));
  assert.equal(exams.length, 4);

  const [midterm, english, sameTime, noTime] = exams;
  assert.deepEqual(midterm, {
    id: 'exam-ABC123|Ara Sınav|09.11.2026|11:00',
    code: 'ABC123',
    title: 'ÖRNEK DERS',
    type: 'Ara Sınav',
    start: local(2026, 11, 9, 11, 0),
    end: local(2026, 11, 9, 12, 30),
    timeKnown: true,
    room: '1201',
    seat: '46',
    place: 'KAMPÜS/FAKÜLTE/BLOK/Derslik 1201',
  });

  // No course code, a single time and no duration.
  assert.equal(english.code, '');
  assert.equal(english.title, '1. Oturum İNGİLİZCE III');
  assert.equal(english.start, local(2026, 12, 29, 10, 30));
  assert.equal(english.end, english.start);
  assert.equal(english.room, 'H-1 - ÖRNEK FAKÜLTESİ');
  assert.equal(english.place, 'AMF4');

  // "16:00 - 16:00": the end comes from the duration instead.
  assert.equal(sameTime.end - sameTime.start, 45 * 60000);
  assert.equal(sameTime.room, '');

  // No time and no place row yet.
  assert.equal(noTime.timeKnown, false);
  assert.equal(noTime.start, local(2027, 1, 20, 0, 0));
  assert.equal(noTime.seat, '');
});

test('parseExams returns null on other pages', () => {
  assert.equal(parseExams(parseDocument(read('./fixtures/homework.html'))), null);
});

test('class schedule (Ders Programı) is read from the calendar script', () => {
  const { parseSchedule } = window.__sabisDeadlines;
  const list = parseSchedule(read('./fixtures/schedule.html'));
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], {
    id: `class|ABC123|${local(2026, 9, 21, 9)}`,
    code: 'ABC123',
    title: 'ÖRNEK DERS',
    start: local(2026, 9, 21, 9),
    end: local(2026, 9, 21, 12),
    room: 'Derslik 1102',
    place: 'ÖRNEK KAMPÜS/ÖRNEK FAKÜLTESİ/Örnek Blok/Derslik 1102',
  });
  assert.equal(list[1].room, "Prof. Dr. O'Neil Ofisi"); // escaped quote
  assert.deepEqual([list[2].code, list[2].title, list[2].end, list[2].place],
    ['', 'Kulüp Saati', local(2026, 9, 25, 13), '']); // no code, no end time
  assert.equal(parseSchedule(read('./fixtures/exams.html')), null); // other pages: no schedule
});

test('courseIds reads course cards that open with onclick, and plain links', () => {
  const doc = parseDocument(read('./fixtures/courses.html'));
  // dersDetay(0, …) has no group and is skipped; repeats are removed.
  assert.deepEqual(courseIds(doc).sort(), ['100001', '100002', '100003']);
});
