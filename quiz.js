// BetterSABIS — quizzes (kısa sınav), shared by the SABİS pages, the exam site, the popup
// and the background worker.
//
// A quiz is known from two places:
//   - a course's "Sınavlar" tab on obs.sabis (content.js): its name and course, saved
//     in `quizzes` by quiz key;
//   - the exam site esinav.sabis (esinav.js), only on pages the user opens: its start
//     and end time, saved in `quizDates` by quiz key.
// SABİS often leaves the dates empty in the course tab, so the two are joined here.

(function (root) {
  // The same quiz is written "ING 351 İNGİLİZCE III 2. Kısa Sınav" in one place and
  // "ING351 İNGİLİZCE III 2. Kısa Sınav" in another: compare letters and digits only.
  function quizKey(title) {
    return String(title || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, '');
  }

  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  // "ING 351 İNGİLİZCE III 2. Kısa Sınav" -> { code: 'ING351', name: 'İNGİLİZCE III 2. Kısa Sınav' }
  function splitQuizTitle(title) {
    const m = norm(title).match(/^([A-ZÇĞİÖŞÜ]{2,5})\s?(\d{3}[A-Z]?)\s+(.+)$/);
    return m ? { code: m[1] + m[2], name: m[3] } : { code: '', name: norm(title) };
  }

  // "23.10.2026 21:00" -> timestamp in local (Turkey) time, or null.
  function parseDateTime(text) {
    const m = norm(text).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    const [, d, mo, y, h, mi, s = '0'] = m;
    return new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
  }

  // The quizzes to show: course quizzes with their dates filled in from the exam site.
  // A quiz may match a date by its name or by its "Sınava Katıl" link.
  function joinQuizzes(quizzes, dates) {
    const byUrl = new Map();
    for (const d of Object.values(dates || {})) if (d.url) byUrl.set(d.url, d);
    return Object.values(quizzes || {}).map((q) => {
      const d = (dates || {})[q.key] || (q.url && byUrl.get(q.url)) || {};
      const { code, name } = splitQuizTitle(q.title);
      return {
        key: q.key,
        id: `quiz|${q.key}`,
        grupId: q.grupId,
        title: q.title,
        code,
        name,
        start: q.start || d.start || null,
        end: q.end || d.end || null,
        url: q.url || d.url || null,
      };
    });
  }

  // The moment that counts for a quiz: its start, or its end once it has started
  // (a quiz stays open until its end time).
  function quizAt(q, now = Date.now()) {
    if (!q.start) return q.end || null;
    return q.start > now || !q.end ? q.start : q.end;
  }

  root.BetterSabisQuiz = { quizKey, splitQuizTitle, parseDateTime, joinQuizzes, quizAt };
})(typeof window !== 'undefined' ? window : self);
