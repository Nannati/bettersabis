// BetterSABIS — the "Ödevler ve Sınavlar" page inside SABİS. It uses the whole content
// area: summary tiles, a table of every assignment, exam and own task, a month calendar and a list
// of recent changes. The data and helpers are shared with the popup (list-view.js).
// Call BetterSabisPage.mount(shadowRoot, { sync, open }) to show it.

(() => {
  const {
    t, LOCALE, DAY, ICONS, alive, UPDATED_TEXT, items, countdown, urgency, dayGroup, weeksAhead, startOfDay, timeAgo, el, pad,
    classDay, clockTime, undatedQuizzes, renderUndated, countText, hasTasks, openTaskForm,
  } = BetterSabisList.util;

  const ICON = {
    ...ICONS,
    search: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    calendarAdd: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v2M12 2.5v2M2.5 6.5h11M3.5 4h9a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 8.5v3M6.5 10h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    prev: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 4L6 8l4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    next: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    place: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5c2.5 0 4.5 2 4.5 4.4 0 3.2-4.5 8.6-4.5 8.6S3.5 9.1 3.5 5.9C3.5 3.5 5.5 1.5 8 1.5z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/></svg>',
    clock: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  };

  const TEMPLATE = `
    <div class="wrap">
      <section class="card head">
        <span class="mark" aria-hidden="true">B</span>
        <div class="heading">
          <h1 data-i18n="menuTitle"></h1>
        </div>
        <div class="actions">
          <span class="synced"></span>
          <button class="btn ics" data-i18n-title="exportIcsTitle">${ICON.calendarAdd}<span data-i18n="exportIcs"></span></button>
          <button class="btn sync" data-i18n-title="syncButtonTitle">${ICONS.sync}<span data-i18n="syncButton"></span></button>
        </div>
      </section>
      <div class="status" hidden></div>
      <section class="stats"></section>
      <div class="cols">
        <section class="card list-card">
          <div class="toolbar">
            <div class="seg filters" role="tablist"></div>
            <span class="daychip" hidden></span>
            <button class="btn add-task">${ICONS.plus}<span data-i18n="taskNew"></span></button>
            <label class="search">${ICON.search}<input type="search" data-i18n-placeholder="searchPlaceholder"></label>
          </div>
          <div class="task-box" hidden></div>
          <div class="thead">
            <span></span><span data-i18n="colItem"></span><span data-i18n="colPlace"></span>
            <span data-i18n="colDate"></span><span data-i18n="colLeft"></span>
          </div>
          <div class="upcoming"></div>
          <div class="undated" hidden></div>
          <button class="past-toggle" hidden>${ICONS.chevron}<span></span></button>
          <div class="past" hidden></div>
        </section>
        <aside class="side-col">
          <section class="card side-card">
            <div class="cal-head">
              <b class="cal-title"></b>
              <button class="cal-prev" data-i18n-title="prevMonth">${ICON.prev}</button>
              <button class="cal-next" data-i18n-title="nextMonth">${ICON.next}</button>
            </div>
            <div class="cal"></div>
            <div class="legend">
              <span><i class="h"></i><span data-i18n="filterHomework"></span></span>
              <span><i class="e"></i><span data-i18n="filterExams"></span></span>
              <span class="legend-tasks" hidden><i class="t"></i><span data-i18n="filterTasks"></span></span>
              <span><i class="x"></i><span data-i18n="legendDone"></span></span>
            </div>
          </section>
          <section class="card side-card classes-card">
            <h2><span class="classes-title" data-i18n="classesToday"></span><a class="more" href="/Program" data-i18n="openProgram"></a></h2>
            <div class="classes"></div>
          </section>
          <section class="card side-card">
            <h2 data-i18n="changesTitle"></h2>
            <div class="feed"></div>
          </section>
        </aside>
      </div>
    </div>`;

  const fmtDate = (ts) => {
    const d = new Date(ts);
    return `${d.toLocaleDateString(LOCALE, { weekday: 'short' })} ${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}`;
  };
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  const fmtDateTime = (ts) => `${fmtDate(ts)}, ${fmtTime(ts)}`;

  // ---- Calendar file (.ics) ----

  const icsDate = (ts) => new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const icsText = (s) => String(s || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

  // list: homework, exams and own tasks (items). classes: the term's classes from Ders Programı,
  // added without a reminder (a reminder a day before every class would be too much).
  function buildIcs(list, classes = []) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BetterSABIS//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${icsText(t('menuTitle'))}`];
    const stamp = icsDate(Date.now());
    for (const it of list) {
      // Homework: a 30-minute block that ends at the deadline. Exams: start to end.
      // Own tasks: 30 minutes from the time set.
      const start = it.kind === 'hw' ? it.at - 30 * 60e3 : it.start || it.at;
      const end = it.kind === 'hw' ? it.at : Math.max(it.end || 0, start + 30 * 60e3);
      const summary = it.kind === 'hw' ? t('icsHomework', it.title) : `${it.tag && it.kind === 'exam' ? it.tag + ': ' : ''}${it.title}`;
      lines.push('BEGIN:VEVENT', `UID:${icsText(it.id)}@bettersabis`, `DTSTAMP:${stamp}`,
        `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`, `SUMMARY:${icsText(summary)}`,
        `DESCRIPTION:${icsText([it.code, it.course].filter(Boolean).join(' · '))}`);
      if (it.kind === 'exam') lines.push(`LOCATION:${icsText([it.where, it.seat && t('seat', it.seat)].filter(Boolean).join(', '))}`);
      if (it.url) lines.push(`URL:${it.url}`);
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(summary)}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
    }
    for (const c of classes) {
      const place = (c.place || '').split('/').pop();
      lines.push('BEGIN:VEVENT', `UID:${icsText(c.id)}@bettersabis`, `DTSTAMP:${stamp}`,
        `DTSTART:${icsDate(c.start)}`, `DTEND:${icsDate(c.end || c.start + 50 * 60e3)}`,
        `SUMMARY:${icsText(BetterSabisList.titleCase(c.title))}`,
        `DESCRIPTION:${icsText([c.code, t('icsClassNote')].filter(Boolean).join(' · '))}`,
        `LOCATION:${icsText([c.room, place && place !== c.room ? BetterSabisList.titleCase(place) : ''].filter(Boolean).join(', '))}`,
        'CATEGORIES:' + icsText(t('icsClassCategory')), 'TRANSP:OPAQUE', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  // The format allows at most 75 bytes per line; longer lines continue on the next line
  // after a space. Turkish letters take 2 bytes, so count bytes, not characters.
  const encoder = new TextEncoder();
  function fold(line) {
    const out = [];
    let cur = '';
    let bytes = 0;
    for (const ch of line) {
      const size = encoder.encode(ch).length;
      if (bytes + size > 74) {
        out.push(cur);
        cur = ' ';
        bytes = 1;
      }
      cur += ch;
      bytes += size;
    }
    out.push(cur);
    return out.join('\r\n');
  }

  function downloadIcs(list, classes) {
    const blob = new Blob([buildIcs(list, classes)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sabis-odevler-sinavlar.ics';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---- The page ----

  function mount(root, options) {
    const app = el('div', 'page-app');
    app.innerHTML = TEMPLATE;
    root.append(app);
    const q = (sel) => app.querySelector(sel);
    app.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
    app.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
    app.querySelectorAll('[data-i18n-placeholder]').forEach((e) => { e.placeholder = t(e.dataset.i18nPlaceholder); });

    let state = { assignments: {}, exams: {}, done: {}, lastSync: null, changes: [] };
    let filter = 'all';
    let query = '';
    let selDay = null;
    let showPast = false;
    const month = new Date();
    month.setDate(1);
    month.setHours(0, 0, 0, 0);

    const recentTags = () => BetterSabisList.util.recentTags(state.changes);

    function matches(it) {
      if (filter !== 'all' && it.kind !== filter) return false;
      if (selDay != null && startOfDay(it.at) !== selDay) return false;
      if (!query) return true;
      const text = `${it.title} ${it.code} ${it.course} ${it.where || ''}`.toLocaleLowerCase('tr-TR');
      return text.includes(query.toLocaleLowerCase('tr-TR'));
    }

    function renderRow(it, tags) {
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

      const main = el('div', 'main');
      main.title = t(it.kind === 'task' ? 'taskEdit' : it.quiz ? 'openQuizPage' : it.kind === 'exam' ? 'openExamCalendar' : 'openInSabis');
      const title = el('div', 'title');
      if (it.tag) title.append(el('span', `tag ${it.kind}`, it.tag));
      title.append(document.createTextNode(it.title));
      if (tags[it.id] && !it.done) title.append(el('span', `tag ${tags[it.id][0]}`, tags[it.id][1]));
      main.append(title, el('div', 'course', [it.code, it.course].filter(Boolean).join(' · ')));
      if (it.url) main.addEventListener('click', () => options.open(it.url));
      if (it.kind === 'task') main.addEventListener('click', () => editTask(it));
      row.append(main);

      const where = el('div', 'where', it.kind === 'hw' ? t('hwPlace') : it.where || '—');
      if (it.seat) where.append(el('small', null, t('seat', it.seat)));
      row.append(where);

      const when = el('div', 'when', fmtDate(it.at));
      if (it.quiz && it.end) when.append(el('small', null, t('quizWindow', fmtTime(it.start), fmtTime(it.end))));
      else if (it.kind === 'task') when.append(el('small', null, fmtTime(it.at)));
      else if (it.withTime) when.append(el('small', null, t(it.kind === 'hw' ? 'dueAt' : 'startsAt', fmtTime(it.at))));
      row.append(when);

      const count = el('div', 'count');
      count.append(el('span', 'pill', it.done ? t('doneLabel') : countdown(left, it.kind)));
      row.append(count);
      return row;
    }

    function renderStats(all, open) {
      const now = Date.now();
      const byTime = (a, b) => a.at - b.at;
      const hw = open.filter((i) => i.kind === 'hw').sort(byTime);
      const ex = open.filter((i) => i.kind === 'exam').sort(byTime);
      const week = open.filter((i) => weeksAhead(i.at, now) === 0);
      // Term progress: homework that is done or still open. Homework whose deadline passed
      // without being marked done can't be completed any more, so it is left out.
      const allHw = all.filter((i) => i.kind === 'hw' && (i.done || i.at > now));
      const doneHw = allHw.filter((i) => i.done).length;

      const tile = (dot, label, value, sub, cls = '') => {
        const box = el('div', `card stat ${cls}`);
        const l = el('span', 'label');
        l.append(el('i', `dot ${dot}`), document.createTextNode(label));
        box.append(l, value, ...[].concat(sub));
        return box;
      };
      // The dot follows the time left, like the list: red under 2 days, amber under 7.
      const dotFor = (it) => {
        if (!it) return 'grey';
        const u = urgency(it.at - now);
        return u === 'red' ? 'red' : u === 'amber' ? 'amber' : 'grey';
      };
      const sub = (text, title) => {
        const s = el('span', 'sub', text);
        if (title) s.title = title;
        return s;
      };
      const countdownValue = (it) => {
        const v = el('span', 'value', it ? countdown(it.at - now, it.kind) : '—');
        if (it) v.dataset.cd = it.at;
        return v;
      };
      const stats = q('.stats');
      stats.replaceChildren(
        tile(dotFor(hw[0]), t('tileNextDeadline'), countdownValue(hw[0]),
          hw[0] ? sub([hw[0].title, hw[0].course || hw[0].code].filter(Boolean).join(' · '),
            [hw[0].code, hw[0].course].filter(Boolean).join(' · ')) : sub(t('tileNone')),
          hw[0] && hw[0].at - now < 2 * DAY ? 'red' : ''),
        tile('blue', t('tileNextExam'), countdownValue(ex[0]),
          ex[0] ? [sub([ex[0].tag, ex[0].title].filter(Boolean).join(' · ')),
            sub([ex[0].where, ex[0].seat && t('seat', ex[0].seat)].filter(Boolean).join(' · ') || '—')]
            : sub(t('tileNone'))),
        tile('amber', t('tileThisWeek'), el('span', 'value', String(week.length)),
          el('span', 'sub', countText('tileThisWeekSub', week))),
        (() => {
          const value = el('span', 'value', `${doneHw}/${allHw.length}`);
          value.append(el('small', null, t('tileProgressSub')));
          const bar = el('div', 'progress');
          const fill = el('span');
          fill.style.width = `${allHw.length ? Math.round((doneHw / allHw.length) * 100) : 0}%`;
          bar.append(fill);
          return tile('green', t('tileProgress'), value, bar);
        })(),
      );
    }

    function renderFilters(open) {
      const counts = { all: open.length, hw: open.filter((i) => i.kind === 'hw').length, exam: open.filter((i) => i.kind === 'exam').length, task: open.filter((i) => i.kind === 'task').length };
      const seg = q('.filters');
      seg.replaceChildren(...[['all', 'filterAll'], ['hw', 'filterHomework'], ['exam', 'filterExams'],
        ...(hasTasks(state) ? [['task', 'filterTasks']] : [])].map(([k, label]) => {
        const b = el('button', filter === k ? 'active' : '', t(label));
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(filter === k));
        b.append(el('span', 'n', String(counts[k])));
        b.addEventListener('click', () => {
          filter = k;
          if (alive()) chrome.storage.local.set({ uiFilter: filter });
          render();
        });
        return b;
      }));

      const chip = q('.daychip');
      chip.hidden = selDay == null;
      chip.replaceChildren();
      if (selDay != null) {
        chip.append(document.createTextNode(new Date(selDay).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })));
        const x = el('button', null, '✕');
        x.title = t('clearDay');
        x.addEventListener('click', () => { selDay = null; render(); });
        chip.append(x);
      }
    }

    function renderList(all, tags) {
      const now = Date.now();
      const isOpen = (it) => !it.done && it.at > now;
      const upcoming = all.filter((it) => isOpen(it) && matches(it)).sort((a, b) => a.at - b.at);
      const past = all.filter((it) => !isOpen(it) && matches(it)).sort((a, b) => b.at - a.at);

      // Quizzes without a date can't be in the table or calendar; list them below it.
      const ql = (query || '').toLocaleLowerCase('tr-TR');
      const undated = filter === 'hw' || filter === 'task' || selDay != null ? []
        : undatedQuizzes(state).filter((x) => `${x.code} ${x.title}`.toLocaleLowerCase('tr-TR').includes(ql));
      renderUndated(q('.undated'), undated, options.open);

      const up = q('.upcoming');
      up.replaceChildren();
      if (!all.length) {
        up.append(el('div', 'empty', t('emptyText')));
      } else if (!upcoming.length) {
        up.append(el('div', 'empty', query || selDay != null ? t('emptySelection') : t('allCaughtUp')));
      } else {
        let key = null;
        for (const it of upcoming) {
          const k = dayGroup(it.at);
          if (k !== key) {
            key = k;
            const g = el('div', 'group-title', t(k));
            g.append(el('small', null, String(upcoming.filter((x) => dayGroup(x.at) === k).length)));
            up.append(g);
          }
          up.append(renderRow(it, tags));
        }
      }

      const toggle = q('.past-toggle');
      toggle.hidden = past.length === 0;
      toggle.classList.toggle('open', showPast);
      toggle.querySelector('span').textContent = t('pastToggle', past.length);
      const pastEl = q('.past');
      pastEl.hidden = !showPast;
      pastEl.replaceChildren(...(showPast ? past.map((it) => renderRow(it, tags)) : []));
    }

    function renderCalendar(all) {
      const y = month.getFullYear();
      const m = month.getMonth();
      q('.cal-title').textContent = month.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
      const cal = q('.cal');
      cal.replaceChildren();

      // Weekday names, Monday first (2024-01-01 was a Monday).
      for (let i = 0; i < 7; i++) {
        cal.append(el('div', 'dow', new Date(2024, 0, 1 + i).toLocaleDateString(LOCALE, { weekday: 'short' })));
      }
      const offset = (new Date(y, m, 1).getDay() + 6) % 7;
      const today = startOfDay(Date.now());
      const now = Date.now();
      for (let i = 0; i < 42; i++) {
        const d = new Date(y, m, 1 - offset + i);
        const ts = d.getTime();
        const onDay = all.filter((it) => startOfDay(it.at) === ts);
        const cls = ['day', d.getMonth() !== m && 'other', ts === today && 'today', ts === selDay && 'sel', onDay.length && 'has']
          .filter(Boolean).join(' ');
        const b = el('button', cls);
        b.append(el('span', 'num', String(d.getDate())));
        const dots = el('span', 'dots');
        for (const it of onDay.slice(0, 4)) dots.append(el('i', it.done || it.at < now ? 'x' : { hw: 'h', exam: 'e', task: 't' }[it.kind]));
        b.append(dots);
        if (onDay.length) b.title = onDay.map((it) => it.title).join('\n');
        b.addEventListener('click', () => {
          selDay = selDay === ts ? null : ts;
          if (selDay != null && d.getMonth() !== m) { month.setFullYear(d.getFullYear(), d.getMonth(), 1); }
          render();
        });
        cal.append(b);
      }
    }

    function renderClasses() {
      const box = q('.classes');
      box.replaceChildren();
      if (!state.schedule) {
        q('.classes-title').textContent = t('classesToday');
        box.append(el('p', 'feed-empty', t('classesUnknown')));
        return;
      }
      const day = classDay(state.schedule);
      if (!day) {
        q('.classes-title').textContent = t('classesToday');
        box.append(el('p', 'feed-empty', t('classesNoneLeft')));
        return;
      }
      q('.classes-title').textContent = day.title;
      const now = Date.now();
      for (const c of day.classes) {
        const status = c.end <= now ? 'past' : c.start <= now ? 'now' : '';
        const row = el('div', `class ${status}`);
        const time = el('time', null, clockTime(c.start));
        time.append(el('small', null, clockTime(c.end)));
        const body = el('div', 'class-body');
        body.append(el('div', 'class-title', BetterSabisList.titleCase(c.title)));
        const meta = el('div', 'class-meta', [c.code, c.room].filter(Boolean).join(' · '));
        if (status === 'now') meta.append(el('b', null, ` · ${t('classNowShort')}`));
        body.append(meta);
        if (c.place) body.title = c.place;
        row.append(time, body);
        box.append(row);
      }
    }

    function renderFeed() {
      const feed = q('.feed');
      feed.replaceChildren();
      if (!state.changes.length) {
        feed.append(el('p', 'feed-empty', t('changesEmpty')));
        return;
      }
      for (const c of state.changes.slice(0, 6)) {
        const ev = el('div', 'ev');
        const kind = c.kind === 'new-hw' ? ['new', ICONS.plus, 'changeNewHw']
          : c.kind === 'new-exam' ? ['exam', ICONS.exam, 'changeNewExam']
            : c.kind === 'new-quiz' ? ['exam', ICONS.exam, 'changeNewQuiz']
            : c.kind === 'exam-time' ? ['chg', ICON.clock, 'changeExamTime']
              : ['chg', ICON.place, 'changeExamPlace'];
        const ic = el('span', `ic ${kind[0]}`);
        ic.innerHTML = kind[1];
        const body = el('div');
        body.append(el('div', 'ev-title', t(kind[2], BetterSabisList.titleCase(c.title))));
        const m = el('div', 'ev-meta');
        if (c.kind === 'new-hw') {
          m.textContent = [c.code, t('dueAt', fmtDateTime(c.when))].filter(Boolean).join(' · ');
        } else if (c.kind === 'new-quiz') {
          m.textContent = [c.code, c.when ? fmtDateTime(c.when) : t('quizNoDate')].filter(Boolean).join(' · ');
        } else if (c.kind === 'new-exam') {
          m.textContent = [c.type, fmtDateTime(c.when), c.to].filter(Boolean).join(' · ');
        } else {
          const from = c.kind === 'exam-time' ? fmtDateTime(c.from) : c.from;
          const to = c.kind === 'exam-time' ? fmtDateTime(c.to) : c.to;
          m.append(el('s', null, from), document.createTextNode(` → ${to}`));
        }
        body.append(m, el('div', 'ev-ago', timeAgo(c.at)));
        ev.append(ic, body);
        feed.append(ev);
      }
    }

    function render() {
      const all = items(state);
      const now = Date.now();
      const open = all.filter((it) => !it.done && it.at > now);
      if (filter === 'task' && !hasTasks(state)) filter = 'all';
      q('.legend-tasks').hidden = !hasTasks(state);
      q('.synced').textContent = state.lastSync ? t('lastSync', timeAgo(state.lastSync)) : t('neverSynced');
      q('.synced').classList.toggle('fresh', !!state.lastSync && now - state.lastSync < 6 * 3600e3);

      const tags = recentTags();
      renderStats(all, open);
      renderFilters(open);
      renderList(all, tags);
      renderCalendar(all);
      renderClasses();
      renderFeed();
    }

    // Countdowns tick every second; the whole page is rebuilt when an item changes colour or day.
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
      app.querySelectorAll('[data-cd]').forEach((v) => { v.textContent = countdown(+v.dataset.cd - Date.now()); });
      if (new Date().getSeconds() === 0) renderClasses(); // move the "şimdi" mark along
      if (needsRender) render();
    }
    const timer = setInterval(tick, 1000);

    async function load() {
      state = await BetterSabisList.readState();
      render();
    }

    async function toggleDone(id) {
      if (!alive()) { setStatus(UPDATED_TEXT, 'error'); return; }
      const done = { ...state.done };
      if (done[id]) delete done[id];
      else done[id] = Date.now();
      await chrome.storage.local.set({ done });
    }

    function editTask(it) {
      openTaskForm(q('.task-box'), state, it);
      q('.task-box').scrollIntoView({ block: 'nearest' });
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
        const problems = (res.failed ? t('statusSomeFailed', res.failed) : '') +
          (res.exams == null ? t('statusExamsFailed') : '');
        setStatus(t('statusSynced', res.courses, res.assignments, res.exams ?? 0) + problems, problems ? 'error' : 'ok');
      } catch (e) {
        setStatus(e.message || t('statusFailed'), 'error');
      } finally {
        btn.disabled = false;
      }
    }

    q('.sync').addEventListener('click', sync);
    // A new task starts on the day picked in the calendar, if that isn't over.
    q('.add-task').addEventListener('click', () => {
      openTaskForm(q('.task-box'), state, null, selDay != null && selDay >= startOfDay(Date.now()) ? selDay : null);
    });
    q('.ics').addEventListener('click', () => {
      const now = Date.now();
      const upcoming = items(state).filter((it) => !it.done && it.at > now);
      const classes = (state.schedule || []).filter((c) => (c.end || c.start) > now);
      if (!upcoming.length && !classes.length) { setStatus(t('icsNothing'), 'error'); return; }
      downloadIcs(upcoming, classes);
      setStatus(classes.length ? t('icsDoneClasses', upcoming.length, classes.length) : t('icsDone', upcoming.length), 'ok');
    });
    q('.past-toggle').addEventListener('click', () => { showPast = !showPast; render(); });
    q('.search input').addEventListener('input', (e) => { query = e.target.value.trim(); render(); });
    q('.cal-prev').addEventListener('click', () => { month.setMonth(month.getMonth() - 1); renderCalendar(items(state)); });
    q('.cal-next').addEventListener('click', () => { month.setMonth(month.getMonth() + 1); renderCalendar(items(state)); });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !app.isConnected) return;
      if (changes.assignments || changes.exams || changes.done || changes.lastSync || changes.changes || changes.schedule
        || changes.quizzes || changes.quizDates || changes.tasks) load();
    });
    chrome.storage.local.get('uiFilter').then(({ uiFilter }) => {
      if (uiFilter) filter = uiFilter;
      load();
    });
    return app;
  }

  window.BetterSabisPage = { mount, buildIcs };
})();
