'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pending, acknowledge } = require('../src/reminders');
const { parseEvents, normalizeUrl } = require('../src/calendar');
const { Store } = require('../src/store');
const { advance, dayOf } = require('../src/worktime');

const MIN = 60_000;
const T = Date.UTC(2026, 11, 23, 12);
const fresh = () => ({ done: {}, snooze: {}, pushed: {} });
const todo = { id: 'a', title: 'x', at: T, lead: 10, kind: 'todo' };
const stages = (items, s, now) => pending(items, s, now).map((r) => r.stage);

test('przypomina przed terminem i drugi raz w terminie', () => {
  const s = fresh();
  assert.deepEqual(stages([todo], s, T - 11 * MIN), []);
  const [r] = pending([todo], s, T - 10 * MIN);
  assert.equal(r.stage, 'lead');
  acknowledge(s, r, T - 9 * MIN);
  assert.deepEqual(stages([todo], s, T - 5 * MIN), []);
  assert.deepEqual(stages([todo], s, T), ['start']);
  acknowledge(s, r, T);
  assert.deepEqual(stages([todo], s, T + MIN), []);
});

test('drzemka wraca po 10 minutach', () => {
  const s = fresh();
  acknowledge(s, todo, T + MIN, 10);
  assert.deepEqual(stages([todo], s, T + 10 * MIN), []);
  assert.deepEqual(stages([todo], s, T + 11 * MIN), ['start']);
});

test('zaległe zadanie wraca po starcie, dawne wydarzenie nie', () => {
  assert.deepEqual(stages([todo], fresh(), T + 600 * MIN), ['start']);
  assert.deepEqual(stages([{ ...todo, kind: 'event' }], fresh(), T + 11 * MIN), []);
});

test('zmiana terminu daje nowe przypomnienie', () => {
  const s = fresh();
  acknowledge(s, todo, T);
  assert.deepEqual(stages([{ ...todo, at: T + 60 * MIN }], s, T + 55 * MIN), ['lead']);
});

const ics = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0',
  'BEGIN:VTIMEZONE', 'TZID:Europe/Warsaw',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const win = [Date.UTC(2026, 11, 21), Date.UTC(2026, 11, 27)];
const iso = (e) => new Date(e.at).toISOString();

test('kalendarz: strefa, powtórzenia, wyjątki, odwołane, całodniowe', () => {
  const ev = parseEvents(ics(
    ['UID:d', 'SUMMARY:Daily', 'DTSTART;TZID=Europe/Warsaw:20260601T090000', 'DTEND;TZID=Europe/Warsaw:20260601T091500', 'RRULE:FREQ=DAILY', 'EXDATE;TZID=Europe/Warsaw:20261222T090000'],
    ['UID:d', 'RECURRENCE-ID;TZID=Europe/Warsaw:20261223T090000', 'SUMMARY:Daily później', 'DTSTART;TZID=Europe/Warsaw:20261223T110000', 'DTEND;TZID=Europe/Warsaw:20261223T111500'],
    ['UID:d', 'RECURRENCE-ID;TZID=Europe/Warsaw:20261224T090000', 'STATUS:CANCELLED', 'SUMMARY:Daily', 'DTSTART;TZID=Europe/Warsaw:20261224T090000'],
    ['UID:u', 'SUMMARY:UTC', 'DTSTART:20261225T100000Z', 'DTEND:20261225T110000Z'],
    ['UID:w', 'SUMMARY:Święto', 'DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261226'],
  ), ...win);
  const daily = ev.filter((e) => e.id === 'cal:d');
  assert.deepEqual(daily.map(iso), ['2026-12-21T08:00:00.000Z', '2026-12-23T10:00:00.000Z', '2026-12-25T08:00:00.000Z', '2026-12-26T08:00:00.000Z']);
  assert.equal(daily[1].title, 'Daily później');
  assert.equal(iso(ev.find((e) => e.id === 'cal:u')), '2026-12-25T10:00:00.000Z');
  assert.equal(ev.find((e) => e.id === 'cal:w').allDay, true);
});

test('adres kalendarza: webcal tak, http nie', () => {
  assert.equal(normalizeUrl(' webcal://example.com/a.ics '), 'https://example.com/a.ics');
  assert.throws(() => normalizeUrl('http://example.com/a.ics'));
  assert.throws(() => normalizeUrl('bzdura'));
});

test('stoper: liczy pracę, staje po bezczynności, pomija uśpienie, zeruje się nowego dnia', () => {
  const start = new Date(2026, 11, 23, 12).getTime();
  const work = { day: dayOf(start), ms: 0 }, clock = { last: 0, running: false };
  let now = start;
  const run = (seconds, idle) => { for (let i = 0; i < seconds; i++) advance(work, clock, now += 1000, idle(i), 20); };
  advance(work, clock, now, 0, 20);
  run(60, () => 0);
  assert.equal(work.ms, 60_000);
  run(40, (i) => i + 1); // odchodzi od komputera
  assert.equal(work.ms, 80_000);
  assert.equal(clock.running, false);
  run(11, () => 0); // wraca: pierwszy odczyt tylko wznawia
  assert.equal(work.ms, 90_000);
  now += 3_600_000; // uśpiony komputer
  advance(work, clock, now, 0, 20);
  assert.equal(work.ms, 90_000);
  now = new Date(2026, 11, 24, 0, 0, 1).getTime();
  advance(work, clock, now, 0, 20);
  assert.deepEqual(work, { day: '2026-12-24', ms: 0 });
});

test('stoper: ręczna pauza trwa mimo ruchu, aż do ręcznego startu', () => {
  const start = new Date(2026, 11, 23, 12).getTime();
  const work = { day: dayOf(start), ms: 0, paused: true }, clock = { last: start, running: false };
  for (let i = 1; i <= 30; i++) advance(work, clock, start + i * 1000, 0, 20);
  assert.equal(work.ms, 0);
  work.paused = false;
  for (let i = 30; i <= 35; i++) advance(work, clock, start + i * 1000, 0, 20);
  assert.equal(work.ms, 5000);
});

test('dane przetrwają restart, a uszkodzony plik zostaje w kopii', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiew-'));
  const s = new Store(dir);
  s.data.todos.push(todo); s.data.work = { day: '2026-12-23', ms: 5000, paused: true }; s.save();
  assert.deepEqual(new Store(dir).data.work, { day: '2026-12-23', ms: 5000, paused: true });
  assert.equal(new Store(dir).data.todos[0].title, 'x');
  const idle = (work) => { fs.writeFileSync(s.file, JSON.stringify({ work, settings: { workIdle: 20 } })); return new Store(dir).data.settings.workIdle; };
  assert.equal(idle({ day: '', ms: 0 }), 10); // stara wartość domyślna
  assert.equal(idle({ day: '', ms: 0, paused: false }), 20); // świadomy wybór
  fs.writeFileSync(s.file, '{zepsute');
  assert.deepEqual(new Store(dir).data.todos, []);
  assert.ok(fs.readdirSync(dir).some((f) => f.includes('uszkodzony')));
  fs.rmSync(dir, { recursive: true });
});
