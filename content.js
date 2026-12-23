// BetterSABIS — content script.
// Runs on obs.sabis.sakarya.edu.tr pages. It reads the "Ödevler" (homework) tables
// and the "Sınav Takvimi" (exam calendar), and saves them in this browser only
// (chrome.storage.local). Nothing is sent anywhere else.

(() => {
  const ORIGIN = 'https://obs.sabis.sakarya.edu.tr';

  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const lower = (s) => norm(s).toLocaleLowerCase('tr-TR');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // "18.12.2026 23:59:00" -> timestamp (ms), read as local (Turkey) time.
  function parseTrDate(text) {
    const m = norm(text).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return null;
    const [, d, mo, y, h = '23', mi = '59', s = '0'] = m;
    return new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
  }

  function grupIdFromPath(path) {
    const m = (path || '').match(/\/Ders\/Grup\/(\d+)/i);
    return m ? m[1] : null;
  }

  // Course group ids on the "Seçilen Dersler" page (/Ders). SABİS links a course either with a
  // plain link to /Ders/Grup/{id} or with a card that runs dersDetay(id, …) / grupDetay(id)
  // on click. dersDetay(0, …) opens a course without a group: there is no homework tab to read.
  function courseIds(doc) {
    const ids = [...doc.querySelectorAll('a[href]')].map((a) => grupIdFromPath(a.getAttribute('href')));
    for (const el of doc.querySelectorAll('[onclick]')) {
      const m = (el.getAttribute('onclick') || '').match(/\b(?:dersDetay|grupDetay)\(\s*(\d+)/);
      if (m) ids.push(m[1]);
    }
    return [...new Set(ids.filter((id) => id && id !== '0'))];
  }

  // Course code and name from the left card of a /Ders/Grup/{id} page.
  function parseCourseInfo(doc) {
    const aside = doc.querySelector('#kt_profile_aside') || doc;
    return {
      code: norm(aside.querySelector('.symbol-label')?.textContent),
      name: norm(aside.querySelector('.text-dark-75')?.textContent),
    };
  }

  // The SABİS card whose title is `title` (e.g. "Ödevler"), or null.
  function findCard(root, title) {
    for (const label of root.querySelectorAll('.card-label, .card-title, h3')) {
      if (lower(label.textContent) === title) return label.closest('.card') || root;
    }
    return null;
  }

  // Returns null if `root` does not contain the homework view,
  // [] if it does but there are no assignments, otherwise the list.
  function parseHomework(root, grupId) {
    const card = findCard(root, 'ödevler');
    if (!card) return null;

    const table = card.querySelector('table');
    if (!table) return [];

    const headers = [...table.querySelectorAll('thead th')].map((th) => lower(th.textContent));
    const col = (name, fallback) => {
      const i = headers.indexOf(name);
      return i >= 0 ? i : fallback;
    };
    const iName = col('ad', 0);
    const iStart = col('başlangıç tarihi', 1);
    const iEnd = col('bitiş tarihi', 2);

    const out = [];
    for (const tr of table.querySelectorAll('tbody tr')) {
      const tds = tr.querySelectorAll('td');
      if (tds.length <= iEnd) continue;
      const title = norm(tds[iName].textContent);
      const end = parseTrDate(tds[iEnd].textContent);
      if (!title || !end) continue;

      const link = tr.querySelector('a[href*="/Odev/Detay/"]');
      const url = link ? new URL(link.getAttribute('href'), ORIGIN).href : null;
      const m = url && url.match(/\/Odev\/Detay\/(\d+)\/(\d+)/i);
      const odevId = m ? m[2] : `${title}|${end}`;

      out.push({
        id: `${grupId}-${odevId}`,
        grupId: String(grupId),
        title,
        start: tds[iStart] ? parseTrDate(tds[iStart].textContent) : null,
        end,
        url,
      });
    }
    return out;
  }

  // A course's "Sınavlar" tab (POST /Sinav/Grup): online exams and quizzes (kısa sınav)
  // that teachers set up for the course, with a "Sınava Katıl" link to the exam site.
  // SABİS often leaves the date columns empty here; then the dates come from the exam
  // site (esinav.js). Returns null if `root` is not this tab, [] if it has no exams.
  function parseQuizzes(root, grupId) {
    const card = findCard(root, 'sınavlar');
    if (!card) return null;
    const table = card.querySelector('table');
    if (!table) return [];

    const headers = [...table.querySelectorAll('thead th, thead td')].map((th) => lower(th.textContent));
    const col = (name, fallback) => {
      const i = headers.indexOf(name);
      return i >= 0 ? i : fallback;
    };
    const iName = col('ad', 0);
    const iStart = col('başlangıç tarihi', -1);
    const iEnd = col('bitiş tarihi', -1);

    const out = [];
    for (const tr of table.querySelectorAll('tbody tr')) {
      const tds = tr.querySelectorAll('td');
      const title = norm(tds[iName]?.textContent);
      if (!title) continue;
      const join = [...tr.querySelectorAll('a[href]')].find((a) => lower(a.textContent).includes('katıl'));
      const href = join && join.getAttribute('href');
      out.push({
        key: window.BetterSabisQuiz.quizKey(title),
        grupId: String(grupId),
        title,
        start: iStart >= 0 && tds[iStart] ? parseTrDate(tds[iStart].textContent) : null,
        end: iEnd >= 0 && tds[iEnd] ? parseTrDate(tds[iEnd].textContent) : null,
        url: href && !/^javascript:/i.test(href) ? new URL(href, ORIGIN).href : null,
      });
    }
    return out;
  }

  // "ISE309 WEB PROGRAMLAMA" -> { code: 'ISE309', name: 'WEB PROGRAMLAMA' }
  function splitCourse(text) {
    const m = norm(text).match(/^([A-ZÇĞİÖŞÜ]{2,5}\d{3}[A-Z]?)\s+(.+)$/);
    return m ? { code: m[1], name: m[2] } : { code: '', name: norm(text) };
  }

  const DATE_ONLY = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;

  // Reads the "Sınav Takvimi" page (/Sinav/Takvim). Each exam is one row
  // (name, type, date, time, duration) followed by a row with its place and seat.
  // Returns null if `root` does not contain the exam calendar.
  function parseExams(root) {
    const card = findCard(root, 'sınav takvimi');
    if (!card) return null;

    const table = card.querySelector('table');
    if (!table) return [];

    const headRow = table.querySelector('thead tr');
    const headers = headRow ? [...headRow.querySelectorAll('th')].map((th) => lower(th.textContent)) : [];
    const col = (name, fallback) => {
      const i = headers.indexOf(name);
      return i >= 0 ? i : fallback;
    };
    const iName = col('ad', 0);
    const iType = col('çalışma tipi', 1);
    const iDate = col('sınav tarihi', 2);
    const iTime = col('sınav saati', 3);
    const iDur = col('süre', 4);

    const rows = [...table.querySelectorAll('tbody tr')];
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const tds = rows[i].querySelectorAll('td');
      if (tds.length <= iDate) continue;
      const dateText = norm(tds[iDate].textContent);
      if (!DATE_ONLY.test(dateText)) continue;

      const times = norm(tds[iTime]?.textContent).match(/\d{1,2}:\d{2}/g) || [];
      const start = parseTrDate(`${dateText} ${times[0] || '00:00'}`);
      let end = times[1] ? parseTrDate(`${dateText} ${times[1]}`) : null;
      const minutes = parseInt(norm(tds[iDur]?.textContent), 10);
      if (!end || end <= start) end = minutes > 0 ? start + minutes * 60000 : start;

      // The row after an exam holds its place: room code, seat number, place name.
      let room = '', seat = '', place = '';
      const next = rows[i + 1] && rows[i + 1].querySelectorAll('td');
      if (next && next.length >= 3 && !DATE_ONLY.test(norm(next[iDate]?.textContent))) {
        room = norm(next[0].textContent);
        seat = norm(next[1].textContent);
        place = norm(next[2].textContent);
        i++;
      }

      const { code, name } = splitCourse(tds[iName].textContent);
      const type = norm(tds[iType]?.textContent);
      out.push({
        id: `exam-${code || name}|${type}|${dateText}|${times[0] || ''}`,
        code,
        title: name,
        type,
        start,
        end,
        timeKnown: times.length > 0,
        room,
        seat,
        place,
      });
    }
    return out;
  }

  // Ders Programı: SABİS builds its calendar from a list of events in a script on the page,
  // one per class meeting with its real date, for the whole term:
  //   { title: 'ABC123 - ÖRNEK DERS', start: '2026-09-21T09:00:00', end: '2026-09-21T12:00:00',
  //     description: 'Derslik 1102 - KAMPÜS/FAKÜLTE/Derslik 1102' }
  // Reads that list from the page's HTML text. Returns null when the page has no such list.
  const QUOTED = String.raw`(['"])((?:\\.|(?!\1)[^\\])*)\1`;

  function scriptField(block, name) {
    const m = new RegExp(String.raw`\b${name}\s*:\s*${QUOTED}`).exec(block);
    return m ? m[2].replace(/\\(.)/g, '$1') : '';
  }

  function parseLocalIso(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null;
  }

  function parseSchedule(html) {
    const list = /\bevents\s*:\s*\[/g;
    if (!list.exec(html)) return null;
    const block = /\s*,?\s*(\{[^{}]*\})/y;
    block.lastIndex = list.lastIndex;
    const out = [];
    let m;
    while ((m = block.exec(html))) {
      const start = parseLocalIso(scriptField(m[1], 'start'));
      if (start == null) continue;
      const end = parseLocalIso(scriptField(m[1], 'end')) ?? start;
      const title = norm(scriptField(m[1], 'title'));
      const desc = norm(scriptField(m[1], 'description'));
      const t = /^(\S+)\s+-\s+(.+)$/.exec(title);
      const cut = desc.indexOf(' - ');
      out.push({
        id: `class|${t ? t[1] : title}|${start}`,
        code: t ? t[1] : '',
        title: t ? t[2] : title,
        start,
        end,
        room: cut >= 0 ? desc.slice(0, cut) : desc,
        place: cut >= 0 ? desc.slice(cut + 3) : '',
      });
    }
    return out;
  }

  // Exposed for testing outside the extension.
  const api = {
    parseTrDate, parseCourseInfo, parseHomework, parseExams, parseSchedule, parseQuizzes, splitCourse, grupIdFromPath, courseIds,
  };
  if (typeof window !== 'undefined') window.__sabisDeadlines = api;

  const inExtension = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  if (!inExtension) return;

  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const Settings = window.BetterSabisSettings;
  let on = { ...Settings.DEFAULTS }; // which features are on, read when the page opens

  // results: [{ grupId, code, name, assignments: [...] }]
  async function saveCourses(results, fullSync) {
    const s = await chrome.storage.local.get(['assignments', 'courses']);
    const assignments = s.assignments || {};
    const courses = s.courses || {};
    const now = Date.now();

    for (const r of results) {
      for (const [id, a] of Object.entries(assignments)) {
        if (a.grupId === r.grupId) delete assignments[id];
      }
      const prev = courses[r.grupId] || {};
      const course = { code: r.code || prev.code || '', name: r.name || prev.name || '', updated: now };
      courses[r.grupId] = course;
      for (const a of r.assignments) {
        assignments[a.id] = { ...a, code: course.code, courseName: course.name };
      }
    }

    const update = { assignments, courses };
    if (fullSync) update.lastSync = now;
    await chrome.storage.local.set(update);
  }

  // The courses of the current term, from the last full sync. Homework and quizzes of any
  // other course (an old term you looked at with the year picker) are removed.
  async function saveTermCourses(ids) {
    const keep = new Set(ids.map(String));
    const s = await chrome.storage.local.get(['assignments', 'quizzes']);
    const assignments = s.assignments || {};
    const quizzes = s.quizzes || {};
    for (const [id, a] of Object.entries(assignments)) if (!keep.has(String(a.grupId))) delete assignments[id];
    for (const [key, q] of Object.entries(quizzes)) if (!keep.has(String(q.grupId))) delete quizzes[key];
    await chrome.storage.local.set({ termCourses: [...keep], assignments, quizzes });
  }

  // Is this course in the current term? Before the first full sync every course counts.
  async function inCurrentTerm(grupId) {
    const { termCourses } = await chrome.storage.local.get('termCourses');
    return !Array.isArray(termCourses) || termCourses.includes(String(grupId));
  }

  // results: [{ grupId, quizzes: [...] }]. Replaces the quizzes of those courses.
  // `quizzesSynced` remembers which courses were read before, so the background only
  // announces quizzes that are new in a course it already knew.
  async function saveQuizzes(results) {
    const s = await chrome.storage.local.get(['quizzes', 'quizzesSynced']);
    const quizzes = s.quizzes || {};
    const synced = { ...(s.quizzesSynced || {}) };
    for (const r of results) {
      for (const [key, q] of Object.entries(quizzes)) if (q.grupId === r.grupId) delete quizzes[key];
      for (const q of r.quizzes) quizzes[q.key] = q;
      synced[r.grupId] = Date.now();
    }
    await chrome.storage.local.set({ quizzes, quizzesSynced: synced });
  }

  async function saveSchedule(list) {
    await chrome.storage.local.set({ schedule: list, scheduleUpdated: Date.now() });
  }

  // The exam calendar always lists every exam, so it replaces the saved list.
  async function saveExams(list) {
    const exams = {};
    for (const e of list) exams[e.id] = e;
    await chrome.storage.local.set({ exams, examsUpdated: Date.now() });
  }

  // 1) Passive: when you open a course's Ödevler tab, save what is shown.
  async function watchCoursePage() {
    const grupId = grupIdFromPath(location.pathname);
    const container = document.getElementById('icerik');
    if (!grupId || !container) return;
    // A course from another term (opened from the year picker on Seçilen Dersler): don't save it.
    if (!(await inCurrentTerm(grupId))) return;

    let lastSig = '';
    let lastQuizSig = '';
    const check = () => {
      const quizzes = on.quizzes ? parseQuizzes(container, grupId) : null;
      if (quizzes !== null && JSON.stringify(quizzes) !== lastQuizSig) {
        lastQuizSig = JSON.stringify(quizzes);
        saveQuizzes([{ grupId, quizzes }]).catch(() => {});
      }
      const list = parseHomework(container, grupId);
      if (list === null) return;
      const sig = JSON.stringify(list);
      if (sig === lastSig) return;
      lastSig = sig;
      const { code, name } = parseCourseInfo(document);
      saveCourses([{ grupId, code, name, assignments: list }], false).catch(() => {});
    };
    check();
    new MutationObserver(check).observe(container, { childList: true, subtree: true });
  }

  // ...and when you open the Sınav Takvimi page, save the exams.
  // ...and when you open Ders Programı, save the class schedule.
  function watchProgramPage() {
    if (!/^\/Program/i.test(location.pathname)) return;
    const list = parseSchedule(document.documentElement.innerHTML);
    if (list) saveSchedule(list).catch(() => {});
  }

  function watchExamPage() {
    if (!/^\/Sinav\/Takvim/i.test(location.pathname)) return;
    const list = parseExams(document);
    if (list) saveExams(list).catch(() => {});
  }

  // 2) Sync button: go through every course on "Seçilen Dersler" and read its homework,
  //    the same way the SABİS page itself loads the Ödevler tab, then read the exam calendar.
  const tokenFrom = (doc) => doc.querySelector('input[name="__RequestVerificationToken"]')?.value || null;

  async function getDoc(path) {
    const res = await fetch(path, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`SABİS answered ${res.status} for ${path}`);
    return new DOMParser().parseFromString(await res.text(), 'text/html');
  }

  async function syncAll() {
    const { quizzes: readQuizzes } = await Settings.load();
    let listDoc;
    try {
      listDoc = await getDoc('/Ders');
    } catch (e) {
      throw new Error(t('errorUnreachable'));
    }

    const ids = courseIds(listDoc);
    if (!ids.length) {
      throw new Error(
        tokenFrom(listDoc) ? t('errorNoCourses') : t('errorNotLoggedIn')
      );
    }

    const results = [];
    const quizResults = [];
    let failed = 0;
    for (const grupId of ids) {
      try {
        const page = await getDoc(`/Ders/Grup/${grupId}`);
        const token = tokenFrom(page) || tokenFrom(listDoc) || tokenFrom(document);
        const headers = {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (token) headers.RequestVerificationToken = token;
        // A course page tab, loaded the same way the SABİS page loads it.
        const loadTab = async (path) => {
          const res = await fetch(path, {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: new URLSearchParams({ dersGrupId: grupId }),
          });
          if (!res.ok) throw new Error(String(res.status));
          return new DOMParser().parseFromString(await res.text(), 'text/html');
        };

        const list = parseHomework(await loadTab('/Odev/Grup'), grupId);
        if (list === null) throw new Error('no homework view');
        const { code, name } = parseCourseInfo(page);
        results.push({ grupId, code, name, assignments: list });

        // Quizzes are a bonus: if this tab can't be read, the course still counts.
        if (readQuizzes) try {
          await sleep(150);
          const quizzes = parseQuizzes(await loadTab('/Sinav/Grup'), grupId);
          if (quizzes !== null) quizResults.push({ grupId, quizzes });
        } catch {
          // keep this course's quizzes from last time
        }
      } catch (e) {
        failed++;
      }
      await sleep(250); // be gentle with the SABİS server
    }

    let exams = null;
    try {
      exams = parseExams(await getDoc('/Sinav/Takvim'));
    } catch (e) {
      exams = null;
    }

    if (!results.length && exams === null) throw new Error(t('errorNoHomework'));
    if (quizResults.length) await saveQuizzes(quizResults);
    if (results.length) await saveCourses(results, true);
    if (results.length) await saveTermCourses(ids);
    if (exams !== null) await saveExams(exams);

    // The class schedule is a bonus: if it can't be read, the sync still counts.
    try {
      const res = await fetch('/Program', { credentials: 'same-origin' });
      const schedule = res.ok ? parseSchedule(await res.text()) : null;
      if (schedule) await saveSchedule(schedule);
    } catch {
      // keep the schedule saved last time
    }
    return {
      courses: results.length,
      assignments: results.reduce((n, r) => n + r.assignments.length, 0),
      failed,
      exams: exams === null ? null : exams.length,
    };
  }

  // 3) "Ödevler ve Sınavlar" in SABİS's left menu, right under Sınav Takvimi. It opens a
  //    full page inside SABİS (page-view.js; the address ends in #bettersabis).
  //    It is drawn in a shadow root, so SABİS's styles and ours never mix.
  const PAGE_HASH = '#bettersabis';
  let pageShown = false;

  function addMenuItem() {
    if (document.getElementById('bettersabis-menu')) return;
    const examLink = document.querySelector('#kt_aside_menu a.menu-link[href$="/Sinav/Takvim"]');
    const after = examLink && examLink.closest('li.menu-item');
    const nav = after ? after.parentElement : document.querySelector('#kt_aside_menu .menu-nav');
    if (!nav) return;

    const li = document.createElement('li');
    li.className = 'menu-item';
    li.id = 'bettersabis-menu';
    li.innerHTML =
      `<a href="/${PAGE_HASH}" class="menu-link">` +
      '<i class="menu-icon flaticon2-layers"></i><span class="menu-text"></span>' +
      '<span class="menu-label" hidden><span class="label label-rounded label-danger"></span></span></a>';
    li.querySelector('.menu-text').textContent = t('menuTitle');
    li.querySelector('a').addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // new tab: let the link work
      e.preventDefault();
      if (location.hash !== PAGE_HASH) location.hash = PAGE_HASH;
      else showPage();
    });
    if (after) after.after(li);
    else nav.append(li);
    updateMenuBadge();
  }

  // The small number next to the menu item: open items due within 3 days, like the toolbar badge.
  async function updateMenuBadge() {
    const label = document.querySelector('#bettersabis-menu .menu-label');
    if (!label) return;
    const n = BetterSabisList.countDueSoon(await BetterSabisList.readState(), 3);
    label.hidden = n === 0;
    label.firstElementChild.textContent = String(n);
    label.title = t('menuBadgeTitle', n);
  }

  function showPage() {
    if (pageShown) return;
    if (!(chrome.runtime && chrome.runtime.id)) {
      location.reload(); // the extension was updated: the reloaded page runs the new copy
      return;
    }
    const area =
      document.querySelector('#kt_content > .d-flex > .container-fluid') ||
      document.getElementById('kt_content');
    if (!area) return;
    pageShown = true;

    document.querySelectorAll('#kt_aside_menu .menu-item-active').forEach((li) => li.classList.remove('menu-item-active'));
    document.getElementById('bettersabis-menu')?.classList.add('menu-item-active');
    document.title = `${t('menuTitle')} | SABİS`;

    const host = document.createElement('div');
    host.id = 'bettersabis-page';
    host.style.visibility = 'hidden'; // until our stylesheet has loaded
    const root = host.attachShadow({ mode: 'open' });
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = chrome.runtime.getURL('page-view.css');
    css.onload = css.onerror = () => { host.style.visibility = ''; };
    root.append(css);
    area.replaceChildren(host);

    BetterSabisPage.mount(root, {
      open: (url) => { location.href = url; },
      sync: syncAll,
    });
  }

  function watchMenuPage() {
    addMenuItem();
    if (location.hash === PAGE_HASH) showPage();
    window.addEventListener('hashchange', () => {
      if (location.hash === PAGE_HASH) showPage();
      else if (pageShown) location.reload(); // back to the SABİS page that was there
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.assignments || changes.exams || changes.done || changes.quizzes || changes.quizDates || changes.tasks)) updateMenuBadge();
    });
  }

  // 4) Automatic sync, so new homework shows up without pressing Güncelle. It runs when a
  //    SABİS page opens, and the background asks again every 15 minutes while a SABİS tab
  //    stays open. At most once every 3 hours; after a failed try (for example when logged
  //    out) it waits 10 minutes. The time of the try is saved first, so other tabs skip it.
  const AUTO_SYNC_EVERY = 3 * 60 * 60 * 1000;
  const AUTO_SYNC_RETRY = 10 * 60 * 1000;

  async function maybeAutoSync() {
    // A tab left open while the extension was reloaded has lost its link to Chrome: then
    // every chrome.* call fails, and the new copy of the extension takes over after a reload.
    if (!(chrome.runtime && chrome.runtime.id)) return;
    try {
      if (!(await Settings.load()).autoSync) return;
      const { lastSync = 0, autoSyncTried = 0 } = await chrome.storage.local.get(['lastSync', 'autoSyncTried']);
      const now = Date.now();
      if (now - lastSync < AUTO_SYNC_EVERY || now - autoSyncTried < AUTO_SYNC_RETRY) return;
      await chrome.storage.local.set({ autoSyncTried: now });
      await syncAll();
    } catch {
      // Not logged in, SABİS unreachable, or the extension was reloaded: try again later.
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'sabis-auto-sync') {
      maybeAutoSync();
      return;
    }
    if (msg && msg.type === 'sabis-sync') {
      syncAll().then(
        (r) => sendResponse({ ok: true, ...r }),
        (e) => sendResponse({ ok: false, error: e.message })
      );
      return true; // keep the channel open for the async answer
    }
  });

  Settings.load().then((settings) => {
    on = settings;
    watchCoursePage().catch(() => {});
    watchExamPage();
    watchProgramPage();
    if (on.menuPage) watchMenuPage();
    setTimeout(maybeAutoSync, 2000); // let the SABİS page finish loading first
  }).catch(() => {});
})();
