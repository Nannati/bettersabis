// SABİS Deadlines — popup: one list of every assignment, with live countdowns.

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const DAY = 24 * 60 * 60 * 1000;

let state = { assignments: {}, done: {}, lastSync: null };
let showPast = false;

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');

// UI language: the texts live in _locales/<lang>/messages.json.
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
const LOCALE = t('dateLocale'); // date format follows the language file

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
}

function countdown(ms) {
  if (ms <= 0) return t('deadlinePassed');
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / 3.6e6);
  const m = Math.floor((ms % 3.6e6) / 6e4);
  const s = Math.floor((ms % 6e4) / 1e3);
  if (d > 0) return t('countdownDays', d, h, pad(m));
  return t('countdownHours', h, pad(m), pad(s));
}

function urgency(ms) {
  if (ms <= 0) return 'past';
  if (ms < 2 * DAY) return 'red';
  if (ms < 7 * DAY) return 'orange';
  return 'green';
}

function formatDue(ts) {
  return new Date(ts).toLocaleString(LOCALE, {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function timeAgo(ts) {
  const min = Math.round((Date.now() - ts) / 6e4);
  if (min < 1) return t('justNow');
  if (min < 60) return t('minutesAgo', min);
  const h = Math.round(min / 60);
  if (h < 24) return t('hoursAgo', h);
  return t('daysAgo', Math.round(h / 24));
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderItem(a) {
  const isDone = !!state.done[a.id];
  const left = a.end - Date.now();
  const item = el('div', `item ${isDone ? 'done' : urgency(left)}`);
  item.dataset.end = a.end;
  item.dataset.done = isDone ? '1' : '';

  const info = el('div', 'info');
  const top = el('div', 'top');
  if (a.code) top.append(el('span', 'code', a.code));
  top.append(el('span', 'title', a.title));
  info.append(top);
  if (a.courseName) info.append(el('div', 'course', a.courseName));

  const when = el('div', 'when');
  when.append(el('span', 'countdown', isDone ? t('doneLabel') : countdown(left)));
  when.append(document.createTextNode(` · ${formatDue(a.end)}`));
  info.append(when);

  const actions = el('div', 'actions');
  const check = el('button', 'check', '✓');
  check.title = isDone ? t('markNotDone') : t('markDone');
  check.addEventListener('click', () => toggleDone(a.id));
  actions.append(check);
  if (a.url) {
    const open = el('button', 'open', '↗');
    open.title = t('openInSabis');
    open.addEventListener('click', () => chrome.tabs.create({ url: a.url }));
    actions.append(open);
  }

  item.append(info, actions);
  return item;
}

function render() {
  const now = Date.now();
  const all = Object.values(state.assignments);
  const upcoming = all
    .filter((a) => !state.done[a.id] && a.end > now)
    .sort((x, y) => x.end - y.end);
  const past = all
    .filter((a) => state.done[a.id] || a.end <= now)
    .sort((x, y) => y.end - x.end);

  const soon = upcoming.filter((a) => a.end - now < 7 * DAY).length;
  $('summary').textContent = upcoming.length
    ? t('summary', upcoming.length, soon)
    : t('nothingDue');

  const up = $('upcoming');
  up.replaceChildren();
  if (!all.length) {
    const empty = el('div', 'empty');
    empty.append(el('b', null, t('emptyTitle')));
    empty.append(document.createTextNode(t('emptyText')));
    up.append(empty);
  } else if (!upcoming.length) {
    up.append(el('div', 'empty', t('allCaughtUp')));
  } else {
    upcoming.forEach((a) => up.append(renderItem(a)));
  }

  const toggle = $('toggle-past');
  toggle.hidden = past.length === 0;
  toggle.textContent = `${showPast ? '▾' : '▸'} ${t('pastToggle', past.length)}`;
  const pastEl = $('past');
  pastEl.hidden = !showPast;
  pastEl.replaceChildren(...(showPast ? past.map(renderItem) : []));

  $('last-sync').textContent = state.lastSync ? t('lastSync', timeAgo(state.lastSync)) : t('neverSynced');
}

// Update countdowns every second without rebuilding the list.
function tick() {
  let needsRender = false;
  document.querySelectorAll('#upcoming .item').forEach((item) => {
    if (item.dataset.done) return;
    const left = +item.dataset.end - Date.now();
    const cls = urgency(left);
    if (cls === 'past' || !item.classList.contains(cls)) needsRender = true;
    item.querySelector('.countdown').textContent = countdown(left);
  });
  if (needsRender) render();
}

async function load() {
  const s = await chrome.storage.local.get(['assignments', 'done', 'lastSync']);
  state = { assignments: s.assignments || {}, done: s.done || {}, lastSync: s.lastSync || null };
  render();
}

async function toggleDone(id) {
  const done = { ...state.done };
  if (done[id]) delete done[id];
  else done[id] = Date.now();
  await chrome.storage.local.set({ done });
}

function setStatus(text, kind) {
  const s = $('status');
  s.hidden = !text;
  s.textContent = text || '';
  s.className = kind || '';
}

async function sync() {
  const btn = $('sync');
  btn.disabled = true;
  setStatus(t('statusSyncing'), 'busy');
  try {
    const tabs = await chrome.tabs.query({ url: `${SABIS}/*` });
    if (!tabs.length) {
      await chrome.tabs.create({ url: `${SABIS}/Ders` });
      setStatus(t('statusOpenedSabis'), 'info');
      return;
    }
    let res;
    try {
      res = await chrome.tabs.sendMessage(tabs[0].id, { type: 'sabis-sync' });
    } catch {
      setStatus(t('statusReloadTab'), 'error');
      return;
    }
    if (!res || !res.ok) {
      setStatus((res && res.error) || t('statusFailed'), 'error');
    } else {
      setStatus(
        t('statusSynced', res.courses, res.assignments) +
          (res.failed ? t('statusSomeFailed', res.failed) : ''),
        res.failed ? 'error' : 'ok'
      );
    }
  } catch (e) {
    setStatus(e.message || t('statusFailed'), 'error');
  } finally {
    btn.disabled = false;
  }
}

$('sync').addEventListener('click', sync);
$('toggle-past').addEventListener('click', () => { showPast = !showPast; render(); });
$('open-sabis').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: `${SABIS}/Ders` });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.assignments || changes.done || changes.lastSync)) load();
});

applyI18n();
load();
setInterval(tick, 1000);
