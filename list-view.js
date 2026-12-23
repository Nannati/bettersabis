// BetterSABIS — the list view, shared by the toolbar popup and by the page inside SABİS.
// It shows every assignment, exam and own task (tasks.js) grouped by day, with countdowns, filters and
// done checkboxes. Call BetterSabisList.mount(container, options) to show it.

(() => {
  const SABIS = 'https://obs.sabis.sakarya.edu.tr';
  const EXAM_CALENDAR = `${SABIS}/Sinav/Takvim`;
  const DAY = 24 * 60 * 60 * 1000;

  const pad = (n) => String(n).padStart(2, '0');

  // UI language: the texts live in _locales/<lang>/messages.json.
  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const LOCALE = t('dateLocale'); // date format follows the language file

  // When the extension is reloaded or updated while a SABİS tab is open, the old copy in
  // that tab loses its connection to Chrome and every chrome.* call throws. Then we stop
  // and ask for a page reload. The text is read now, while it still can be.
  const alive = () => !!(chrome.runtime && chrome.runtime.id);
  const UPDATED_TEXT = t('extensionUpdated');

  const ICONS = {
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    exam: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v2M12 2.5v2M2.5 6.5h11M3.5 4h9a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    sync: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.61-3.89M13.5 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevron: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    external: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h6v6M12 4l-7 7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  // The view's skeleton. Texts are filled in from data-i18n after it is inserted.
  const TEMPLATE = `
    <header>
      <span class="mark" aria-hidden="true">B</span>
      <div class="heading">
        <h1></h1>
        <p class="summary" data-i18n="loading"></p>
      </div>
      <button class="sync" data-i18n-title="syncButtonTitle">${ICONS.sync}<span data-i18n="syncButton"></span></button>
      <button class="add-task" data-i18n-title="taskNew">${ICONS.plus}</button>
    </header>
    <div class="next-class" hidden></div>
    <nav class="filters" role="tablist">
      <button data-filter="all" data-i18n="filterAll" role="tab"></button>
      <button data-filter="hw" data-i18n="filterHomework" role="tab"></button>
      <button data-filter="exam" data-i18n="filterExams" role="tab"></button>
      <button data-filter="task" data-i18n="filterTasks" role="tab" hidden></button>
    </nav>
    <div class="status" hidden></div>
    <div class="task-box" hidden></div>
    <main>
      <div class="upcoming"></div>
      <div class="undated" hidden></div>
    </main>
    <footer>
      <span class="last-sync"></span>
      <a class="open-sabis" href="#" data-i18n-title="openPageTitle"><span data-i18n="openPage"></span>${ICONS.external}</a>
    </footer>`;

  // SABİS writes names in capitals ("VERİTABANI YÖNETİM SİSTEMLERİ"); show them in
  // normal case ("Veritabanı Yönetim Sistemleri"). Mixed-case text is left as it is.
  const SMALL_WORDS = new Set(['ve', 'ile', 'için', 'veya', 'da', 'de']);
  function titleCase(s) {
    if (!s || s !== s.toLocaleUpperCase('tr-TR')) return s;
    let first = true;
    return s.toLocaleLowerCase('tr-TR').replace(/[^\s/]+/g, (w) => {
      const isFirst = first;
      first = false;
      if (/^[iıvx]{1,4}$/.test(w) && !isFirst) return w.replace(/[iı]/g, 'I').toUpperCase(); // III, IV (not İİİ)
      if (!isFirst && SMALL_WORDS.has(w)) return w;
      return w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1);
    });
  }

  // Exams with more than one session are written "1. Oturum İNGİLİZCE III";
  // show them as "İngilizce III · 1. Oturum".
  function examTitle(raw) {
    const m = String(raw || '').match(/^(\d+\.\s*Oturum)\s+(.+)$/i);
    return m ? `${titleCase(m[2])} · ${m[1]}` : titleCase(raw);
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

  // Calendar weeks (Monday to Sunday) from now to ts: 0 this week, 1 next week.
  function weeksAhead(ts, now = Date.now()) {
    const monday = (x) => { const d = new Date(startOfDay(x)); return d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); };
    return Math.round((monday(ts) - monday(now)) / (7 * DAY));
  }

  function dayGroup(ts, now = Date.now()) {
    const diff = Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
    if (diff <= 0) return 'groupToday';
    if (diff === 1) return 'groupTomorrow';
    const weeks = weeksAhead(ts, now);
    if (weeks === 0) return 'groupThisWeek';
    if (weeks === 1) return 'groupNextWeek';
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

  // Homework, exams and own tasks become one kind of list item; `at` is the moment that
  // counts: the deadline for homework, the start time for an exam, the time set for a task.
  function items(state) {
    const hw = Object.values(state.assignments).map((a) => ({
      kind: 'hw', id: a.id, title: a.title, code: a.code || '', course: titleCase(a.courseName) || '',
      meta: [a.code, titleCase(a.courseName)].filter(Boolean).join(' · '),
      at: a.end, url: a.url, done: !!state.done[a.id], withTime: true,
    }));
    const exams = Object.values(state.exams).map((e) => {
      const placeName = titleCase((e.place || '').split('/').pop());
      const room = titleCase(e.room);
      const where = [placeName, room && !placeName.includes(room) ? room : ''].filter(Boolean).join(', ');
      return {
        kind: 'exam', id: e.id, title: examTitle(e.title), tag: e.type,
        code: e.code || '', course: examTitle(e.title), where, seat: e.seat || '', end: e.end,
        // Short in the list: the room ("Amf4") and seat; the whole place is in the tooltip.
        meta: [where.split(/\s+-\s+|,/)[0].trim(), e.seat && t('seat', e.seat)].filter(Boolean).join(' · '),
        metaTitle: [e.code, e.place || where].filter(Boolean).join(' · '),
        at: e.start, start: e.start, url: EXAM_CALENDAR, done: false, withTime: e.timeKnown,
      };
    });
    const now = Date.now();
    const quizzes = quizList(state).filter((q) => q.start).map((q) => {
      const open = q.start <= now && q.end > now;
      return {
        kind: 'exam', quiz: true, id: q.id, title: quizTitle(q.name), tag: t(open ? 'quizOpenTag' : 'quizTag'),
        code: q.code, course: '', where: t('quizOnline'), seat: '', start: q.start, end: q.end,
        meta: [q.code, t('quizOnline')].filter(Boolean).join(' · '),
        at: BetterSabisQuiz.quizAt(q, now), url: q.url, done: false, withTime: true,
      };
    });
    const tasks = Object.values(state.tasks || {}).map((x) => ({
      kind: 'task', id: x.id, title: x.title, tag: t('taskTag'), code: '', course: '', meta: '',
      at: x.at, start: x.at, done: !!state.done[x.id], withTime: true,
    }));
    return [...hw, ...exams, ...quizzes, ...tasks];
  }

  // The latest change per item, if recent: the small "Yeni" / "Yer değişti" /
  // "Saat değişti" tags in the popup and in the page's table.
  const RECENT = 3 * DAY;
  function recentTags(changes, now = Date.now()) {
    const tags = {};
    for (const c of changes || []) {
      if (now - c.at > RECENT || tags[c.id]) continue;
      tags[c.id] = c.kind === 'exam-place' ? ['amber', t('tagMoved')]
        : c.kind === 'exam-time' ? ['amber', t('tagRescheduled')]
          : ['green', t('tagNew')];
    }
    return tags;
  }

  // Quizzes (kısa sınav) from the courses' "Sınavlar" tabs, with dates from the exam site.
  const quizList = (state) => BetterSabisQuiz.joinQuizzes(state.quizzes, state.quizDates);

  // "İNGİLİZCE III 1. Kısa Sınav" -> "İngilizce III 1. Kısa Sınav"
  function quizTitle(name) {
    const m = name.match(/^(.*?)(\s+\d+\.\s.*)$/);
    return m ? titleCase(m[1]) + m[2] : titleCase(name);
  }

  // Quizzes with no date yet: their date shows once their page on the exam site is opened.
  function undatedQuizzes(state) {
    return quizList(state).filter((q) => !q.start)
      .map((q) => ({ ...q, title: quizTitle(q.name) }))
      .sort((a, b) => a.title.localeCompare(b.title, LOCALE));
  }

  // A small box listing the undated quizzes, each with a link to its page.
  function renderUndated(target, list, open) {
    target.hidden = !list.length;
    target.replaceChildren();
    if (!list.length) return;
    const head = el('div', 'undated-head', t('undatedTitle', list.length));
    head.title = t('undatedHelp');
    target.append(head, el('p', 'undated-help', t('undatedHelp')));
    for (const q of list) {
      const row = el('div', 'undated-row');
      row.append(el('span', 'undated-name', [q.code, q.title].filter(Boolean).join(' · ')));
      if (q.url) {
        const a = el('a', 'undated-link', t('undatedOpen'));
        a.href = '#';
        a.addEventListener('click', (e) => { e.preventDefault(); open(q.url); });
        row.append(a);
      }
      target.append(row);
    }
  }

  // ---- Class schedule (Ders Programı) ----

  const clockTime = (ts) => new Date(ts).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  const shortDay = (ts) => {
    const d = new Date(ts);
    return `${d.toLocaleDateString(LOCALE, { weekday: 'short' })} ${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}`;
  };

  // The day to show: today while a class is still ahead or going on, otherwise the next
  // day that has classes. Returns { day, classes, title } or null when none are left.
  function classDay(schedule, now = Date.now()) {
    const ahead = (schedule || []).filter((c) => c.end > now).sort((a, b) => a.start - b.start);
    if (!ahead.length) return null;
    const day = startOfDay(ahead[0].start);
    const classes = (schedule || []).filter((c) => startOfDay(c.start) === day).sort((a, b) => a.start - b.start);
    const diff = Math.round((day - startOfDay(now)) / DAY);
    const title = diff === 0 ? t('classesToday') : diff === 1 ? t('classesTomorrow') : t('classesOn', shortDay(day));
    return { day, classes, title };
  }

  // One short line about the class going on now, or the next one: when, room, then the course
  // name last, so a long name is what gets cut off.
  function nextClassLine(schedule, now = Date.now()) {
    const ahead = (schedule || []).filter((c) => c.end > now).sort((a, b) => a.start - b.start);
    const c = ahead[0];
    if (!c) return '';
    const name = titleCase(c.title);
    if (c.start <= now) return t('classNow', name, c.room, clockTime(c.end));
    const diff = Math.round((startOfDay(c.start) - startOfDay(now)) / DAY);
    const when = diff === 0 ? clockTime(c.start)
      : diff === 1 ? t('tomorrowAt', clockTime(c.start)) : `${shortDay(c.start)} ${clockTime(c.start)}`;
    return t('classNext', when, name, c.room);
  }

  // "3 ödev · 2 sınav", with " · 1 görev" when there are own tasks too.
  function countText(key, list) {
    const count = (kind) => list.filter((it) => it.kind === kind).length;
    return t(key, count('hw'), count('exam')) + (count('task') ? t('summaryTasks', count('task')) : '');
  }

  // A tab for own tasks only once there are some.
  const hasTasks = (state) => Object.keys(state.tasks || {}).length > 0;

  // Opens the form for a task in `box`, in place of one that was open there.
  // task: the item to change, or null for a new one on `day`.
  function openTaskForm(box, state, task, day) {
    box.replaceChildren(BetterSabisTasks.form({
      task: task && state.tasks[task.id], day, failed: UPDATED_TEXT,
      onClose: () => { box.hidden = true; box.replaceChildren(); },
    }));
    box.hidden = false;
    box.querySelector('.task-title').focus();
  }

  // Open homework, exams and tasks due within `days` days (used for badges).
  function countDueSoon(state, days) {
    const now = Date.now();
    return items(state).filter((it) => !it.done && it.at > now && it.at - now < days * DAY).length;
  }

  async function readState() {
    const s = await chrome.storage.local.get(['assignments', 'exams', 'done', 'lastSync', 'changes', 'schedule', 'quizzes', 'quizDates', 'tasks']);
    return {
      tasks: s.tasks || {},
      quizzes: s.quizzes || {},
      quizDates: s.quizDates || {},
      schedule: s.schedule || null,
      changes: s.changes || [],
      assignments: s.assignments || {},
      exams: s.exams || {},
      done: s.done || {},
      lastSync: s.lastSync || null,
    };
  }

  // options:
  //   variant: 'popup' | 'page'
  //   title:   heading text
  //   open(url):  open a SABİS link
  //   sync():     run a sync; resolves to { ok, courses, assignments, exams, failed }
  //               or { ok: false, error } or { info }
  //   showOpenSabis: show the "SABİS'i aç" link in the footer
  function mount(container, options) {
    const app = el('div', `app ${options.variant}`);
    app.innerHTML = TEMPLATE;
    container.append(app);

    const q = (sel) => app.querySelector(sel);
    app.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
    app.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
    q('h1').textContent = options.title;
    if (!options.showOpenSabis) q('.open-sabis').remove();

    let state = { assignments: {}, exams: {}, done: {}, lastSync: null };
    let filter = 'all';

    let tags = {};

    function renderRow(it, nearby) {
      const left = it.at - Date.now();
      const row = el('div', `row ${it.kind} ${it.done ? 'done' : urgency(left)}`);
      row.dataset.at = it.at;
      row.dataset.kind = it.kind;
      row.dataset.done = it.done ? '1' : '';

      if (it.kind !== 'exam') {
        const check = el('button', 'check');
        check.innerHTML = ICONS.check;
        // Once a homework deadline has passed, the tick can't be changed any more.
        const locked = it.kind === 'hw' && left <= 0;
        check.disabled = locked;
        check.title = locked ? t(it.done ? 'doneLabel' : 'deadlinePassed')
          : it.done ? t('markNotDone') : t('markDone');
        check.setAttribute('aria-label', check.title);
        if (!locked) check.addEventListener('click', () => toggleDone(it.id));
        row.append(check);
      } else {
        const mark = el('span', 'exam-mark');
        mark.innerHTML = ICONS.exam;
        row.append(mark);
      }

      const body = el('div', 'body');
      body.title = t(it.kind === 'task' ? 'taskEdit' : it.quiz ? 'openQuizPage' : it.kind === 'exam' ? 'openExamCalendar' : 'openInSabis');
      const title = el('div', 'title', it.title);
      if (tags[it.id] && !it.done) title.prepend(el('span', `chg ${tags[it.id][0]}`, tags[it.id][1]));
      body.append(title);
      const meta = el('div', 'meta');
      if (it.tag) {
        meta.append(el('span', 'tag', it.tag));
        if (it.meta) meta.append(document.createTextNode(' · '));
      }
      meta.append(document.createTextNode(it.meta));
      if (it.metaTitle) meta.title = it.metaTitle;
      body.append(meta);
      if (it.url) body.addEventListener('click', () => options.open(it.url));
      if (it.kind === 'task') body.addEventListener('click', () => openTaskForm(q('.task-box'), state, it));
      row.append(body);

      const side = el('div', 'side');
      side.append(el('span', 'pill', it.done ? t('doneLabel') : countdown(left, it.kind)));
      side.append(el('span', 'when', formatWhen(it.at, it.withTime, nearby)));
      row.append(side);
      return row;
    }

    function renderGroups(target, list, grouped) {
      target.replaceChildren();
      if (!grouped) {
        const box = el('div', 'group');
        list.forEach((it) => box.append(renderRow(it, false)));
        target.append(box);
        return;
      }
      let key = null;
      let box = null;
      for (const it of list) {
        const k = dayGroup(it.at);
        if (k !== key) {
          key = k;
          target.append(el('div', 'group-title', t(k)));
          box = el('div', 'group');
          target.append(box);
        }
        box.append(renderRow(it, k === 'groupToday' || k === 'groupTomorrow'));
      }
    }

    function emptyBox(title, text) {
      const empty = el('div', 'empty');
      empty.append(el('b', null, title));
      empty.append(document.createTextNode(text));
      return empty;
    }

    function render() {
      const now = Date.now();
      const all = items(state);
      tags = recentTags(state.changes, now);
      if (filter === 'task' && !hasTasks(state)) filter = 'all';
      const shown = all.filter((it) => filter === 'all' || it.kind === filter);
      const isOpen = (it) => !it.done && it.at > now;
      const upcoming = shown.filter(isOpen).sort((x, y) => x.at - y.at);

      const open = all.filter(isOpen);
      q('.summary').textContent = open.length ? countText('summary', open) : t('nothingDue');
      q('[data-filter="task"]').hidden = !hasTasks(state);

      app.querySelectorAll('.filters button').forEach((b) => {
        const active = b.dataset.filter === filter;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });

      const up = q('.upcoming');
      if (!all.length) up.replaceChildren(emptyBox(t('emptyTitle'), t('emptyText')));
      else if (!upcoming.length) up.replaceChildren(emptyBox(t('nothingDue'), t('allCaughtUp')));
      else renderGroups(up, upcoming, true);
      renderUndated(q('.undated'), filter === 'hw' || filter === 'task' ? [] : undatedQuizzes(state), options.open);

      // Done and past items are not listed here; the full page has them.

      // Just "29 dk önce"; the tooltip says what it is.
      const lastSync = q('.last-sync');
      lastSync.textContent = state.lastSync ? timeAgo(state.lastSync) : t('neverSynced');
      lastSync.title = state.lastSync ? t('lastSync', timeAgo(state.lastSync)) : '';

      const line = nextClassLine(state.schedule);
      const nc = q('.next-class');
      nc.hidden = !line;
      nc.textContent = line;
      nc.title = line; // the whole line, when a long name is cut off
      nc.classList.toggle('now', line.startsWith(t('classNowPrefix')));
    }

    // Update countdowns every second; rebuild only when an item changes colour or group.
    let lastDay = startOfDay(Date.now());
    function tick() {
      if (!app.isConnected) { clearInterval(timer); return; }
      if (!alive()) { clearInterval(timer); setStatus(UPDATED_TEXT, 'error'); return; }
      let needsRender = startOfDay(Date.now()) !== lastDay;
      lastDay = startOfDay(Date.now());
      app.querySelectorAll('.upcoming .row').forEach((row) => {
        if (row.dataset.done) return;
        const left = +row.dataset.at - Date.now();
        if (!row.classList.contains(urgency(left))) needsRender = true;
        row.querySelector('.pill').textContent = countdown(left, row.dataset.kind);
      });
      if (needsRender) render();
    }
    const timer = setInterval(tick, 1000);

    async function load() {
      state = await readState();
      render();
    }

    async function toggleDone(id) {
      if (!alive()) { setStatus(UPDATED_TEXT, 'error'); return; }
      const done = { ...state.done };
      if (done[id]) delete done[id];
      else done[id] = Date.now();
      await chrome.storage.local.set({ done });
    }

    function setStatus(text, kind) {
      const s = q('.status');
      s.hidden = !text;
      s.textContent = text || '';
      s.className = `status ${kind || ''}`;
    }

    async function sync() {
      if (!alive()) { setStatus(UPDATED_TEXT, 'error'); return; }
      const btn = q('.sync');
      btn.disabled = true;
      setStatus(t('statusSyncing'), 'busy');
      try {
        const res = await options.sync();
        if (res && res.info) {
          setStatus(res.info, 'info');
        } else if (!res || !res.ok) {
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

    q('.sync').addEventListener('click', sync);
    q('.add-task').addEventListener('click', () => openTaskForm(q('.task-box'), state, null));
    const openLink = q('.open-sabis');
    if (openLink) {
      openLink.addEventListener('click', (e) => {
        e.preventDefault();
        options.open(`${SABIS}/#bettersabis`);
      });
    }
    app.querySelectorAll('.filters button').forEach((b) => {
      b.addEventListener('click', () => {
        filter = b.dataset.filter;
        if (alive()) chrome.storage.local.set({ uiFilter: filter });
        render();
      });
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !app.isConnected) return;
      if (changes.assignments || changes.exams || changes.done || changes.lastSync || changes.schedule
        || changes.quizzes || changes.quizDates || changes.changes || changes.tasks) load();
    });

    chrome.storage.local.get('uiFilter').then(({ uiFilter }) => {
      if (uiFilter) filter = uiFilter;
      load();
    });

    return app;
  }

  window.BetterSabisList = {
    mount, readState, countDueSoon, titleCase,
    // Shared helpers for the page inside SABİS (page-view.js).
    util: { t, LOCALE, SABIS, EXAM_CALENDAR, DAY, ICONS, alive, UPDATED_TEXT, items, countdown, urgency,
      dayGroup, weeksAhead, startOfDay, timeAgo, el, pad, classDay, clockTime, undatedQuizzes, renderUndated, recentTags,
      countText, hasTasks, openTaskForm },
  };
})();
