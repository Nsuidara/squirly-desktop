'use strict';
const ICAL = require('ical.js');

const DAY = 86_400_000;

function normalizeUrl(input) {
  const url = new URL(String(input).trim().replace(/^webcal:/i, 'https:'));
  if (url.protocol !== 'https:') throw new Error('Adres musi zaczynać się od https://');
  return url.href;
}

const cancelled = (c) => String(c.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED';

// Zwraca wystąpienia wydarzeń w oknie [from, to], z rozwiniętymi powtórzeniami.
function parseEvents(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);

  const groups = new Map();
  for (const c of root.getAllSubcomponents('vevent')) {
    const uid = c.getFirstPropertyValue('uid') || `bez-uid-${groups.size}`;
    if (!groups.has(uid)) groups.set(uid, { masters: [], exceptions: [] });
    groups.get(uid)[c.hasProperty('recurrence-id') ? 'exceptions' : 'masters'].push(c);
  }

  const out = [];
  const add = (uid, event, start, end) => {
    if (cancelled(event.component)) return;
    const at = start.toJSDate().getTime();
    const endAt = end ? end.toJSDate().getTime() : at;
    if (at > to || Math.max(endAt, at) < from) return;
    out.push({ id: `cal:${uid}`, title: event.summary || '(bez tytułu)', at, end: endAt, allDay: start.isDate });
  };

  for (const [uid, { masters, exceptions }] of groups) {
    if (!masters.length) {
      for (const c of exceptions) { const e = new ICAL.Event(c); add(uid, e, e.startDate, e.endDate); }
      continue;
    }
    for (const c of masters) {
      try {
        const event = new ICAL.Event(c, { strictExceptions: true, exceptions });
        if (!event.isRecurring()) { add(uid, event, event.startDate, event.endDate); continue; }
        const it = event.iterator();
        // zapas 31 dni: pojedyncze wystąpienie mogło zostać przeniesione na wcześniej
        for (let n = 0, t; n < 50_000 && (t = it.next()); n++) {
          const ms = t.toJSDate().getTime();
          if (ms > to + 31 * DAY) break;
          if (ms < from - 366 * DAY) continue;
          const d = event.getOccurrenceDetails(t);
          add(uid, d.item, d.startDate, d.endDate);
        }
      } catch { /* jedno uszkodzone wydarzenie nie może zablokować całego kalendarza */ }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

module.exports = { parseEvents, normalizeUrl };
