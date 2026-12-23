// BetterSABIS — your own tasks: items you add to the list yourself, next to the homework and
// exams from SABİS. Shared by the popup, the page inside SABİS and the background worker.
// Saved in this browser only (chrome.storage.local, `tasks`): id -> { id, title, at, set },
// where `at` is when the task is due and `set` is when that time was chosen.

(function (root) {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const MAX_TITLE = 100;
  const pad = (n) => String(n).padStart(2, '0');

  // What was typed into the form -> { title, at } or { error }, the key of a message.
  function parseTask({ title, date, time }, now = Date.now()) {
    const name = String(title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
    if (!name) return { error: 'taskErrorTitle' };
    const at = new Date(`${date}T${time}`).getTime(); // the computer's own time zone
    if (Number.isNaN(at)) return { error: 'taskErrorDate' };
    if (at <= now) return { error: 'taskErrorPast' };
    return { title: name, at };
  }

  // How long before a task its reminder comes: 24 hours, as for homework. A task added later
  // than that gets it 1 hour before, instead of at the moment it is saved; one added in the
  // last hour gets none.
  function reminderLead({ at, set }) {
    if (at - set > DAY) return DAY;
    return at - set > HOUR ? HOUR : 0;
  }

  async function load() {
    const { tasks } = await chrome.storage.local.get('tasks');
    return tasks || {};
  }

  // Adds a task, or changes the one with the given id.
  async function save({ title, at }, id, now = Date.now()) {
    const tasks = await load();
    const key = id || `task|${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const old = tasks[key];
    const set = old && old.at === at ? old.set : now;
    await chrome.storage.local.set({ tasks: { ...tasks, [key]: { id: key, title, at, set } } });
    return key;
  }

  async function remove(id) {
    const tasks = await load();
    delete tasks[id];
    const { done = {} } = await chrome.storage.local.get('done');
    delete done[id];
    await chrome.storage.local.set({ tasks, done });
  }

  // The form for a new task, or for changing or deleting `task`.
  //   day:     the day to start with (a timestamp); tomorrow when not given
  //   onClose: called when the form is finished with
  //   failed:  the message to show when saving isn't possible
  function form({ task, day, onClose, failed }) {
    const t = (key) => chrome.i18n.getMessage(key) || key;
    const texts = Object.fromEntries(['taskErrorTitle', 'taskErrorDate', 'taskErrorPast'].map((k) => [k, t(k)]));
    const box = document.createElement('form');
    box.className = 'task-form';
    box.noValidate = true;
    box.innerHTML = `
      <input class="task-title" type="text" maxlength="${MAX_TITLE}" autocomplete="off">
      <input class="task-date" type="date">
      <input class="task-time" type="time">
      <span class="task-buttons">
        <button type="submit" class="task-save"></button>
        <button type="button" class="task-cancel"></button>
        <button type="button" class="task-delete"></button>
      </span>
      <p class="task-error" role="alert" hidden></p>`;
    const $ = (sel) => box.querySelector(sel);
    const label = (sel, key) => { $(sel).title = t(key); $(sel).setAttribute('aria-label', t(key)); };
    label('.task-title', 'taskTitle');
    label('.task-date', 'taskDate');
    label('.task-time', 'taskTime');
    $('.task-title').placeholder = t('taskPlaceholder');
    $('.task-save').textContent = t(task ? 'taskSave' : 'taskAdd');
    $('.task-cancel').textContent = t('taskCancel');
    $('.task-delete').textContent = t('taskDelete');
    if (!task) $('.task-delete').remove();

    const start = new Date(task ? task.at : day != null ? day : Date.now());
    if (!task && day == null) start.setDate(start.getDate() + 1);
    $('.task-title').value = task ? task.title : '';
    $('.task-date').value = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
    $('.task-time').value = task ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : '23:59';

    const showError = (text) => { $('.task-error').textContent = text; $('.task-error').hidden = false; };
    // Runs a change to the saved tasks, then closes the form.
    const run = async (change) => {
      try {
        await change();
        onClose();
      } catch {
        showError(failed);
      }
    };
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseTask({
        title: $('.task-title').value, date: $('.task-date').value, time: $('.task-time').value,
      });
      if (parsed.error) showError(texts[parsed.error]);
      else run(() => save(parsed, task && task.id));
    });
    $('.task-cancel').addEventListener('click', onClose);
    if (task) $('.task-delete').addEventListener('click', () => run(() => remove(task.id)));
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // Escape would close the whole popup
      onClose();
    });
    return box;
  }

  root.BetterSabisTasks = { DAY, HOUR, parseTask, reminderLead, load, save, remove, form };
})(typeof self !== 'undefined' ? self : this);
