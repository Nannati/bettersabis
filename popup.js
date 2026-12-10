// BetterSABIS — popup: one list of every assignment and exam, grouped by day, with countdowns.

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

const ICONS = {
  check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  exam: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v2M12 2.5v2M2.5 6.5h11M3.5 4h9a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
}

// SABİS writes names in capitals ("VERİTABANI YÖNETİM SİSTEMLERİ"); show them in
// normal case ("Veritabanı Yönetim Sistemleri"). Mixed-case text is left as it is.
const SMALL_WORDS = new Set(['ve', 'ile', 'için', 'veya', 'da', 'de']);
function titleCase(s) {
  if (!s || s !== s.toLocaleUpperCase('tr-TR')) return s;
  let first = true;
  return s.toLocaleLowerCase('tr-TR').replace(/[^\s/]+/g, (w) => {
    const isFirst = first;
    first = false;
    if (/^[ivx]{1,4}$/.test(w) && !isFirst) return w.toLocaleUpperCase('tr-TR'); // III, IV
    if (!isFirst && SMALL_WORDS.has(w)) return w;
    return w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1);
  });
}

function countdown(ms, kind) {
  if (ms <= 0) return t(kind === 'exam' ? 'examPassed' : 'deadlinePassed');
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / 3.6e6);
  const m = Math.floor((ms % 3.6e6) / 6e4);
  const s = Math.floor((ms % 6e4) / 1e3);
  if (d > 0) return t('countdownDays', d, h);
  if (h > 0) return t('countdownHours', h, pad(m));
  return t('countdownMinutes', m, pad(s));
}

function urgency(ms) {
  if (ms <= 0) return 'past';
  if (ms < 2 * DAY) return 'red';
  if (ms < 7 * DAY) return 'amber';
  return 'calm';
}

const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };

function dayGroup(ts) {
  const diff = Math.round((startOfDay(ts) - startOfDay(Date.now())) / DAY);
  if (diff <= 0) return 'groupToday';
  if (diff === 1) return 'groupTomorrow';
  if (diff < 7) return 'groupThisWeek';
  return 'groupLater';
}

function formatWhen(ts, withTime, nearby) {
  const time = new Date(ts).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  if (nearby && withTime) return time; // today or tomorrow: the group title already says the day
  const d = new Date(ts);
  const weekday = d.toLocaleDateString(LOCALE, { weekday: 'short' });
  const date = `${weekday} ${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}`;
  return withTime ? `${date}, ${time}` : date;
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
    kind: 'hw', id: a.id, title: a.title,
    meta: [a.code, titleCase(a.courseName)].filter(Boolean).join(' · '),
    at: a.end, url: a.url, done: !!state.done[a.id], withTime: true,
  }));
  const exams = Object.values(state.exams).map((e) => {
    const placeName = titleCase((e.place || '').split('/').pop());
    const room = titleCase(e.room);
    const where = [placeName, room && !placeName.includes(room) ? room : ''].filter(Boolean).join(', ');
    return {
      kind: 'exam', id: e.id, title: titleCase(e.title), tag: e.type,
      meta: [where, e.seat && t('seat', e.seat)].filter(Boolean).join(' · '),
      metaTitle: [e.code, e.place].filter(Boolean).join(' · '), at: e.start, url: EXAM_CALENDAR, done: false, withTime: e.timeKnown,
    };
  });
  return [...hw, ...exams];
}

function renderRow(it, nearby) {
  const left = it.at - Date.now();
  const row = el('div', `row ${it.kind} ${it.done ? 'done' : urgency(left)}`);
  row.dataset.at = it.at;
  row.dataset.kind = it.kind;
  row.dataset.done = it.done ? '1' : '';

  if (it.kind === 'hw') {
    const check = el('button', 'check');
    check.innerHTML = ICONS.check;
    check.title = it.done ? t('markNotDone') : t('markDone');
    check.setAttribute('aria-label', check.title);
    check.addEventListener('click', () => toggleDone(it.id));
    row.append(check);
  } else {
    const mark = el('span', 'exam-mark');
    mark.innerHTML = ICONS.exam;
    row.append(mark);
  }

  const body = el('div', 'body');
  body.title = t(it.kind === 'exam' ? 'openExamCalendar' : 'openInSabis');
  body.append(el('div', 'title', it.title));
  const meta = el('div', 'meta');
  if (it.tag) {
    meta.append(el('span', 'tag', it.tag));
    if (it.meta) meta.append(document.createTextNode(' · '));
  }
  meta.append(document.createTextNode(it.meta));
  if (it.metaTitle) meta.title = it.metaTitle;
  body.append(meta);
  if (it.url) body.addEventListener('click', () => chrome.tabs.create({ url: it.url }));
  row.append(body);

  const side = el('div', 'side');
  side.append(el('span', 'pill', it.done ? t('doneLabel') : countdown(left, it.kind)));
  side.append(el('span', 'when', formatWhen(it.at, it.withTime, nearby)));
  row.append(side);
  return row;
}

function renderGroups(container, list, grouped) {
  container.replaceChildren();
  if (!grouped) {
    const box = el('div', 'group');
    list.forEach((it) => box.append(renderRow(it, false)));
    container.append(box);
    return;
  }
  let key = null;
  let box = null;
  for (const it of list) {
    const k = dayGroup(it.at);
    if (k !== key) {
      key = k;
      container.append(el('div', 'group-title', t(k)));
      box = el('div', 'group');
      container.append(box);
    }
    box.append(renderRow(it, k === 'groupToday' || k === 'groupTomorrow'));
  }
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
    const active = b.dataset.filter === filter;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });

  const up = $('upcoming');
  if (!all.length) {
    const empty = el('div', 'empty');
    empty.append(el('b', null, t('emptyTitle')));
    empty.append(document.createTextNode(t('emptyText')));
    up.replaceChildren(empty);
  } else if (!upcoming.length) {
    const empty = el('div', 'empty');
    empty.append(el('b', null, t('nothingDue')));
    empty.append(document.createTextNode(t('allCaughtUp')));
    up.replaceChildren(empty);
  } else {
    renderGroups(up, upcoming, true);
  }

  const toggle = $('toggle-past');
  toggle.hidden = past.length === 0;
  toggle.classList.toggle('open', showPast);
  toggle.querySelector('span').textContent = t('pastToggle', past.length);
  const pastEl = $('past');
  pastEl.hidden = !showPast;
  if (showPast && past.length) renderGroups(pastEl, past, false);
  else pastEl.replaceChildren();

  $('last-sync').textContent = state.lastSync ? t('lastSync', timeAgo(state.lastSync)) : t('neverSynced');
}

// Update countdowns every second; rebuild only when an item changes colour or group.
let lastDay = startOfDay(Date.now());
function tick() {
  let needsRender = startOfDay(Date.now()) !== lastDay;
  lastDay = startOfDay(Date.now());
  document.querySelectorAll('#upcoming .row').forEach((row) => {
    if (row.dataset.done) return;
    const left = +row.dataset.at - Date.now();
    if (!row.classList.contains(urgency(left))) needsRender = true;
    row.querySelector('.pill').textContent = countdown(left, row.dataset.kind);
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
