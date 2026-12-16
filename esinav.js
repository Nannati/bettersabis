// BetterSABIS — exam site (esinav.sabis.sakarya.edu.tr).
// Only reads the pages you open yourself, and never clicks anything here:
//   - a quiz's info page (after "Sınava Katıl"): its start and end time;
//   - the "Sınav Listesi" page: the start and end time of every quiz.
// The dates are saved in this browser only (chrome.storage.local, `quizDates`).

(() => {
  const Q = window.BetterSabisQuiz;
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const DATE = String.raw`\d{1,2}\.\d{1,2}\.\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?`;

  // The value after a label such as "Sınav Başlangıç Tarihi:" in the page text.
  const after = (text, label, value) => {
    const m = text.match(new RegExp(`${label}\\s*:?\\s*(${value})`, 'i'));
    return m ? m[1] : null;
  };

  // A quiz's info page. The page is read by its visible labels, so small changes in its
  // HTML don't matter. Returns null if this is not a quiz info page.
  function parseQuizPage(doc, url) {
    const text = norm(doc.body ? doc.body.textContent : doc.textContent);
    const start = Q.parseDateTime(after(text, 'S[ıi]nav Ba[şs]lang[ıi][çc] Tarihi', DATE));
    const end = Q.parseDateTime(after(text, 'S[ıi]nav Biti[şs] Tarihi', DATE));
    if (!start && !end) return null;

    // The title is the first heading that is not one of the page's section titles.
    let title = '';
    for (const h of doc.querySelectorAll('.card-title, .card-label, .card-header, h1, h2, h3, h4, h5')) {
      const s = norm(h.textContent);
      if (s && !/kural|ilke|s[ıi]nav listesi|[çÇ]evrimi[çÇ]i/i.test(s)) { title = s; break; }
    }
    if (!title) return null;
    const minutes = after(text, 'S[ıi]nav S[üu]resi', String.raw`\d+`);
    return { key: Q.quizKey(title), title, start, end, minutes: minutes ? +minutes : null, url: url || null };
  }

  // The "Sınav Listesi" page: one row per quiz, with its name and "start - end".
  function parseQuizList(doc) {
    const out = [];
    for (const tr of doc.querySelectorAll('tr')) {
      const cells = tr.querySelectorAll('td');
      if (cells.length < 2) continue;
      const title = norm(cells[0].textContent);
      for (const td of cells) {
        const dates = norm(td.textContent).match(new RegExp(DATE, 'g'));
        if (!title || !dates || dates.length < 2) continue;
        out.push({ key: Q.quizKey(title), title, start: Q.parseDateTime(dates[0]), end: Q.parseDateTime(dates[1]), url: null });
        break;
      }
    }
    return out;
  }

  // Outside the extension (tests), only expose the parsers.
  if (!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id)) {
    window.__sabisEsinav = { parseQuizPage, parseQuizList };
    return;
  }

  async function saveDates(list) {
    if (!list.length) return;
    const { quizDates = {} } = await chrome.storage.local.get('quizDates');
    const now = Date.now();
    for (const q of list) {
      const prev = quizDates[q.key] || {};
      quizDates[q.key] = { ...prev, ...q, url: q.url || prev.url || null, seen: now };
    }
    await chrome.storage.local.set({ quizDates });
  }

  let lastSig = '';
  let observer = null;
  const check = () => {
    if (!(chrome.runtime && chrome.runtime.id)) { observer.disconnect(); return; }
    const one = parseQuizPage(document, location.href);
    const list = one ? [one] : parseQuizList(document);
    const sig = JSON.stringify(list);
    if (!list.length || sig === lastSig) return;
    lastSig = sig;
    saveDates(list).catch(() => {});
  };
  // Only while quizzes are on in the settings.
  window.BetterSabisSettings.load().then((settings) => {
    if (!settings.quizzes) return;
    observer = new MutationObserver(check);
    check();
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 30e3); // the page is complete by then
  }).catch(() => {});
})();
