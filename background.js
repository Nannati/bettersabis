// BetterSABIS — background service worker.
// Keeps the toolbar badge up to date, shows a reminder 24 hours before a homework
// deadline, an exam or an own task, tells you about new homework, and asks an open SABİS tab to
// sync now and then.

importScripts('quiz.js', 'settings.js', 'tasks.js');

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const DAY = 24 * 60 * 60 * 1000;
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

const formatWhen = (ts) => new Date(ts).toLocaleString(t('dateLocale'), {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
});

// Homework, exams, quizzes and own tasks as one list of upcoming events; `at` is the
// deadline, the exam start, the quiz start (its end while it is open), or the task's time.
// `lead` is how long before that the reminder comes, when it isn't 24 hours. A task moved to
// another time (`set`) is reminded again.
function upcoming(assignments, exams, done, now, quizzes = [], tasks = {}) {
  const hw = Object.values(assignments)
    .filter((a) => !done[a.id] && a.end > now)
    .map((a) => ({
      id: a.id,
      at: a.end,
      title: t('notifyTitle', a.title),
      message: `${a.code ? a.code + ' · ' : ''}${a.courseName || ''}\n${t('notifyDeadline', formatWhen(a.end))}`,
      url: a.url || `${SABIS}/Ders`,
    }));
  const ex = Object.values(exams)
    .filter((e) => e.start > now)
    .map((e) => ({
      id: e.id,
      at: e.start,
      title: t('notifyExamTitle', e.title),
      message: [
        `${e.code ? e.code + ' · ' : ''}${e.type || ''}`,
        t('notifyExamWhen', formatWhen(e.start)) + (e.seat ? ` · ${t('seat', e.seat)}` : ''),
      ].join('\n'),
      url: `${SABIS}/Sinav/Takvim`,
    }));
  const qz = quizzes
    .filter((q) => (q.end || q.start) > now && q.start)
    .map((q) => ({
      id: q.id,
      at: BetterSabisQuiz.quizAt(q, now),
      title: t('notifyQuizTitle', q.name),
      message: [q.code, t('notifyQuizWhen', formatWhen(q.start), formatWhen(q.end || q.start))].filter(Boolean).join('\n'),
      url: q.url || `${SABIS}/Ders`,
    }));
  const own = Object.values(tasks)
    .filter((x) => !done[x.id] && x.at > now)
    .map((x) => {
      const lead = BetterSabisTasks.reminderLead(x);
      return {
        id: x.id,
        at: x.at,
        lead,
        set: x.set,
        title: t(lead === BetterSabisTasks.HOUR ? 'notifyTaskHourTitle' : 'notifyTitle', x.title),
        message: `${t('taskTag')} · ${formatWhen(x.at)}`,
      };
    });
  return [...hw, ...ex, ...qz, ...own];
}

async function readQuizzes() {
  const s = await chrome.storage.local.get(['quizzes', 'quizDates']);
  return BetterSabisQuiz.joinQuizzes(s.quizzes, s.quizDates);
}

async function refresh() {
  const on = await BetterSabisSettings.load();
  const s = await chrome.storage.local.get(['assignments', 'exams', 'done', 'notified', 'tasks']);
  const assignments = s.assignments || {};
  const exams = s.exams || {};
  const tasks = s.tasks || {};
  const notified = s.notified || {};
  const now = Date.now();
  const quizzes = on.quizzes ? await readQuizzes() : [];
  const quizIds = new Set(quizzes.map((q) => q.id));

  const open = upcoming(assignments, exams, s.done || {}, now, quizzes, tasks);
  const soon = open.filter((it) => it.at - now < 3 * DAY);

  await chrome.action.setBadgeText({ text: on.badge && soon.length ? String(soon.length) : '' });
  await chrome.action.setBadgeBackgroundColor({
    color: soon.some((it) => it.at - now < DAY) ? '#F64E60' : '#FFA800',
  });

  let changed = false;
  for (const it of open) {
    if (it.at - now < (it.lead ?? DAY) && !(notified[it.id] > (it.set || 0))) {
      // With reminders off it still counts as reminded, so turning them on later stays quiet.
      if (on.reminders) {
        chrome.notifications.create(it.id, {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: it.title,
          message: it.message,
          priority: 2,
        });
      }
      notified[it.id] = now;
      changed = true;
    }
  }
  for (const id of Object.keys(notified)) {
    if (!assignments[id] && !exams[id] && !quizIds.has(id) && !tasks[id]) {
      delete notified[id];
      changed = true;
    }
  }
  if (changed) await chrome.storage.local.set({ notified });
}

// New homework: after a sync, compare the saved homework with what was there before.
// Only courses that were already known count, so the very first sync stays quiet.
function notifyNewHomework(change, coursesChange, alerts = true) {
  const before = change.oldValue || {};
  const after = change.newValue || {};
  const known = (coursesChange && coursesChange.oldValue) || {};
  const now = Date.now();
  const fresh = Object.values(after).filter(
    (a) => !before[a.id] && known[a.grupId] && a.end > now
  );
  if (!fresh.length) return;
  logChanges(fresh.map((a) => ({
    kind: 'new-hw', id: a.id, title: a.title, code: a.code, course: a.courseName, when: a.end, at: now,
  })));
  if (!alerts) return;

  if (fresh.length > 3) {
    chrome.notifications.create('new|many', {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: t('notifyNewManyTitle', fresh.length),
      message: fresh.map((a) => `${a.code ? a.code + ' · ' : ''}${a.title}`).join('\n'),
      priority: 1,
    });
    return;
  }
  for (const a of fresh) {
    chrome.notifications.create(`new|${a.id}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: t('notifyNewTitle', a.title),
      message: `${a.code ? a.code + ' · ' : ''}${a.courseName || ''}\n${t('notifyDeadline', formatWhen(a.end))}`,
      priority: 1,
    });
  }
}

// What changed recently, for the "Son değişiklikler" list on the SABİS page and the
// "Yeni" / "Yer değişti" / "Saat değişti" tags. Kept for 30 days, newest first.
async function logChanges(entries) {
  if (!entries.length) return;
  const { changes = [] } = await chrome.storage.local.get('changes');
  const now = Date.now();
  const kept = [...entries, ...changes].filter((c) => now - c.at < 30 * DAY).slice(0, 50);
  await chrome.storage.local.set({ changes: kept });
}

// Exams: the calendar is read as a whole, so compare it with the previous one. An exam is
// the same exam when its course, name and type match; then its date, time or place may
// have changed. The first time the calendar is read there is nothing to compare with.
const examKey = (e) => `${e.code}|${e.title}|${e.type}`;
const examPlace = (e) =>
  [(e.place || '').split('/').pop() || e.room, e.seat && t('seat', e.seat)].filter(Boolean).join(' · ');

function notifyExamChanges(change, alerts = true) {
  if (!change.oldValue) return;
  const notify = alerts ? notifyNow : () => {};
  const before = new Map(Object.values(change.oldValue).map((e) => [examKey(e), e]));
  const now = Date.now();
  const log = [];
  for (const e of Object.values(change.newValue || {})) {
    if (e.start < now) continue;
    const old = before.get(examKey(e));
    const base = { id: e.id, title: e.title, code: e.code, type: e.type, at: now };
    if (!old) {
      log.push({ ...base, kind: 'new-exam', to: examPlace(e), when: e.start });
      notify(`chg|${e.id}|new`, t('notifyNewExamTitle', e.title),
        `${e.type || ''}\n${t('notifyExamWhen', formatWhen(e.start))}`);
      continue;
    }
    if (old.start !== e.start) {
      log.push({ ...base, kind: 'exam-time', from: old.start, to: e.start });
      notify(`chg|${e.id}|time`, t('notifyExamTimeTitle', e.title),
        `${formatWhen(old.start)} → ${formatWhen(e.start)}`);
    }
    if (examPlace(old) !== examPlace(e)) {
      log.push({ ...base, kind: 'exam-place', from: examPlace(old), to: examPlace(e) });
      notify(`chg|${e.id}|place`, t('notifyExamPlaceTitle', e.title), `${examPlace(old)} → ${examPlace(e)}`);
    }
  }
  logChanges(log);
}

// New quizzes: only in courses whose quizzes were read before, so the first sync stays quiet.
// A quiz that is known to be over is not announced.
function notifyNewQuizzes(change, syncedChange, alerts = true) {
  const before = change.oldValue || {};
  const known = (syncedChange && syncedChange.oldValue) || {};
  const now = Date.now();
  const fresh = Object.values(change.newValue || {})
    .filter((q) => !before[q.key] && known[q.grupId] && !(q.end && q.end < now));
  if (!fresh.length) return;
  logChanges(fresh.map((q) => {
    const { code } = BetterSabisQuiz.splitQuizTitle(q.title);
    return { kind: 'new-quiz', id: `quiz|${q.key}`, title: q.title, code, when: q.start, at: now };
  }));
  if (!alerts) return;
  for (const q of fresh.slice(0, 3)) {
    notifyNow(`quiz|${q.key}`, t('notifyNewQuizTitle', q.title), t('notifyNewQuizText'));
  }
}

function notifyNow(id, title, message) {
  chrome.notifications.create(id, { type: 'basic', iconUrl: 'icons/icon128.png', title, message, priority: 1 });
}

// Auto sync: the content script in an open SABİS tab does the work (it decides itself
// whether the last sync is old enough), because only there is the user logged in.
async function askForAutoSync() {
  const tabs = await chrome.tabs.query({ url: `${SABIS}/*` });
  if (tabs.length) chrome.tabs.sendMessage(tabs[0].id, { type: 'sabis-auto-sync' }).catch(() => {});
}

function ensureAlarm() {
  chrome.alarms.get('tick', (a) => {
    if (!a) chrome.alarms.create('tick', { periodInMinutes: 15 });
  });
}

chrome.runtime.onInstalled.addListener(() => { ensureAlarm(); refresh(); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm(); refresh(); });
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name !== 'tick') return;
  refresh();
  askForAutoSync();
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  const on = await BetterSabisSettings.load();
  if (changes.assignments) notifyNewHomework(changes.assignments, changes.courses, on.alerts);
  if (changes.exams) notifyExamChanges(changes.exams, on.alerts);
  if (changes.quizzes) notifyNewQuizzes(changes.quizzes, changes.quizzesSynced, on.alerts);
  if (changes.settings) {
    // Quizzes turned off: forget the ones read so far, so they leave every list.
    const was = (changes.settings.oldValue || {}).quizzes !== false;
    if (was && !on.quizzes) chrome.storage.local.remove(['quizzes', 'quizDates', 'quizzesSynced']);
  }
  if (changes.assignments || changes.exams || changes.done || changes.quizzes || changes.quizDates || changes.settings || changes.tasks) refresh();
});

chrome.notifications.onClicked.addListener(async (id) => {
  const { assignments = {} } = await chrome.storage.local.get('assignments');
  const key = id.replace(/^new\|/, '');
  const a = assignments[key];
  let url = (a && a.url) || `${SABIS}/Ders`;
  if (id.startsWith('quiz|')) {
    const q = (await readQuizzes()).find((x) => x.id === id);
    url = (q && q.url) || `${SABIS}/#bettersabis`;
  }
  if (key.startsWith('exam-') || id.startsWith('chg|')) url = `${SABIS}/Sinav/Takvim`;
  if (id === 'new|many' || id.startsWith('task|')) url = `${SABIS}/#bettersabis`;
  chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

ensureAlarm();
