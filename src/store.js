'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  todos: [],
  reminders: { done: {}, snooze: {}, pushed: {} },
  work: { day: '', ms: 0, paused: false }, // dzisiejszy czas pracy
  settings: {
    monitor: 'primary', // 'primary' | 'all' | id monitora
    character: 'wiewiorka', // 'wiewiorka' | 'pies'
    size: 170,
    activity: 'normal', // 'calm' | 'normal' | 'lively'
    visible: true,
    sound: true,
    workClock: false,
    workIdle: 10, // po ilu sekundach bezczynności stoper staje
    defaultLead: 10,
    calendarLead: 10,
    calendarSecret: '', // zaszyfrowany adres iCal
    pushEnabled: false,
    pushTopic: '',
  },
};

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'dane.json');
    this.data = structuredClone(DEFAULTS);
    let raw;
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch { return; }
    try {
      const d = JSON.parse(raw);
      this.data = {
        todos: Array.isArray(d.todos) ? d.todos : [],
        reminders: { done: {}, snooze: {}, pushed: {}, ...d.reminders },
        work: { day: String(d.work?.day || ''), ms: Math.max(0, Number(d.work?.ms) || 0), paused: d.work?.paused === true },
        settings: { ...DEFAULTS.settings, ...d.settings },
      };
      // wersja 0.1.6 zapisywała domyślne 20 s; teraz domyślnie jest 10 s
      if (d.work && !('paused' in d.work) && this.data.settings.workIdle === 20) this.data.settings.workIdle = 10;
    } catch {
      fs.copyFileSync(this.file, `${this.file}.uszkodzony-${Date.now()}`);
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
