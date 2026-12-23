// BetterSABIS — "what if" letters on the Transkript page (/Transkript).
// Each counted letter (and each course not taken yet) becomes a list: pick another letter and
// every term's Dönem Sonu and Genel rows are worked out again, as SABİS does. Changed values
// are highlighted, with SABİS's own value in their tooltip. Nothing is saved: the page shows
// your real grades again after a refresh, or with the reset button.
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
