import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANALYSIS_WINDOW_DAYS,
  buildRecap,
  currentStreak,
  dayKey,
  periodStart,
  shiftDays,
} from '../src/services/analytics.service.js';

const now = new Date();
const today = dayKey(now);
const yesterday = dayKey(shiftDays(now, -1));
const longAgo = dayKey(shiftDays(now, -(ANALYSIS_WINDOW_DAYS + 30)));

test('dayKey normalises timestamps to UTC dates', () => {
  assert.equal(dayKey('2026-05-04T23:59:59Z'), '2026-05-04');
});

test('shiftDays moves dates without mutating the source', () => {
  const source = new Date('2026-01-01T00:00:00Z');
  const shifted = shiftDays(source, -1);
  assert.equal(dayKey(shifted), '2025-12-31');
  assert.equal(dayKey(source), '2026-01-01');
});

test('currentStreak counts consecutive days ending today', () => {
  assert.equal(currentStreak([{ completed_on: today }, { completed_on: yesterday }]), 2);
  assert.equal(currentStreak([{ completed_on: yesterday }]), 1);
  assert.equal(currentStreak([]), 0);
});

test('currentStreak ignores future dates and duplicates', () => {
  const tomorrow = dayKey(shiftDays(now, 1));
  assert.equal(
    currentStreak([
      { completed_on: today },
      { completed_on: today },
      { completed_on: tomorrow },
    ]),
    1,
  );
});

test('buildRecap counts only activity inside the window', () => {
  const recap = buildRecap(
    7,
    [
      { status: 'completed', completed_at: now.toISOString() },
      { status: 'completed', completed_at: `${longAgo}T12:00:00Z` },
      { status: 'pending', completed_at: null },
    ],
    [{ completed_on: today }, { completed_on: longAgo }],
    [
      { duration_minutes: 25, ended_at: now.toISOString() },
      { duration_minutes: 50, ended_at: `${longAgo}T12:00:00Z` },
    ],
    [{ earned_at: now.toISOString() }, { earned_at: `${longAgo}T12:00:00Z` }],
  );

  assert.equal(recap.days, 7);
  assert.equal(recap.tasks, 1);
  assert.equal(recap.habits, 1);
  assert.equal(recap.focusMinutes, 25);
  assert.equal(recap.sessions, 1);
  assert.equal(recap.badges, 1);
});

test('periodStart returns midnight UTC for the requested window', () => {
  const start = periodStart(7);
  assert.equal(start.getUTCHours(), 0);
  assert.equal(start.getUTCMinutes(), 0);
  assert.equal(start.getUTCSeconds(), 0);
  assert.ok(start.getTime() <= Date.now());
});
