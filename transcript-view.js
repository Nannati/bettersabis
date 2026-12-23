// BetterSABIS — "what if" letters on the Transkript page (/Transkript).
// Each counted letter (and each course not taken yet) becomes a list: pick another letter and
// every term's Dönem Sonu and Genel rows are worked out again, as SABİS does. Changed values
// are highlighted, with SABİS's own value in their tooltip. Nothing is saved: the page shows
// your real grades again after a refresh, or with the reset button.
// Above the terms it also shows how far graduation is: the AKTS completed, the average and the
// courses still to pass. It follows the letters picked on the page.
// Letters already announced on Seçilen Dersler but not in the transcript yet can be put in with
// one button; for that the page is read once, and nothing from it is kept.

(() => {
  if (typeof chrome === 'undefined' || !chrome.i18n || !(chrome.storage && chrome.storage.local)) return;
  if (!/^\/Transkript\/?$/i.test(location.pathname)) return;
  const G = window.BetterSabisGrades;
  if (!G) return;

  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const fmt = (n, digits = 0) =>
    n.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 2) });

  window.BetterSabisSettings.load().then((settings) => {
    if (settings.transcript) start();
  }).catch(() => {});

  function start() {
    const terms = G.parseTranscript(document);
    if (!terms.length) return;

    const NOT_TAKEN = 'ALMADI';
    const editable = (c) => !c.excluded && c.akts > 0 && (G.countsInAverage(c.letter) || c.letter === NOT_TAKEN);
    const what = new Map(); // course -> letter picked here, while it differs from SABİS's
    const letterOf = (c) => what.get(c) ?? c.letter;
    const selects = [];

    for (const term of terms) {
      for (const c of term.courses) {
        if (!editable(c)) continue;
        const select = document.createElement('select');
        select.className = 'bettersabis-whatif form-control form-control-sm mx-auto';
        // Compact, so the row keeps the height of SABİS's plain letter.
        select.style.cssText = 'width: auto; height: auto; padding: 0 .25rem; font-size: inherit; line-height: inherit';
        select.setAttribute('aria-label', `${c.name} · ${t('transcriptLetterLabel')}`);
        const letters = [...G.LETTERS];
        if (!letters.includes(c.letter) && c.letter !== NOT_TAKEN) letters.push(c.letter); // GR, DZ
        for (const l of letters) select.append(new Option(l, l));
        select.append(new Option(NOT_TAKEN, NOT_TAKEN));
        select.value = c.letter;
        select.addEventListener('change', () => {
          if (select.value === c.letter) what.delete(c);
          else what.set(c, select.value);
          render();
        });
        c.cell.textContent = '';
        c.cell.append(select);
        selects.push({ c, select });
      }
    }
    if (!selects.length) return;

    // SABİS's own footer values, to restore and to compare with.
    const original = new Map();
    for (const term of terms) {
      for (const row of Object.values(term.footer)) {
        for (const cell of Object.values(row)) original.set(cell, cell.textContent.trim());
      }
    }
    const before = G.transcriptTotals(terms);
    const lastOverall = (totals) => [...totals].reverse().find((x) => x.overall.akts > 0)?.overall;

    // A bar above the terms: what this is and, once a letter is changed, the overall average
    // before → after with a button back to the real letters.
    const bar = document.createElement('div');
    bar.className = 'bettersabis-whatif-bar card card-custom mb-5';
    bar.innerHTML = `
      <div class="card-body py-4 d-flex align-items-center flex-wrap">
        <span class="bsw-label font-weight-bolder font-size-h6 mr-4"></span>
        <span class="bsw-help text-muted font-weight-bold mr-4"></span>
        <button type="button" class="bsw-announced btn btn-light-primary btn-sm font-weight-bold mr-4" style="display: none"></button>
        <span class="bsw-unmatched text-muted font-weight-bold mr-4" style="display: none"></span>
        <span class="bsw-changed ml-auto align-items-center" style="display: none">
          <span class="bsw-result font-weight-bolder font-size-h5 mr-4"></span>
          <button type="button" class="bsw-reset btn btn-primary btn-sm font-weight-bold"></button>
        </span>
      </div>`;
    const $ = (sel) => bar.querySelector(sel);
    $('.bsw-label').textContent = t('transcriptWhatIfLabel');
    $('.bsw-help').textContent = t('transcriptWhatIfHelp');
    const changed = $('.bsw-changed');
    const result = $('.bsw-result');
    const reset = $('.bsw-reset');
    reset.textContent = `↺ ${t('transcriptReset')}`;
    reset.addEventListener('click', () => {
      what.clear();
      for (const { c, select } of selects) select.value = c.letter;
      render();
    });
    // Letters announced on Seçilen Dersler that are not in the transcript yet.
    let announced = [];
    const announcedButton = $('.bsw-announced');
    announcedButton.addEventListener('click', () => {
      for (const { course, letter } of announced) {
        const { select } = selects.find((x) => x.c === course);
        if (![...select.options].some((o) => o.value === letter)) select.add(new Option(letter, letter)); // GR, DZ
        select.value = letter;
        what.set(course, letter);
      }
      render();
    });

    async function readAnnounced() {
      const res = await fetch('/Ders', { credentials: 'same-origin' });
      if (!res.ok) return;
      const cards = G.parseGradeCards(new DOMParser().parseFromString(await res.text(), 'text/html'));
      const { found, unmatched } = G.announcedLetters(terms, cards);
      announced = found.filter(({ course }) => selects.some((x) => x.c === course));
      announcedButton.textContent = t('transcriptAnnounced', announced.length);
      announcedButton.title = announced.map(({ course, letter }) => `${course.name}: ${letter}`).join('\n');
      if (unmatched.length) {
        const note = $('.bsw-unmatched');
        note.textContent = t('transcriptUnmatched', unmatched.length);
        note.title = `${t('transcriptUnmatchedTitle')}\n${unmatched.map((c) => `${c.name}: ${c.letter}`).join('\n')}`;
        note.style.display = '';
      }
      render();
    }

    const firstRow = terms[0].courses[0]?.cell.closest('.row');
    if (firstRow) firstRow.before(bar);

    // ---- Graduation ----

    const grad = document.createElement('div');
    grad.className = 'bettersabis-graduation card card-custom mb-5';
    grad.innerHTML = `
      <div class="card-body py-4">
        <div class="d-flex align-items-center flex-wrap">
          <span class="bsm-label font-weight-bolder font-size-h6 mr-4"></span>
          <span class="bsm-akts font-weight-bolder font-size-h5 mr-4"></span>
          <span class="bsm-average font-weight-bold mr-4"></span>
          <button type="button" class="bsm-toggle btn btn-light-primary btn-sm font-weight-bold ml-auto" aria-expanded="false"></button>
        </div>
        <div class="bsm-progress progress mt-3" style="height: 6px"><div class="progress-bar bg-success" role="progressbar"></div></div>
        <div class="bsm-list mt-4" style="display: none"></div>
      </div>`;
    const m = (sel) => grad.querySelector(sel);
    m('.bsm-label').textContent = t('gradLabel');
    m('.bsm-label').title = t('gradTitle');
    let listOpen = false;
    m('.bsm-toggle').addEventListener('click', () => { listOpen = !listOpen; renderGraduation(); });
    bar.after(grad);

    // One line per term: its name, then its courses. A failed course is red, with its letter.
    function courseLines(title, list, color) {
      if (!list.length) return [];
      const head = document.createElement('div');
      head.className = 'font-weight-bolder mt-3 mb-1';
      head.textContent = title;
      const lines = [...new Set(list.map((x) => x.term))].map((term) => {
        const line = document.createElement('div');
        line.className = 'mb-1';
        const name = document.createElement('span');
        name.className = 'text-muted font-weight-bold mr-3';
        name.textContent = term;
        line.append(name);
        for (const { course } of list.filter((x) => x.term === term)) {
          const label = document.createElement('span');
          label.className = `label label-inline label-light-${color} font-weight-bold mr-2 mb-1`;
          label.style.height = 'auto';
          const letter = color === 'danger' ? letterOf(course) : '';
          label.textContent = [course.name, letter, course.akts > 0 && `${fmt(course.akts)} AKTS`].filter(Boolean).join(' · ');
          line.append(label);
        }
        return line;
      });
      return [head, ...lines];
    }

    function renderGraduation() {
      const g = G.graduation(terms, letterOf);
      const editing = what.size > 0;
      m('.bsm-akts').textContent = g.required ? t('gradAkts', fmt(g.akts), fmt(g.required)) : t('gradAktsOnly', fmt(g.akts));
      m('.bsm-akts').classList.toggle('text-warning', editing);
      const low = g.average != null && g.average < G.GRADUATION_AVERAGE;
      m('.bsm-average').textContent = g.average == null ? '' : t('gradAverage', fmt(g.average, 2), fmt(G.GRADUATION_AVERAGE, 2));
      m('.bsm-average').classList.toggle('text-danger', low);
      m('.bsm-average').classList.toggle('text-muted', !low);
      m('.bsm-progress').style.display = g.required ? '' : 'none';
      if (g.required) m('.progress-bar').style.width = `${Math.min(100, (g.akts / g.required) * 100)}%`;

      const left = g.failed.length + g.notTaken.length;
      const toggle = m('.bsm-toggle');
      toggle.style.display = left ? '' : 'none';
      toggle.textContent = `${t('gradLeft', left)} ${listOpen ? '▴' : '▾'}`;
      toggle.setAttribute('aria-expanded', String(listOpen));
      const list = m('.bsm-list');
      list.style.display = listOpen && left ? '' : 'none';
      list.replaceChildren(...courseLines(t('gradFailed', g.failed.length), g.failed, 'danger'),
        ...courseLines(t('gradNotTaken', g.notTaken.length), g.notTaken, 'primary'));
    }

    function setCell(cell, text) {
      const was = original.get(cell);
      const changed = text !== was;
      cell.textContent = text;
      cell.classList.toggle('text-warning', changed);
      cell.classList.toggle('font-weight-bolder', changed);
      cell.title = changed ? t('transcriptWas', was) : '';
    }

    function render() {
      const editing = what.size > 0;
      for (const { c, select } of selects) {
        const changed = what.has(c);
        select.classList.toggle('border-warning', changed);
        select.classList.toggle('font-weight-bolder', changed);
      }

      const waiting = announced.some(({ course, letter }) => letterOf(course) !== letter);
      announcedButton.style.display = waiting ? '' : 'none';

      const after = G.transcriptTotals(terms, letterOf);
      terms.forEach((term, i) => {
        for (const key of ['term', 'overall']) {
          const cells = term.footer[key];
          if (!cells) continue;
          if (!editing) {
            for (const cell of Object.values(cells)) setCell(cell, original.get(cell));
            continue;
          }
          const x = after[i][key];
          setCell(cells.akts, fmt(x.akts));
          setCell(cells.weighted, fmt(x.weighted));
          setCell(cells.average, fmt(x.average, 2));
        }
      });

      renderGraduation();
      changed.style.display = editing ? 'flex' : 'none'; // not [hidden]: SABİS's d-* classes win over it
      if (editing) {
        const from = lastOverall(before);
        const to = lastOverall(after);
        result.textContent = t('transcriptOverall', from ? fmt(from.average, 2) : '–', to ? fmt(to.average, 2) : '–');
      }
    }

    render();
    readAnnounced().catch(() => {}); // SABİS unreachable: the letters can still be picked by hand
  }
})();
