// BetterSABIS — grade helper on "Seçilen Dersler" (/Ders and /Ders/{year}/{term}).
// Under each course's grade table it shows the weighted score so far and the letter grade.
// Before SABİS publishes the letter you can pick the one you expect. The course's AKTS is
// read once from its course page. Only the AKTS and the letters you pick are saved, in this
// browser (chrome.storage.local); scores are read from the page each time and never stored.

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

  let akts = {};  // course key -> AKTS
  let picks = {}; // course key -> expected letter, for courses without a published letter
  const views = new Map();

  const save = (data) => {
    if (alive()) chrome.storage.local.set(data).catch(() => {});
  };

  // The letter a course counts with: the published one, or else the one you picked.
  const letterOf = (c) => c.letter || picks[c.key] || '';

  function buildCard(c) {
    const box = document.createElement('div');
    box.className = 'bettersabis-grade border-top pt-4 mt-2';
    box.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <span class="bsg-score-label text-muted font-weight-bold"></span>
        <span class="bsg-score font-weight-bolder"></span>
      </div>
      <div class="d-flex justify-content-between align-items-center">
        <span class="bsg-letter-label text-muted font-weight-bold"></span>
        <span class="d-flex align-items-center">
          <span class="bsg-letter font-weight-bolder mr-3" hidden></span>
          <select class="bsg-pick form-control form-control-sm mr-3" style="width: auto" hidden></select>
          <input class="bsg-akts form-control form-control-sm" type="number" min="1" max="60" step="1" style="width: 4.5rem">
          <span class="bsg-akts-label text-muted ml-2"></span>
        </span>
      </div>`;
    const $ = (sel) => box.querySelector(sel);
    $('.bsg-score-label').textContent = t('gradeScoreLabel');
    $('.bsg-akts-label').textContent = t('gradeAkts');

    const aktsInput = $('.bsg-akts');
    aktsInput.title = t('gradeAktsTitle');
    aktsInput.setAttribute('aria-label', `${c.code} ${t('gradeAkts')}`);
    aktsInput.addEventListener('change', () => {
      const n = G.parseNumber(aktsInput.value);
      if (n > 0) akts[c.key] = n;
      else delete akts[c.key];
      save({ courseAkts: akts });
      render();
    });

    if (c.letter) {
      $('.bsg-letter-label').textContent = t('gradeLetterLabel');
      const letter = $('.bsg-letter');
      letter.textContent = c.letter;
      letter.hidden = false;
      if (!G.countsInAverage(c.letter)) letter.title = t('gradeNotCounted');
    } else {
      $('.bsg-letter-label').textContent = t('gradeExpectedLabel');
      const select = $('.bsg-pick');
      select.hidden = false;
      select.setAttribute('aria-label', `${c.code} ${t('gradeExpectedLabel')}`);
      select.append(new Option(t('gradePickNone'), ''));
      for (const l of G.LETTERS) select.append(new Option(l, l));
      select.addEventListener('change', () => {
        if (select.value) picks[c.key] = select.value;
        else delete picks[c.key];
        save({ gradePicks: picks });
        render();
      });
    }

    c.card.querySelector('.card-body').append(box);
    return { score: $('.bsg-score'), select: $('.bsg-pick'), aktsInput };
  }

  function renderCard(c, v) {
    const s = G.scoreSoFar(c.rows);
    if (s.weight === 0) {
      v.score.textContent = t('gradeScoreNone');
      v.score.title = '';
    } else {
      v.score.textContent = `${fmt(s.points)} / ${fmt(s.weight)}`;
      v.score.title = s.weight < s.total
        ? t('gradeScoreTitle', fmt(s.weight), fmt(s.total - s.weight))
        : t('gradeScoreTitleDone', fmt(s.total));
    }
    if (!c.letter) v.select.value = picks[c.key] || '';
    if (document.activeElement !== v.aktsInput) v.aktsInput.value = akts[c.key] ? String(akts[c.key]) : '';
  }

  function render() {
    for (const c of courses) renderCard(c, views.get(c.key));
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
    const s = await chrome.storage.local.get(['courseAkts', 'gradePicks']);
    akts = s.courseAkts || {};
    picks = s.gradePicks || {};
    for (const c of courses) views.set(c.key, buildCard(c));
    render();
    fetchMissingAkts();
  }

  start().catch(() => {});
})();
