// SABİS Deadlines — content script.
// Runs on obs.sabis.sakarya.edu.tr pages. It reads the "Ödevler" (homework) table
// and saves the assignments in this browser only (chrome.storage.local).
// Nothing is sent anywhere else.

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

  // Course code and name from the left card of a /Ders/Grup/{id} page.
  function parseCourseInfo(doc) {
    const aside = doc.querySelector('#kt_profile_aside') || doc;
    return {
      code: norm(aside.querySelector('.symbol-label')?.textContent),
      name: norm(aside.querySelector('.text-dark-75')?.textContent),
    };
  }

  // Returns null if `root` does not contain the homework view,
  // [] if it does but there are no assignments, otherwise the list.
  function parseHomework(root, grupId) {
    let card = null;
    for (const label of root.querySelectorAll('.card-label, .card-title, h3')) {
      if (lower(label.textContent) === 'ödevler') {
        card = label.closest('.card') || root;
        break;
      }
    }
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

  // Exposed for testing outside the extension.
  const api = { parseTrDate, parseCourseInfo, parseHomework, grupIdFromPath };
  if (typeof window !== 'undefined') window.__sabisDeadlines = api;

  const inExtension = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  if (!inExtension) return;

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

  // 1) Passive: when you open a course's Ödevler tab, save what is shown.
  function watchCoursePage() {
    const grupId = grupIdFromPath(location.pathname);
    const container = document.getElementById('icerik');
    if (!grupId || !container) return;

    let lastSig = '';
    const check = () => {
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

  // 2) Sync button: go through every course on "Seçilen Dersler" and read its homework,
  //    the same way the SABİS page itself loads the Ödevler tab.
  const tokenFrom = (doc) => doc.querySelector('input[name="__RequestVerificationToken"]')?.value || null;

  async function getDoc(path) {
    const res = await fetch(path, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`SABİS answered ${res.status} for ${path}`);
    return new DOMParser().parseFromString(await res.text(), 'text/html');
  }

  async function syncAll() {
    let listDoc;
    try {
      listDoc = await getDoc('/Ders');
    } catch (e) {
      throw new Error('Could not reach SABİS. Are you logged in?');
    }

    const ids = [
      ...new Set(
        [...listDoc.querySelectorAll('a[href]')]
          .map((a) => grupIdFromPath(a.getAttribute('href')))
          .filter(Boolean)
      ),
    ];
    if (!ids.length) {
      throw new Error(
        tokenFrom(listDoc)
          ? 'No courses found on the "Seçilen Dersler" page.'
          : 'Not logged in to SABİS. Log in and try again.'
      );
    }

    const results = [];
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

        const res = await fetch('/Odev/Grup', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: new URLSearchParams({ dersGrupId: grupId }),
        });
        if (!res.ok) throw new Error(String(res.status));

        const frag = new DOMParser().parseFromString(await res.text(), 'text/html');
        const list = parseHomework(frag, grupId);
        if (list === null) throw new Error('no homework view');

        const { code, name } = parseCourseInfo(page);
        results.push({ grupId, code, name, assignments: list });
      } catch (e) {
        failed++;
      }
      await sleep(250); // be gentle with the SABİS server
    }

    if (!results.length) throw new Error('Could not read homework from any course.');
    await saveCourses(results, true);
    return {
      courses: results.length,
      assignments: results.reduce((n, r) => n + r.assignments.length, 0),
      failed,
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'sabis-sync') {
      syncAll().then(
        (r) => sendResponse({ ok: true, ...r }),
        (e) => sendResponse({ ok: false, error: e.message })
      );
      return true; // keep the channel open for the async answer
    }
  });

  watchCoursePage();
})();
