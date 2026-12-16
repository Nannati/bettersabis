// Tests for the feature settings in settings.js. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// settings.js with a chrome.storage.local kept in memory.
function load(saved) {
  const store = { ...saved };
  const chrome = {
    storage: {
      local: {
        get: async (key) => (key in store ? { [key]: store[key] } : {}),
        set: async (data) => { Object.assign(store, data); },
      },
    },
  };
  const self = {};
  const src = readFileSync(new URL('../settings.js', import.meta.url), 'utf8');
  vm.compileFunction(src, ['self', 'chrome'])(self, chrome);
  return { Settings: self.BetterSabisSettings, store };
}

test('every feature is on until it is turned off', async () => {
  const { Settings } = load({});
  const on = await Settings.load();
  assert.deepEqual(Object.keys(on).sort(),
    ['alerts', 'autoSync', 'badge', 'grades', 'menuPage', 'quizzes', 'reminders', 'transcript']);
  assert.ok(Object.values(on).every((v) => v === true));
});

test('a saved choice wins, the others keep their default', async () => {
  const { Settings } = load({ settings: { quizzes: false } });
  const on = await Settings.load();
  assert.equal(on.quizzes, false);
  assert.equal(on.grades, true);
});

test('set changes one feature and keeps the rest', async () => {
  const { Settings, store } = load({ settings: { badge: false } });
  await Settings.set('transcript', false);
  assert.equal(store.settings.badge, false);
  assert.equal(store.settings.transcript, false);
  assert.equal(store.settings.reminders, true);
  await Settings.set('badge', true);
  assert.equal((await Settings.load()).badge, true);
});
