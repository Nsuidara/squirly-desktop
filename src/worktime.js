'use strict';
// Stoper pracy: liczy czas, gdy ktoś używa myszy lub klawiatury, osobno dla każdego dnia.
const MAX_GAP = 5_000; // dłuższa przerwa między odczytami = komputer spał, tego nie liczymy

const dayOf = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// work: { day, ms, paused: zatrzymany ręcznie }; clock: { last, running }. Zmienia oba w miejscu.
function advance(work, clock, now, idleSeconds, limitSeconds) {
  const day = dayOf(now);
  if (work.day !== day) Object.assign(work, { day, ms: 0 });
  const gap = now - clock.last;
  if (clock.running && gap > 0 && gap <= MAX_GAP) work.ms += gap;
  clock.last = now;
  clock.running = !work.paused && idleSeconds < limitSeconds;
}

module.exports = { advance, dayOf };
