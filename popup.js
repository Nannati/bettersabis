// SABİS+ — popup: one list of every assignment and exam, with live countdowns.

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const EXAM_CALENDAR = `${SABIS}/Sinav/Takvim`;
const DAY = 24 * 60 * 60 * 1000;

let state = { assignments: {}, exams: {}, done: {}, lastSync: null };
let showPast = false;
let filter = localStorage.getItem('filter') || 'all'; // 'all' | 'hw' | 'exam'

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');

// UI language: the texts live in _locales/<lang>/messages.json.
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
const LOCALE = t('dateLocale'); // date format follows the language file

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
}

function countdown(ms, kind) {
  if (ms <= 0) return t(kind === 'exam' ? 'examPassed' : 'deadlinePassed');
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

function formatWhen(ts, withTime = true) {
  const opts = { weekday: 'short', day: 'numeric', month: 'short' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return new Date(ts).toLocaleString(LOCALE, opts);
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

// Homework and exams become one kind of list item; `at` is the moment that counts:
// the deadline for homework, the start time for an exam.
function items() {
  const hw = Object.values(state.assignments).map((a) => ({
    kind: 'hw', id: a.id, code: a.code, title: a.title, sub: a.courseName,
    at: a.end, url: a.url, done: !!state.done[a.id], withTime: true,
  }));
  const exams = Object.values(state.exams).map((e) => {
    const placeName = (e.place || '').split('/').pop();
    const where = [placeName, e.room && !placeName.includes(e.room) ? e.room : '']
      .filter(Boolean).join(' · ');
    return {
      kind: 'exam', id: e.id, code: e.code, title: e.title, type: e.type,
      sub: [where && `📍 ${where}`, e.seat && t('seat', e.seat)].filter(Boolean).join(' · '),
      subTitle: e.place, at: e.start, url: EXAM_CALENDAR, done: false, withTime: e.timeKnown,
    };
  });
  return [...hw, ...exams];
}

function renderItem(it) {
  const left = it.at - Date.now();
  const item = el('div', `item ${it.kind} ${it.done ? 'done' : urgency(left)}`);
  item.dataset.at = it.at;
  item.dataset.kind = it.kind;
  item.dataset.done = it.done ? '1' : '';

  const info = el('div', 'info');
  const top = el('div', 'top');
  if (it.type) top.append(el('span', 'type', it.type));
  if (it.code) top.append(el('span', 'code', it.code));
  top.append(el('span', 'title', it.title));
  info.append(top);
  if (it.sub) {
    const sub = el('div', 'course', it.sub);
    if (it.subTitle) sub.title = it.subTitle;
    info.append(sub);
  }

  const when = el('div', 'when');
  when.append(el('span', 'countdown', it.done ? t('doneLabel') : countdown(left, it.kind)));
  when.append(document.createTextNode(` · ${formatWhen(it.at, it.withTime)}`));
  info.append(when);

  const actions = el('div', 'actions');
  if (it.kind === 'hw') {
    const check = el('button', 'check', '✓');
    check.title = it.done ? t('markNotDone') : t('markDone');
    check.addEventListener('click', () => toggleDone(it.id));
    actions.append(check);
  }
  if (it.url) {
    const open = el('button', 'open', '↗');
    open.title = t(it.kind === 'exam' ? 'openExamCalendar' : 'openInSabis');
    open.addEventListener('click', () => chrome.tabs.create({ url: it.url }));
    actions.append(open);
  }

  item.append(info, actions);
  return item;
}

function render() {
  const now = Date.now();
  const all = items();
  const shown = all.filter((it) => filter === 'all' || it.kind === filter);
  const isOpen = (it) => !it.done && it.at > now;
  const upcoming = shown.filter(isOpen).sort((x, y) => x.at - y.at);
  const past = shown.filter((it) => !isOpen(it)).sort((x, y) => y.at - x.at);

  const open = all.filter(isOpen);
  const hwCount = open.filter((it) => it.kind === 'hw').length;
  const examCount = open.filter((it) => it.kind === 'exam').length;
  const soon = open.filter((it) => it.at - now < 7 * DAY).length;
  $('summary').textContent = open.length ? t('summary', hwCount, examCount, soon) : t('nothingDue');

  document.querySelectorAll('#filters button').forEach((b) => {
    b.classList.toggle('active', b.dataset.filter === filter);
  });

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
    upcoming.forEach((it) => up.append(renderItem(it)));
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
    const left = +item.dataset.at - Date.now();
    const cls = urgency(left);
    if (cls === 'past' || !item.classList.contains(cls)) needsRender = true;
    item.querySelector('.countdown').textContent = countdown(left, item.dataset.kind);
  });
  if (needsRender) render();
}

async function load() {
  const s = await chrome.storage.local.get(['assignments', 'exams', 'done', 'lastSync']);
  state = {
    assignments: s.assignments || {},
    exams: s.exams || {},
    done: s.done || {},
    lastSync: s.lastSync || null,
  };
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
      const problems = (res.failed ? t('statusSomeFailed', res.failed) : '') +
        (res.exams == null ? t('statusExamsFailed') : '');
      setStatus(
        t('statusSynced', res.courses, res.assignments, res.exams ?? 0) + problems,
        problems ? 'error' : 'ok'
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
document.querySelectorAll('#filters button').forEach((b) => {
  b.addEventListener('click', () => {
    filter = b.dataset.filter;
    localStorage.setItem('filter', filter);
    render();
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.assignments || changes.exams || changes.done || changes.lastSync)) load();
});

applyI18n();
load();
setInterval(tick, 1000);
