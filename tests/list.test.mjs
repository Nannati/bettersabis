// Tests for the day groups in list-view.js. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
const chrome = { i18n: { getMessage: (key) => (key === 'dateLocale' ? 'tr-TR' : key) }, runtime: { id: 'test' } };
vm.compileFunction(readFileSync(new URL('../list-view.js', import.meta.url), 'utf8'), ['window', 'chrome'])(window, chrome);
const { dayGroup, weeksAhead } = window.BetterSabisList.util;
const at = (day, h = 12, month = 12, year = 2026) => new Date(year, month - 1, day, h).getTime();

test('dayGroup follows the calendar week, Monday to Sunday', () => {
  const tuesday = at(22, 23); // 22 December 2026
  const group = (ts) => dayGroup(ts, tuesday);
  assert.equal(group(at(22, 23)), 'groupToday');
  assert.equal(group(at(23, 0)), 'groupTomorrow');
  assert.equal(group(at(24, 9)), 'groupThisWeek');
  assert.equal(group(at(27, 23)), 'groupThisWeek'); // Sunday
  assert.equal(group(at(28, 13)), 'groupNextWeek'); // Monday, under seven days away
  assert.equal(group(at(3, 23, 1, 2027)), 'groupNextWeek');
  assert.equal(group(at(4, 13, 1, 2027)), 'groupLater');
});

test('weeksAhead: on a Sunday, tomorrow is next week', () => {
  const sunday = at(27, 20);
  assert.equal(weeksAhead(at(21, 0), sunday), 0);
  assert.equal(weeksAhead(at(28, 9), sunday), 1);
  assert.equal(dayGroup(at(28, 9), sunday), 'groupTomorrow');
});
