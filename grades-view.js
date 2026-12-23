// BetterSABIS — grade helper on "Seçilen Dersler" (/Ders and /Ders/{year}/{term}).
// Under each course's grade table it shows the weighted score so far and the letter grade.
// Once SABİS publishes letters, a bar above the courses shows the term average (AKTS-weighted,
// as in the regulation). To try other letters, use the Transkript page (transcript-view.js).
// "What if": while a course still has scores to come, its scores can be typed over to see the
// total change. None of it is saved.
// Once every score is in (or typed), an estimated letter is shown until SABİS publishes the real
// one. It is from the directive's fixed table; the real letter also depends on the class.
// The course's AKTS is read once from its course page; only when SABİS doesn't give it can it
// be typed in. Only the AKTS is saved, in this browser (chrome.storage.local); scores and
// letters are read from the page each time and never stored.

(() => {
  if (typeof chrome === 'undefined' || !(chrome.storage && chrome.storage.local)) return;
  if (!/^\/Ders(?:\/\d{4}\/\d)?\/?$/i.test(location.pathname)) return;
  const G = window.BetterSabisGrades;
  if (!G) return;

  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const alive = () => !!(chrome.runtime && chrome.runtime.id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmt = (n, digits = 0) =>
    n.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 2) });

  const courses = G.parseGradeCards(document);
  if (!courses.length) return;

  let akts = {};  // course key -> AKTS read from the course page
  let typed = {}; // course key -> AKTS typed in, for courses SABİS gives none for
  const views = new Map();

  // Scores typed over the page's: row -> score, while it differs from SABİS's.
  const what = new Map();
  const scoreOf = (r) => (what.has(r) ? what.get(r) : r.score);

  const save = (data) => {
    if (alive()) chrome.storage.local.set(data).catch(() => {});
  };

  // The AKTS a course counts with: SABİS's, or else the one typed in.
  const aktsOf = (c) => akts[c.key] || typed[c.key] || 0;

  const scoreText = (score) => (score == null ? '' : String(score).replace('.', ','));

  // A score from 0 to 100, or null.
  function readScore(text) {
    const n = G.parseNumber(text);
    return n != null && n <= 100 ? n : null;
  }

  // Puts a box with the score in its table cell. An emptied box counts as SABİS's own score.
  function scoreInput(c, r) {
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.className = 'bettersabis-score form-control form-control-sm text-right ml-auto';
    // Compact, so the row keeps its height.
    input.style.cssText = 'width: 3.75rem; height: auto; padding: 0 .4rem; font-size: inherit; line-height: inherit; background-image: none';
    input.placeholder = '–';
    input.value = scoreText(r.score);
    input.title = t('gradeTryTitle');
    input.setAttribute('aria-label', `${c.code} · ${r.type} · ${t('gradeTryTitle')}`);
    input.addEventListener('input', () => {
      const n = readScore(input.value);
      if (n == null || n === r.score) what.delete(r);
      else what.set(r, n);
      input.classList.toggle('is-invalid', n == null && input.value.trim() !== '');
      render();
    });
    input.addEventListener('blur', () => {
      input.classList.remove('is-invalid');
      input.value = scoreText(scoreOf(r));
    });
    r.cell.textContent = '';
    r.cell.append(input);
    return { r, input };
  }

  function buildCard(c) {
    const box = document.createElement('div');
    // mt-auto: at the bottom of the card, so the lines line up across a row of cards.
    box.className = 'bettersabis-grade pt-4 mt-auto';
    box.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <span class="bsg-score-label text-muted font-weight-bold"></span>
        <span class="bsg-score font-weight-bolder"></span>
      </div>
      <div class="bsg-minimum text-danger font-weight-bold mb-3" style="display: none"></div>
      <div class="bsg-reset-row justify-content-end mb-3" style="display: none">
        <button type="button" class="bsg-reset btn btn-primary btn-sm font-weight-bold"></button>
      </div>
      <div class="d-flex justify-content-between align-items-center" style="min-height: calc(2.35rem + 2px)">
        <span class="text-muted" style="line-height: 1.25">
          <span class="bsg-letter-label font-weight-bold"></span>
          <small class="bsg-source" style="display: none"></small>
        </span>
        <span class="d-flex align-items-center">
          <span class="bsg-letter mr-3"></span>
          <span class="bsg-akts-value font-weight-bolder" hidden></span>
          <input class="bsg-akts form-control form-control-sm" type="number" min="1" max="60" step="1" style="width: 4.5rem" hidden>
          <span class="bsg-akts-label text-muted ml-2"></span>
        </span>
      </div>`;
    const $ = (sel) => box.querySelector(sel);
    $('.bsg-score-label').textContent = t('gradeScoreLabel');
    $('.bsg-source').textContent = t('gradeEstimateSource');
    $('.bsg-akts-label').textContent = t('gradeAkts');
    $('.bsg-akts-value').title = t('gradeAktsReadTitle');

    const aktsInput = $('.bsg-akts');
    aktsInput.title = t('gradeAktsTitle');
    aktsInput.setAttribute('aria-label', `${c.code} ${t('gradeAkts')}`);
    aktsInput.addEventListener('change', () => {
      const n = G.parseNumber(aktsInput.value);
      if (n > 0) typed[c.key] = n;
      else delete typed[c.key];
      save({ courseAktsTyped: typed });
      render();
    });

    // The scores can be typed over until the letter is out, and after a failing letter while
    // the make-up exam is still to come.
    const failed = G.COEFFICIENTS[c.letter] < G.COEFFICIENTS.DD;
    const openExam = G.openExam(c.rows);
    const inputs = !c.letter || (failed && openExam) ? c.rows.map((r) => scoreInput(c, r)) : [];
    const exam = inputs.length ? openExam : null;
    const reset = $('.bsg-reset');
    reset.textContent = `↺ ${t('transcriptReset')}`;
    reset.addEventListener('click', () => {
      for (const r of c.rows) what.delete(r);
      for (const { r, input } of inputs) input.value = scoreText(r.score);
      render();
    });

    // The cards in a row are already equally tall; a column layout lets the box sit at the bottom.
    const body = c.card.querySelector('.card-body');
    body.classList.add('d-flex', 'flex-column');
    body.append(box);
    return {
      score: $('.bsg-score'), aktsValue: $('.bsg-akts-value'), aktsInput,
      inputs, exam, minimum: $('.bsg-minimum'), letterLabel: $('.bsg-letter-label'), letter: $('.bsg-letter'), source: $('.bsg-source'),
      resetRow: $('.bsg-reset-row'),
    };
  }

  // display, not [hidden]: SABİS's own display classes win over it.
  const show = (el, on, display = 'flex') => { el.style.display = on ? display : 'none'; };

  function renderWhatIf(c, v) {
    let editing = false;
    for (const { r, input } of v.inputs) {
      const changed = what.has(r);
      editing = editing || changed;
      input.classList.toggle('border-warning', changed);
      input.classList.toggle('font-weight-bolder', changed);
    }
    v.score.classList.toggle('text-warning', editing);
    show(v.resetRow, editing);

    if (!v.exam) return;
    const tried = scoreOf(v.exam);
    const failed = tried != null && tried < G.EXAM_MINIMUM;
    show(v.minimum, failed, 'block');
    if (failed) v.minimum.textContent = t('gradeMinimum', v.exam.type, G.EXAM_MINIMUM);
  }

  // SABİS's letter, or an estimate: before the letter is out, and while other scores are tried.
  function renderLetter(c, v, rows) {
    const trying = c.rows.some((r) => what.has(r));
    const estimate = !c.letter || trying ? G.estimatedLetter(rows) : null;
    const letter = estimate || c.letter;
    v.letterLabel.textContent = t(estimate ? 'gradeEstimateLabel' : 'gradeLetterLabel');
    v.letter.textContent = letter || t('gradeLetterNone');
    v.letter.classList.toggle('font-weight-bolder', !!letter);
    v.letter.classList.toggle('font-weight-bold', !letter);
    v.letter.classList.toggle('text-muted', !letter);
    v.letter.classList.toggle('text-warning', !!estimate && trying);
    let title = '';
    if (estimate) title = t('gradeEstimateTitle');
    else if (!letter) title = t('gradeEstimateWaiting');
    else if (!G.countsInAverage(letter)) title = t('gradeNotCounted');
    v.letter.title = title;
    v.letterLabel.title = title;
    v.source.title = title;
    show(v.source, !!estimate, 'block');
  }

  function renderCard(c, v) {
    const rows = c.rows.map((r) => ({ ...r, score: scoreOf(r) }));
    const s = G.scoreSoFar(rows);
    renderWhatIf(c, v);
    renderLetter(c, v, rows);
    if (s.weight === 0) {
      v.score.textContent = t('gradeScoreNone');
      v.score.title = '';
    } else {
      v.score.textContent = `${fmt(s.points)} / ${fmt(s.weight)}`;
      v.score.title = s.weight < s.total
        ? t('gradeScoreTitle', fmt(s.weight), fmt(s.total - s.weight))
        : t('gradeScoreTitleDone', fmt(s.total));
    }
    // AKTS from SABİS is shown as text; the box is only for courses SABİS gives none for.
    const fromSabis = akts[c.key] > 0;
    v.aktsValue.hidden = !fromSabis;
    v.aktsInput.hidden = fromSabis;
    if (fromSabis) v.aktsValue.textContent = fmt(akts[c.key]);
    else if (document.activeElement !== v.aktsInput) v.aktsInput.value = typed[c.key] ? String(typed[c.key]) : '';
  }

  // The term average, in a bar between the year/term picker and the course cards. It shows
  // once SABİS has published a letter for a course with a known AKTS.
  let bar = null;

  function buildBar() {
    const el = document.createElement('div');
    el.className = 'bettersabis-term card card-custom mb-5';
    el.innerHTML = `
      <div class="card-body py-4 d-flex align-items-center flex-wrap">
        <span class="bst-label font-weight-bolder font-size-h6 mr-4"></span>
        <span class="bst-value font-weight-boldest font-size-h3 mr-4"></span>
        <span class="bst-detail text-muted font-weight-bold mr-4"></span>
        <span class="bst-note text-muted ml-auto"></span>
      </div>`;
    const $ = (sel) => el.querySelector(sel);
    $('.bst-label').textContent = t('termAverageLabel');
    $('.bst-note').textContent = t('termAverageNote');
    $('.bst-note').title = t('termAverageNoteTitle');

    const picker = document.getElementById('yil')?.closest('.row');
    const cardsRow = courses[0].card.closest('.row');
    if (picker) picker.after(el);
    else if (cardsRow) cardsRow.before(el);
    else return null;
    el.hidden = true;
    return { el, value: $('.bst-value'), detail: $('.bst-detail') };
  }

  function renderBar() {
    if (!bar) return;
    const result = G.termAverage(courses.map((c) => ({ letter: c.letter, akts: aktsOf(c) })));
    bar.el.hidden = result.average == null;
    if (result.average == null) return;
    bar.value.textContent = fmt(result.average, 2);
    bar.detail.textContent = t('termAverageCourses', result.count, courses.length, fmt(result.akts));
    bar.detail.title = result.count < courses.length ? t('termAverageCoursesTitle') : '';
  }

  function render() {
    for (const c of courses) renderCard(c, views.get(c.key));
    renderBar();
  }

  // AKTS is on each course's own page. Read the ones not known yet, one at a time.
  async function fetchMissingAkts() {
    for (const c of courses) {
      if (!c.grupId || akts[c.key] > 0) continue;
      try {
        const res = await fetch(`/Ders/Grup/${c.grupId}`, { credentials: 'same-origin' });
        if (res.ok) {
          const n = G.parseAkts(new DOMParser().parseFromString(await res.text(), 'text/html'));
          if (n && !(akts[c.key] > 0)) {
            akts[c.key] = n;
            save({ courseAkts: akts });
            render();
          }
        }
      } catch {
        // SABİS unreachable: the AKTS can still be typed in
      }
      await sleep(300); // be gentle with the SABİS server
    }
  }

  async function start() {
    if (!(await window.BetterSabisSettings.load()).grades) return;
    const s = await chrome.storage.local.get(['courseAkts', 'courseAktsTyped']);
    akts = s.courseAkts || {};
    typed = s.courseAktsTyped || {};
    // Expected letters were picked here in earlier test builds; they are not used any more.
    chrome.storage.local.remove('gradePicks').catch(() => {});
    for (const c of courses) views.set(c.key, buildCard(c));
    bar = buildBar();
    render();
    fetchMissingAkts();
  }

  start().catch(() => {});
})();
