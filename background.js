// SABİS Deadlines — background service worker.
// Keeps the toolbar badge up to date and shows a reminder 24 hours before a deadline.

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const DAY = 24 * 60 * 60 * 1000;
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

async function refresh() {
  const s = await chrome.storage.local.get(['assignments', 'done', 'notified']);
  const assignments = s.assignments || {};
  const done = s.done || {};
  const notified = s.notified || {};
  const now = Date.now();

  const open = Object.values(assignments).filter((a) => !done[a.id] && a.end > now);
  const soon = open.filter((a) => a.end - now < 3 * DAY);

  await chrome.action.setBadgeText({ text: soon.length ? String(soon.length) : '' });
  await chrome.action.setBadgeBackgroundColor({
    color: soon.some((a) => a.end - now < DAY) ? '#F64E60' : '#FFA800',
  });

  let changed = false;
  for (const a of open) {
    if (a.end - now < DAY && !notified[a.id]) {
      const due = new Date(a.end).toLocaleString(t('dateLocale'), {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
      });
      chrome.notifications.create(a.id, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: t('notifyTitle', a.title),
        message: `${a.code ? a.code + ' · ' : ''}${a.courseName || ''}\n${t('notifyDeadline', due)}`,
        priority: 2,
      });
      notified[a.id] = now;
      changed = true;
    }
  }
  for (const id of Object.keys(notified)) {
    if (!assignments[id]) {
      delete notified[id];
      changed = true;
    }
  }
  if (changed) await chrome.storage.local.set({ notified });
}

function ensureAlarm() {
  chrome.alarms.get('tick', (a) => {
    if (!a) chrome.alarms.create('tick', { periodInMinutes: 15 });
  });
}

chrome.runtime.onInstalled.addListener(() => { ensureAlarm(); refresh(); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm(); refresh(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tick') refresh(); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.assignments || changes.done)) refresh();
});

chrome.notifications.onClicked.addListener(async (id) => {
  const { assignments = {} } = await chrome.storage.local.get('assignments');
  const a = assignments[id];
  chrome.tabs.create({ url: (a && a.url) || `${SABIS}/Ders` });
  chrome.notifications.clear(id);
});

ensureAlarm();
