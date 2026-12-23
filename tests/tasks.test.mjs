// Tests for own tasks (tasks.js). Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function setup(store = {}) {
  const self = {};
  const chrome = {
    storage: {
      local: {
        get: async (key) => structuredClone(key in store ? { [key]: store[key] } : {}),
        set: async (data) => { Object.assign(store, structuredClone(data)); },
      },
    },
  };
  vm.compileFunction(readFileSync(new URL('../tasks.js', import.meta.url), 'utf8'), ['self', 'chrome'])(self, chrome);
  return { Tasks: self.BetterSabisTasks, store };
}

const HOUR = 36e5;
const DAY = 24 * HOUR;
const now = new Date(2026, 11, 23, 12, 0).getTime();

test('parseTask reads the form, and says what is wrong with it', () => {
  const { parseTask } = setup().Tasks;
  assert.deepEqual({ ...parseTask({ title: '  Final   için çalış ', date: '2026-12-27', time: '18:30' }, now) },
    { title: 'Final için çalış', at: new Date(2026, 11, 27, 18, 30).getTime() });
  assert.equal(parseTask({ title: ' ', date: '2026-12-27', time: '18:30' }, now).error, 'taskErrorTitle');
  assert.equal(parseTask({ title: 'x', date: '', time: '18:30' }, now).error, 'taskErrorDate');
  assert.equal(parseTask({ title: 'x', date: '2026-12-27', time: '' }, now).error, 'taskErrorDate');
  assert.equal(parseTask({ title: 'x', date: '2026-12-23', time: '12:00' }, now).error, 'taskErrorPast');
  assert.equal(parseTask({ title: 'x'.repeat(300), date: '2026-12-27', time: '18:30' }, now).title.length, 100);
});

test('reminderLead: 24 hours, or 1 hour for a task added on the last day', () => {
  const { reminderLead } = setup().Tasks;
  assert.equal(reminderLead({ set: now, at: now + 3 * DAY }), DAY);
  assert.equal(reminderLead({ set: now, at: now + 5 * HOUR }), HOUR);
  assert.equal(reminderLead({ set: now, at: now + 0.5 * HOUR }), 0);
});

test('save adds or changes a task, and remove also forgets its tick', async () => {
  const { Tasks, store } = setup({ done: { hw1: 1 } });
  const a = await Tasks.save({ title: 'A', at: now + 2 * DAY }, null, now);
  const b = await Tasks.save({ title: 'B', at: now + 3 * DAY }, null, now);
  assert.notEqual(a, b);

  await Tasks.save({ title: 'A2', at: now + 2 * DAY }, a, now + HOUR);
  assert.deepEqual(store.tasks[a], { id: a, title: 'A2', at: now + 2 * DAY, set: now }); // same time: same reminder
  await Tasks.save({ title: 'A2', at: now + 5 * DAY }, a, now + HOUR);
  assert.equal(store.tasks[a].set, now + HOUR);

  store.done[a] = 5;
  await Tasks.remove(a);
  assert.deepEqual(Object.keys(store.tasks), [b]);
  assert.deepEqual(store.done, { hw1: 1 });
});

// The background worker, with the time and the notifications under control.
async function reminders(tasks, at, notified = {}) {
  const store = { tasks, notified };
  const shown = [];
  const on = { addListener() {} };
  const chrome = {
    i18n: { getMessage: (key, subs = []) => (key === 'dateLocale' ? 'tr-TR' : [key, ...subs].join(' ')) },
    storage: { local: { get: async () => structuredClone(store), set: async (d) => { Object.assign(store, d); } }, onChanged: on },
    action: { setBadgeText: async ({ text }) => { shown.badge = text; }, setBadgeBackgroundColor: async () => {} },
    alarms: { get() {}, onAlarm: on },
    runtime: { onInstalled: on, onStartup: on },
    notifications: { create: (id, n) => shown.push([id, n.title]), onClicked: on },
  };
  const self = {};
  const clock = class extends Date { static now() { return at; } };
  const load = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  for (const file of ['quiz.js', 'settings.js', 'tasks.js']) vm.compileFunction(load(file), ['self', 'chrome', 'window'])(self, chrome, self);
  const refresh = vm.compileFunction(`${load('background.js')}\nreturn refresh;`,
    ['chrome', 'Date', 'importScripts', 'BetterSabisQuiz', 'BetterSabisSettings', 'BetterSabisTasks'],
  )(chrome, clock, () => {}, self.BetterSabisQuiz, self.BetterSabisSettings, self.BetterSabisTasks);
  await refresh();
  return { shown, notified: store.notified };
}

test('a task is reminded once, and again after it is moved', async () => {
  const task = { id: 'task|1', title: 'Çalış', set: now, at: now + 3 * DAY };
  assert.equal((await reminders({ 'task|1': task }, now + DAY)).shown.length, 0);

  const first = await reminders({ 'task|1': task }, now + 2 * DAY + HOUR);
  assert.deepEqual([...first.shown], [['task|1', 'notifyTitle Çalış']]);
  assert.equal(first.shown.badge, '1');
  assert.equal((await reminders({ 'task|1': task }, now + 2 * DAY + 2 * HOUR, first.notified)).shown.length, 0);

  const moved = { ...task, set: now + 2 * DAY + 3 * HOUR, at: now + 5 * DAY };
  assert.equal((await reminders({ 'task|1': moved }, now + 4 * DAY + HOUR, first.notified)).shown.length, 1);
});

test('a task added on the last day is reminded an hour before, not at once', async () => {
  const task = { id: 'task|1', title: 'Toplantı', set: now, at: now + 5 * HOUR };
  assert.equal((await reminders({ 'task|1': task }, now + 1)).shown.length, 0);
  assert.deepEqual([...(await reminders({ 'task|1': task }, now + 4.5 * HOUR)).shown], [['task|1', 'notifyTaskHourTitle Toplantı']]);
});
