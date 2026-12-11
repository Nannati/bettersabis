// BetterSABIS — background service worker.
// Keeps the toolbar badge up to date, shows a reminder 24 hours before a homework
// deadline or an exam, tells you about new homework, and asks an open SABİS tab to
// sync now and then.

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const DAY = 24 * 60 * 60 * 1000;
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

const formatWhen = (ts) => new Date(ts).toLocaleString(t('dateLocale'), {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
});

// Homework and exams as one list of upcoming events; `at` is the deadline or exam start.
function upcoming(assignments, exams, done, now) {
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
  return [...hw, ...ex];
}

async function refresh() {
  const s = await chrome.storage.local.get(['assignments', 'exams', 'done', 'notified']);
  const assignments = s.assignments || {};
  const exams = s.exams || {};
  const notified = s.notified || {};
  const now = Date.now();

  const open = upcoming(assignments, exams, s.done || {}, now);
  const soon = open.filter((it) => it.at - now < 3 * DAY);

  await chrome.action.setBadgeText({ text: soon.length ? String(soon.length) : '' });
  await chrome.action.setBadgeBackgroundColor({
    color: soon.some((it) => it.at - now < DAY) ? '#F64E60' : '#FFA800',
  });

  let changed = false;
  for (const it of open) {
    if (it.at - now < DAY && !notified[it.id]) {
      chrome.notifications.create(it.id, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: it.title,
        message: it.message,
        priority: 2,
      });
      notified[it.id] = now;
      changed = true;
    }
  }
  for (const id of Object.keys(notified)) {
    if (!assignments[id] && !exams[id]) {
      delete notified[id];
      changed = true;
    }
  }
  if (changed) await chrome.storage.local.set({ notified });
}

// New homework: after a sync, compare the saved homework with what was there before.
// Only courses that were already known count, so the very first sync stays quiet.
function notifyNewHomework(change, coursesChange) {
  const before = change.oldValue || {};
  const after = change.newValue || {};
  const known = (coursesChange && coursesChange.oldValue) || {};
  const now = Date.now();
  const fresh = Object.values(after).filter(
    (a) => !before[a.id] && known[a.grupId] && a.end > now
  );
  if (!fresh.length) return;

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

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.assignments) notifyNewHomework(changes.assignments, changes.courses);
  if (changes.assignments || changes.exams || changes.done) refresh();
});

chrome.notifications.onClicked.addListener(async (id) => {
  const { assignments = {} } = await chrome.storage.local.get('assignments');
  const key = id.replace(/^new\|/, '');
  const a = assignments[key];
  let url = (a && a.url) || `${SABIS}/Ders`;
  if (key.startsWith('exam-')) url = `${SABIS}/Sinav/Takvim`;
  if (id === 'new|many') url = `${SABIS}/#bettersabis`;
  chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

ensureAlarm();
