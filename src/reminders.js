'use strict';
// Czysta logika przypomnień (bez Electrona), żeby dało się ją testować.
// item: { id, title, at (ms), lead (min), kind: 'todo' | 'event' }
// state: { done: { klucz: at }, snooze: { klucz: ms }, pushed: { klucz: at } }

const MIN = 60_000;
const EVENT_GRACE = 10 * MIN; // o wydarzeniu, które trwa dłużej, już nie przypominamy
const KEEP = 60 * 24 * 60 * MIN;

const base = (item) => `${item.id}|${item.at}`;

function stageOf(item, state, now) {
  const key = base(item);
  const started = now >= item.at;
  if (state.snooze[key]) {
    return now >= state.snooze[key] ? (started ? 'start' : 'lead') : null;
  }
  if (started) {
    if (state.done[`${key}|start`]) return null;
    if (item.kind === 'event' && now - item.at > EVENT_GRACE) return null;
    return 'start';
  }
  if (item.lead > 0 && now >= item.at - item.lead * MIN && !state.done[`${key}|lead`]) return 'lead';
  return null;
}

function pending(items, state, now) {
  return items
    .map((item) => ({ ...item, stage: stageOf(item, state, now) }))
    .filter((r) => r.stage)
    .sort((a, b) => a.at - b.at);
}

function acknowledge(state, r, now, snoozeMin = 0) {
  const key = base(r);
  delete state.snooze[key];
  if (snoozeMin > 0) {
    state.snooze[key] = now + snoozeMin * MIN;
    for (const s of ['lead', 'start']) delete state.pushed[`${key}|${s}`]; // po drzemce telefon też dzwoni
    return;
  }
  state.done[`${key}|lead`] = r.at;
  if (now >= r.at) state.done[`${key}|start`] = r.at;
}

function prune(state, now) {
  for (const map of [state.done, state.pushed]) {
    for (const [k, at] of Object.entries(map)) if (now - at > KEEP) delete map[k];
  }
  for (const [k, until] of Object.entries(state.snooze)) if (now - until > KEEP) delete state.snooze[k];
}

module.exports = { pending, acknowledge, prune };
