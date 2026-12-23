// BetterSABIS — grade calculations for "Seçilen Dersler" (/Ders, /Ders/{year}/{term}) and the
// Transkript page. Reads the grade tables and works out the weighted score so far, the term
// average and the transcript totals. Nothing here touches chrome.*: grades-view.js and
// transcript-view.js show the results.
//
// Rules from Sakarya University's undergraduate regulation (Resmi Gazete 30797, 10.06.2019):
// - Madde 16: letter grades and their coefficients. DZ (devamsız) and GR (sınava girmedi)
//   count as FF; MU, YT, YZ and E are not part of the average.
// - Madde 17: average = sum(AKTS × coefficient) / sum(AKTS), worked out to three decimals
//   and shown with two, rounding the third decimal half up.
// - Madde 32: to graduate, pass every course of the plan, have an average of at least 2.00 and
//   complete the program's AKTS (see PROGRAM_AKTS).
// From the Ölçme ve Değerlendirme Yönergesi (Senate, 12.09.2025):
// - Madde 11 (10): with a Final below 40 the letter is FD at best, whatever the total is.
// - Madde 12 (3), (11): letters are given by the total rounded to two decimals, from Tablo 1. For
//   most courses that total is first adjusted to the class (EBDS), which can't be known here.
// - Madde 13 (2): a make-up exam's score is used in place of the Final's.

(() => {
  const COEFFICIENTS = {
    AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FD: 0.5, FF: 0, DZ: 0, GR: 0,
  };
  // The letters a student can expect at the end of a course, best first.
  const LETTERS = ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FD', 'FF'];

  // Below this score on the Final (or its make-up) the course is failed.
  const EXAM_MINIMUM = 40;

  // Tablo 1: the lowest total for each letter.
  const LETTER_FLOORS = [
    ['AA', 90], ['BA', 85], ['BB', 80], ['CB', 75], ['CC', 65], ['DC', 58], ['DD', 50], ['FD', 40], ['FF', 0],
  ];

  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const lower = (s) => norm(s).toLocaleLowerCase('tr-TR');

  // "12,5" -> 12.5, "" -> null
  function parseNumber(text) {
    const s = norm(text).replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
    return parseFloat(s);
  }

  const countsInAverage = (letter) => letter in COEFFICIENTS;

  // The course cards on Seçilen Dersler. Each card opens the course with
  // dersDetay(groupId, rootId); groupId is 0 for a course without a group.
  // Returns [{ key, grupId, code, name, rows: [{ weight, type, score, cell }], letter, card }].
  function parseGradeCards(doc) {
    const out = [];
    for (const card of doc.querySelectorAll('.card')) {
      const head = card.querySelector('[onclick]');
      const m = head && (head.getAttribute('onclick') || '').match(/\bdersDetay\(\s*(\d+)\s*,\s*(\d+)/);
      if (!m) continue;
      const table = card.querySelector('table');
      if (!table) continue;

      const headers = [...table.querySelectorAll('thead th')].map((th) => lower(th.textContent));
      const col = (name, fallback) => {
        const i = headers.indexOf(name);
        return i >= 0 ? i : fallback;
      };
      const iWeight = col('oran', 0);
      const iType = col('çalışma tipi', 1);
      const iScore = col('not', 2);

      const rows = [];
      let letter = '';
      for (const tr of table.querySelectorAll('tbody tr')) {
        const tds = tr.querySelectorAll('td');
        if (tds.length <= Math.max(iType, iScore)) continue;
        const type = norm(tds[iType].textContent);
        if (lower(type) === 'başarı notu') {
          letter = norm(tds[iScore].textContent).toUpperCase();
          continue;
        }
        const weight = parseNumber(tds[iWeight].textContent);
        if (weight == null) continue;
        rows.push({ weight, type, score: parseNumber(tds[iScore].textContent), cell: tds[iScore] });
      }

      const [, grupId, rootId] = m;
      out.push({
        key: grupId !== '0' ? grupId : `kok-${rootId}`,
        grupId: grupId !== '0' ? grupId : null,
        code: norm(card.querySelector('.symbol-label')?.textContent),
        name: norm(head.querySelector('a')?.textContent),
        rows,
        letter,
        card,
      });
    }
    return out;
  }

  const isMakeup = (r) => lower(r.type).includes('bütünleme');
  const isFinal = (r) => lower(r.type) === 'final';

  // The weighted score so far. A make-up exam (Bütünleme) takes the place of the Final once
  // it has a score; until then the make-up row is left out.
  // Returns { points, weight, total }: points earned out of the `weight` already graded,
  // with `total` the weight of all counted work (normally 100).
  function scoreSoFar(rows) {
    const makeupDone = rows.some((r) => isMakeup(r) && r.score != null);
    const counted = rows.filter((r) => (makeupDone ? !isFinal(r) : !isMakeup(r)));

    let points = 0;
    let weight = 0;
    let total = 0;
    for (const r of counted) {
      total += r.weight;
      if (r.score == null) continue;
      weight += r.weight;
      points += (r.weight * r.score) / 100;
    }
    const round = (x) => Math.round(x * 100) / 100;
    return { points: round(points), weight: round(weight), total: round(total) };
  }

  // The end-of-term exam still to come: the Final, or the make-up once the Final has a score.
  // null when there is none left (or no such row).
  function openExam(rows) {
    const makeup = rows.find((r) => isMakeup(r) && r.score == null);
    const final = rows.find(isFinal);
    if (final && final.score == null) return final;
    return (final && !rows.some((r) => isMakeup(r) && r.score != null) && makeup) || null;
  }

  // The letter Tablo 1 gives for the scores, before any adjustment to the class: an estimate.
  // null until every score is in. With a Final (or its make-up) below 40 it is FD at best.
  function estimatedLetter(rows) {
    const s = scoreSoFar(rows);
    if (s.weight < s.total || s.total < 99) return null; // 99: thirds may add up to 99,99
    const exam = rows.find((r) => isMakeup(r) && r.score != null) || rows.find(isFinal);
    const points = exam && exam.score < EXAM_MINIMUM ? Math.min(s.points, 49.99) : s.points;
    return LETTER_FLOORS.find(([, floor]) => points >= floor)[0];
  }

  // Three decimals, then two shown: 2.9249 -> 2.92, 2.925 -> 2.93 (Madde 17).
  function roundAverage(x) {
    const thousandths = Math.floor(x * 1000 + 1e-7);
    return Math.round(thousandths / 10) / 100;
  }

  // items: [{ letter, akts }]. Courses without a known AKTS or with a letter that is not
  // part of the average (MU, YT, …) are skipped.
  // Returns { average, akts, count }, average null when no course counts.
  function termAverage(items) {
    let sum = 0;
    let akts = 0;
    let count = 0;
    for (const it of items) {
      if (!countsInAverage(it.letter) || !(it.akts > 0)) continue;
      sum += COEFFICIENTS[it.letter] * it.akts;
      akts += it.akts;
      count++;
    }
    return { average: akts ? roundAverage(sum / akts) : null, akts, count };
  }

  // AKTS of a course, from the left card of its /Ders/Grup/{id} page ("AKTS: 3").
  function parseAkts(doc) {
    for (const label of doc.querySelectorAll('.font-weight-bold')) {
      if (lower(label.textContent) !== 'akts:') continue;
      const value = label.closest('div')?.querySelector('.text-muted');
      const n = value && parseNumber(value.textContent);
      return n > 0 ? n : null;
    }
    return null;
  }

  // The Transkript page: one table per curriculum term ("1. Yarıyıl" …). Each course is listed
  // once, in its planned term, with its latest letter ("ALMADI" when not taken yet). A "*"
  // after the name marks a course that is not part of the average.
  // Returns [{ title, courses: [{ name, letter, akts, excluded, cell }],
  //            footer: { term, overall } }], each footer row { akts, weighted, average } cells.
  function parseTranscript(doc) {
    const terms = [];
    for (const table of doc.querySelectorAll('table')) {
      const headers = [...table.querySelectorAll('thead td, thead th')].map((c) => lower(c.textContent));
      const iLetter = headers.indexOf('başarı notu');
      const iAkts = headers.indexOf('akts');
      if (iLetter < 0 || iAkts < 0) continue;

      const courses = [];
      for (const tr of table.querySelectorAll('tbody tr')) {
        const tds = tr.querySelectorAll('td');
        if (tds.length <= Math.max(iLetter, iAkts)) continue;
        const spans = [...tds[0].querySelectorAll('span')];
        const excluded = spans.some((s) => norm(s.textContent) === '*');
        // The name, without the "*" and the elective group label that follow it.
        let name = norm(tds[0].textContent);
        for (const s of spans.reverse()) {
          const st = norm(s.textContent);
          if (st && name.endsWith(st)) name = norm(name.slice(0, -st.length));
        }
        courses.push({
          name,
          letter: norm(tds[iLetter].textContent).toUpperCase(),
          akts: parseNumber(tds[iAkts].textContent) || 0,
          excluded,
          cell: tds[iLetter],
        });
      }

      const footer = {};
      for (const tr of table.querySelectorAll('tfoot tr')) {
        const tds = tr.querySelectorAll('td');
        if (tds.length < 4) continue;
        const label = lower(tds[0].textContent);
        const key = label.startsWith('dönem sonu') ? 'term' : label.startsWith('genel') ? 'overall' : null;
        if (key) footer[key] = { akts: tds[1], weighted: tds[2], average: tds[3] };
      }

      terms.push({ title: norm(table.closest('.card')?.querySelector('.card-label')?.textContent), courses, footer });
    }
    return terms;
  }

  // Each term's own totals (Dönem Sonu) and the running totals up to it (Genel), as SABİS
  // shows them under each transcript table. letterOf(course) gives the letter to count with.
  // Returns [{ term: { akts, weighted, average }, overall: { … } }], average 0 without AKTS.
  function transcriptTotals(terms, letterOf = (c) => c.letter) {
    const totals = (akts, weighted) => ({
      akts,
      weighted: Math.round(weighted * 100) / 100,
      average: akts ? roundAverage(weighted / akts) : 0,
    });
    let allAkts = 0;
    let allWeighted = 0;
    return terms.map((term) => {
      let akts = 0;
      let weighted = 0;
      for (const c of term.courses) {
        const letter = letterOf(c);
        if (c.excluded || !countsInAverage(letter) || !(c.akts > 0)) continue;
        akts += c.akts;
        weighted += COEFFICIENTS[letter] * c.akts;
      }
      allAkts += akts;
      allWeighted += weighted;
      return { term: totals(akts, weighted), overall: totals(allAkts, allWeighted) };
    });
  }

  // Madde 16 (4) b: the letters a course is passed with.
  const PASSING = new Set(['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'YT', 'MU']);
  const NOT_TAKEN = 'ALMADI';

  // Madde 32: number of terms in the plan -> AKTS to complete. The transcript's own AKTS can't be
  // added up for this: an elective that isn't taken yet is listed without its AKTS.
  const PROGRAM_AKTS = { 4: 120, 8: 240, 10: 300, 12: 360 };
  const GRADUATION_AVERAGE = 2;

  // How far the student is from graduating. letterOf(course) gives the letter to count with.
  // Returns { akts, required, average, failed, notTaken }: required is null for a plan of
  // another length, average is null without letters, the lists hold { term, course } to pass.
  function graduation(terms, letterOf = (c) => c.letter) {
    let akts = 0;
    const failed = [];
    const notTaken = [];
    for (const term of terms) {
      for (const course of term.courses) {
        const letter = letterOf(course);
        if (PASSING.has(letter)) akts += course.akts;
        else (letter && letter !== NOT_TAKEN ? failed : notTaken).push({ term: term.title, course });
      }
    }
    const overall = transcriptTotals(terms, letterOf).pop()?.overall;
    return {
      akts: Math.round(akts * 100) / 100,
      required: PROGRAM_AKTS[terms.length] ?? null,
      average: overall?.akts ? overall.average : null,
      failed,
      notTaken,
    };
  }

  // Letters announced on Seçilen Dersler that the transcript doesn't have yet. cards are from
  // parseGradeCards. Courses are matched by name; one that is not in the transcript under that
  // name (often an elective), or is there twice, is given back in `unmatched`.
  // Returns { found: [{ course, letter }], unmatched: [{ name, letter }] }.
  function announcedLetters(terms, cards) {
    const key = (name) => norm(name).toLocaleUpperCase('tr-TR');
    const courses = terms.flatMap((term) => term.courses);
    const found = [];
    const unmatched = [];
    for (const { name, letter } of cards) {
      if (!countsInAverage(letter)) continue;
      const matches = courses.filter((c) => key(c.name) === key(name));
      if (matches.length !== 1) unmatched.push({ name, letter });
      else if (!matches[0].excluded && matches[0].letter !== letter) found.push({ course: matches[0], letter });
    }
    return { found, unmatched };
  }

  window.BetterSabisGrades = {
    COEFFICIENTS, LETTERS, parseNumber, countsInAverage, parseGradeCards, scoreSoFar, roundAverage, termAverage, parseAkts,
    parseTranscript, transcriptTotals, graduation, GRADUATION_AVERAGE, EXAM_MINIMUM, openExam, estimatedLetter, announcedLetters,
  };
})();
