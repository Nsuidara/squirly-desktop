'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, net, safeStorage, powerMonitor } = require('electron');
const path = require('node:path');
const crypto = require('node:crypto');
const { Store } = require('./store');
const { pending, acknowledge, prune } = require('./reminders');
const { parseEvents, normalizeUrl } = require('./calendar');
const push = require('./push');
const { Notes } = require('./notes');
const { advance } = require('./worktime');

const STRIP_HEIGHT = 520;
const TASKBAR_OVERLAP = 12; // okno zachodzi na pasek zadań, żeby łapki stały na jego krawędzi
const DAY = 86_400_000;
const asset = (f) => path.join(__dirname, '..', 'assets', f);

let store, tray, pet, panel, notes, quick;
let ground = 0;
let petFalling = false;
let dragTimer = null; // wiewiórka jest w rękach albo spada
let petDisplayId = null;
let active = null; // przypomnienie pokazywane w tej chwili
let show = { seq: 0, fetch: null }; // który to już pokaz i skąd wiewiórka bierze karteczkę
let quitting = false;
let testReminder = null;
let pushBusy = false;
let pushRetryAt = 0;
const clock = { last: 0, running: false }; // stoper pracy
const CHARACTERS = { wiewiorka: 'Wiewiórka', pies: 'Piesek' };
let clockSent = '', clockSavedAt = 0;
const calendar = { events: [], status: 'off', error: '', updatedAt: 0 };

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (!argv.includes('--autostart')) openPanel(); });
  app.whenReady().then(start);
}
app.on('window-all-closed', () => {}); // działamy dalej w zasobniku
app.on('before-quit', () => { quitting = true; if (store) store.save(); });

function start() {
  app.setAppUserModelId('pl.wiewiorka.asystent');
  store = new Store(app.getPath('userData'));
  prune(store.data.reminders, Date.now());
  tray = new Tray(nativeImage.createFromPath(asset('icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip('Wiewiórka – asystent');
  tray.on('click', () => openPanel());
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
  registerIpc();
  notes = new Notes({
    createWindow: secureWindow,
    homeDisplay: () => allowedDisplays()[0],
    latest: (id) => store.data.todos.find((t) => t.id === id),
    onReady: () => tick(),
    onMoved: (id, spot) => {
      const t = store.data.todos.find((x) => x.id === id);
      if (t && t.note) { t.note = spot; store.save(); }
    },
  });
  notes.sync(store.data.todos);
  createPet();
  setInterval(() => notes.hover(screen.getCursorScreenPoint()), 150);
  for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) {
    screen.on(e, () => { replacePet(); pushState(); });
  }
  if (!process.argv.includes('--autostart')) openPanel();
  setInterval(tick, 5_000);
  setInterval(workTick, 250);
  setInterval(refreshCalendar, 10 * 60_000);
  refreshCalendar();
}

// ---------- monitory ----------
const displays = () => screen.getAllDisplays().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);

function allowedDisplays() {
  const { monitor } = store.data.settings;
  const all = displays();
  if (monitor === 'all') return all;
  // odłączony monitor: tymczasowo główny, ale ustawienie zostaje
  return [all.find((d) => String(d.id) === monitor) || screen.getPrimaryDisplay()];
}

function currentDisplay() {
  const allowed = allowedDisplays();
  return allowed.find((d) => d.id === petDisplayId) || allowed[0];
}

// Zmiana monitora w trakcie przypomnienia: zacznij pokaz od nowa we właściwym miejscu.
function replacePet() {
  placePet(currentDisplay());
  if (active) { notes.putBack(); active = null; tick(); } else pet.webContents.send('entered', 'any');
}

function placePet(display, full = false) {
  if (!pet || pet.isDestroyed()) return;
  petDisplayId = display.id;
  const a = display.workArea;
  const height = full ? a.height : Math.min(STRIP_HEIGHT, a.height); // pełna wysokość tylko do wspinaczki
  // tylko gdy pod spodem jest pasek, inaczej okno weszłoby na monitor poniżej
  ground = Math.max(0, Math.min(TASKBAR_OVERLAP, display.bounds.y + display.bounds.height - a.y - a.height));
  const b = { x: a.x, y: a.y + a.height - height, width: a.width, height: height + ground };
  pet.webContents.send('ground', ground);
  pet.setBounds(b);
  pet.setBounds(b); // drugi raz: przy różnym skalowaniu monitorów pierwszy wynik bywa zły
}

// ---------- okna ----------
function secureWindow(options) {
  const win = new BrowserWindow({
    icon: asset('icon.ico'),
    ...options,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  return win;
}

function createPet() {
  pet = secureWindow({
    title: 'Wiewiórka', show: false, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, focusable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, enableLargerThanScreen: true,
  });
  pet.setAlwaysOnTop(true, 'floating');
  pet.setIgnoreMouseEvents(true, { forward: true });
  placePet(currentDisplay());
  pet.loadFile(path.join(__dirname, 'pet.html'));
  pet.once('ready-to-show', () => { applyVisibility(); tick(); });
}

function applyVisibility() {
  if (!pet || pet.isDestroyed()) return;
  if (store.data.settings.visible || active) pet.showInactive();
  else { pet.setIgnoreMouseEvents(true, { forward: true }); pet.hide(); }
}

function openPanel() {
  if (!panel || panel.isDestroyed()) {
    panel = secureWindow({ title: 'Wiewiórka', width: 460, height: 680, minWidth: 380, minHeight: 480, show: false, backgroundColor: '#1d1b1a', autoHideMenuBar: true });
    panel.removeMenu();
    panel.loadFile(path.join(__dirname, 'panel.html'));
    panel.once('ready-to-show', () => panel.show());
    panel.on('close', (e) => { if (!quitting) { e.preventDefault(); panel.hide(); } });
  } else {
    if (panel.isMinimized()) panel.restore();
    panel.show();
    panel.focus();
  }
}

// Małe okno z samym formularzem, tuż nad wiewiórką.
function openQuickAdd() {
  if (quick && !quick.isDestroyed()) { quick.focus(); return; }
  const a = (displays().find((d) => d.id === petDisplayId) || currentDisplay()).workArea;
  const c = screen.getCursorScreenPoint();
  const width = 440, height = 304;
  const x = Math.round(Math.min(a.x + a.width - width - 8, Math.max(a.x + 8, c.x - width / 2)));
  const y = Math.round(Math.max(a.y + 8, a.y + a.height - store.data.settings.size - height - 48));
  quick = secureWindow({ title: 'Nowe zadanie', x, y, width, height, useContentSize: true, resizable: false, minimizable: false, maximizable: false, alwaysOnTop: true, show: false, backgroundColor: '#1d1b1a', autoHideMenuBar: true });
  quick.removeMenu();
  quick.loadFile(path.join(__dirname, 'panel.html'), { hash: 'dodaj' });
  quick.once('ready-to-show', () => quick.show());
}

function buildMenu() {
  const s = store.data.settings;
  const pick = (monitor) => () => changeSettings({ monitor });
  return Menu.buildFromTemplate([
    { label: 'Dodaj zadanie', click: () => openQuickAdd() },
    { label: 'Otwórz zadania', click: () => openPanel() },
    {
      label: 'Postać',
      submenu: Object.entries(CHARACTERS).map(([character, label]) => ({ label, type: 'radio', checked: s.character === character, click: () => changeSettings({ character }) })),
    },
    { label: 'Pokazuj postać', type: 'checkbox', checked: s.visible, click: () => changeSettings({ visible: !s.visible }) },
    { type: 'separator' },
    { label: store.data.work.paused ? 'Uruchom stoper' : 'Zatrzymaj stoper', enabled: s.workClock, click: toggleWork },
    { label: 'Wyzeruj stoper', enabled: s.workClock, click: resetWork },
    { label: 'Pokazuj stoper', type: 'checkbox', checked: s.workClock, click: () => changeSettings({ workClock: !s.workClock }) },
    { type: 'separator' },
    {
      label: 'Monitor',
      submenu: [
        { label: 'Główny', type: 'radio', checked: s.monitor === 'primary', click: pick('primary') },
        { label: 'Wszystkie', type: 'radio', checked: s.monitor === 'all', click: pick('all') },
        ...displayList().map((d) => ({ label: d.label, type: 'radio', checked: s.monitor === d.id, click: pick(d.id) })),
      ],
    },
    { type: 'separator' },
    { label: 'Zakończ', click: () => app.quit() },
  ]);
}

// ---------- przypomnienia ----------
function reminderItems() {
  const { todos, settings } = store.data;
  const items = todos.filter((t) => !t.done && t.at).map((t) => ({ id: t.id, title: t.title, body: t.body, at: t.at, lead: t.lead, kind: 'todo' }));
  for (const e of calendar.events) {
    if (!e.allDay) items.push({ id: e.id, title: e.title, at: e.at, lead: settings.calendarLead, kind: 'event' });
  }
  return items;
}

function tick() {
  const due = testReminder ? [testReminder] : pending(reminderItems(), store.data.reminders, Date.now());
  if (!testReminder) pushToPhone(due);
  if (dragTimer) return; // najpierw niech wyląduje
  const next = (active && due.find((r) => r.id === active.id && r.at === active.at)) || due[0] || null;
  const isNew = next && (!active || next.id !== active.id || next.at !== active.at);
  if (isNew && notes.loading(next.id)) return; // karteczka zaraz się pokaże i wywoła tick
  const hadActive = !!active;
  active = next;
  if (!pet || pet.isDestroyed()) return;
  if (isNew || (hadActive && !next)) notes.putBack();
  if (isNew) prepareShow(next);
  if (!next && hadActive) placePet(currentDisplay());
  if (next || hadActive) {
    pet.webContents.send('reminder', next && { ...next, ...show });
    applyVisibility();
  }
}

function prepareShow(r) {
  show = { seq: show.seq + 1, fetch: null };
  const allowed = allowedDisplays();
  const b = notes.boundsOf(r.id);
  const home = b && allowed.find((d) => d.id === screen.getDisplayMatching(b).id); // tylko dozwolone monitory
  if (home) {
    placePet(home, true);
    notes.raise(r.id, true);
    show.fetch = { x: b.x - home.workArea.x, y: b.y - home.workArea.y, width: b.width, height: b.height };
    return;
  }
  const near = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); // tam, gdzie pracujesz
  placePet(allowed.find((d) => d.id === near.id) || currentDisplay());
  if (b) notes.take(r.id);
}

// Telefon dostaje każde przypomnienie raz, także te czekające w kolejce za bieżącym.
async function pushToPhone(due) {
  const { settings, reminders } = store.data;
  if (!settings.pushEnabled || pushBusy || Date.now() < pushRetryAt) return;
  const fresh = due.filter((r) => !reminders.pushed[push.pushKey(r)]);
  if (!fresh.length) return;
  pushBusy = true;
  try {
    for (const r of fresh) {
      await push.send(net.fetch, settings.pushTopic, r);
      reminders.pushed[push.pushKey(r)] = r.at;
      store.save();
    }
  } catch { pushRetryAt = Date.now() + 60_000; } finally { pushBusy = false; }
}

// ---------- stoper pracy ----------
const workState = () => (store.data.settings.workClock ? { seconds: Math.floor(store.data.work.ms / 1000), running: clock.running, paused: store.data.work.paused } : null);

function workTick() {
  const { settings, work } = store.data;
  if (!settings.workClock) { clock.running = false; return; }
  const now = Date.now(), wasRunning = clock.running;
  // system podaje tylko, ile sekund minęło od ostatniego ruchu myszy lub klawisza
  advance(work, clock, now, powerMonitor.getSystemIdleTime(), settings.workIdle);
  if ((wasRunning && !clock.running) || (clock.running && now - clockSavedAt > 60_000)) { clockSavedAt = now; store.save(); }
  sendWork();
}

function sendWork() {
  const s = workState(), key = JSON.stringify(s);
  if (key === clockSent || !pet || pet.isDestroyed()) return;
  clockSent = key;
  pet.webContents.send('work', s);
}

function resetWork() { store.data.work.ms = 0; store.save(); sendWork(); }

// Ręczna pauza trwa, aż ktoś sam wznowi stoper; sam ruch myszy jej nie kończy.
function toggleWork() {
  if (!store.data.settings.workClock) return;
  workTick(); // dolicz czas do tej chwili
  store.data.work.paused = !store.data.work.paused;
  workTick();
  store.save();
  pushState();
}

// ---------- kalendarz ----------
function calendarUrl() {
  const s = store.data.settings.calendarSecret;
  if (!s) return '';
  try { return safeStorage.decryptString(Buffer.from(s, 'base64')); } catch { return ''; }
}

async function fetchCalendar(url) {
  const res = await net.fetch(url, { signal: AbortSignal.timeout(30_000), cache: 'no-store', credentials: 'omit' });
  if (!res.ok) throw new Error(res.status === 404 ? 'Nie znaleziono kalendarza – sprawdź adres.' : `Serwer kalendarza odpowiedział kodem ${res.status}.`);
  const text = await res.text();
  if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) throw new Error('To nie jest adres iCal. Skopiuj „Tajny adres w formacie iCal”.');
  return parseEvents(text, Date.now() - DAY, Date.now() + 30 * DAY);
}

async function refreshCalendar() {
  const secret = store.data.settings.calendarSecret;
  if (!secret) return;
  const url = calendarUrl();
  let events, error = '';
  try {
    if (!url) throw new Error('Nie udało się odczytać zapisanego adresu. Wklej go ponownie.');
    events = await fetchCalendar(url);
  } catch (e) {
    error = e.message.startsWith('net::') || e.name === 'TimeoutError' ? 'Brak połączenia z kalendarzem.' : e.message;
  }
  if (store.data.settings.calendarSecret !== secret) return; // w międzyczasie odłączono lub zmieniono
  if (events) Object.assign(calendar, { events, status: 'ok', error: '', updatedAt: Date.now() });
  else Object.assign(calendar, { status: 'error', error }); // stare wydarzenia zostają
  pushState();
  tick();
}

// ---------- stan i IPC ----------
function displayList() {
  const primary = screen.getPrimaryDisplay().id;
  return displays().map((d, i) => ({
    id: String(d.id),
    label: `Monitor ${i + 1} – ${Math.round(d.size.width * d.scaleFactor)}×${Math.round(d.size.height * d.scaleFactor)}${d.id === primary ? ' (główny)' : ''}`,
  }));
}

const loginArgs = () => (app.isPackaged ? ['--autostart'] : [app.getAppPath(), '--autostart']);

function getState() {
  const { calendarSecret, ...settings } = store.data.settings;
  return {
    todos: store.data.todos,
    settings: { ...settings, autostart: app.getLoginItemSettings({ path: process.execPath, args: loginArgs() }).openAtLogin },
    displays: displayList(),
    ground,
    work: workState(),
    calendar: { ...calendar, connected: !!calendarSecret, events: calendar.events.filter((e) => Math.max(e.end, e.at) >= Date.now()).slice(0, 60) },
  };
}

function pushState() {
  const s = getState();
  for (const w of [panel, pet, quick]) if (w && !w.isDestroyed()) w.webContents.send('state', s);
}

const minutes = (v, fallback) => (Number.isFinite(+v) ? Math.min(10_080, Math.max(0, Math.round(+v))) : fallback);

function changeSettings(patch) {
  const s = store.data.settings;
  if (typeof patch.monitor === 'string') s.monitor = patch.monitor;
  const newCharacter = Object.hasOwn(CHARACTERS, patch.character) && patch.character !== s.character;
  if (newCharacter) s.character = patch.character;
  if (['calm', 'normal', 'lively'].includes(patch.activity)) s.activity = patch.activity;
  if (Number.isFinite(patch.size)) s.size = Math.min(280, Math.max(90, patch.size));
  for (const k of ['visible', 'sound', 'workClock']) if (typeof patch[k] === 'boolean') s[k] = patch[k];
  if (Number.isFinite(patch.workIdle)) s.workIdle = Math.min(3600, Math.max(5, Math.round(patch.workIdle)));
  if ('defaultLead' in patch) s.defaultLead = minutes(patch.defaultLead, 10);
  if ('calendarLead' in patch) s.calendarLead = minutes(patch.calendarLead, 10);
  if (typeof patch.pushEnabled === 'boolean') {
    s.pushEnabled = patch.pushEnabled;
    if (s.pushEnabled && !s.pushTopic) s.pushTopic = push.newTopic();
  }
  if (typeof patch.autostart === 'boolean') {
    app.setLoginItemSettings({ openAtLogin: patch.autostart, path: process.execPath, args: loginArgs() });
  }
  store.save();
  if (newCharacter) pushState(); // najpierw nowe grafiki, potem ewentualny pokaz od początku
  if ('monitor' in patch || (newCharacter && active)) replacePet();
  applyVisibility();
  pushState();
}

function commit() { store.save(); pushState(); notes.sync(store.data.todos); tick(); }

function registerIpc() {
  const handle = (name, fn) => ipcMain.handle(name, (_e, ...args) => fn(...args));

  handle('state:get', getState);
  handle('todo:save', ({ id, title, body, at, lead, pinned }) => {
    title = String(title || '').trim().slice(0, 300);
    if (!title) return;
    const values = { title, body: String(body || '').trim().slice(0, 10_000), at: Number.isFinite(at) ? at : null, lead: minutes(lead, store.data.settings.defaultLead) };
    const existing = store.data.todos.find((t) => t.id === id);
    values.note = pinned ? existing?.note || notes.freeSpot(store.data.todos) : null;
    if (existing) Object.assign(existing, values);
    else store.data.todos.push({ id: crypto.randomUUID(), done: false, createdAt: Date.now(), ...values });
    commit();
  });
  handle('todo:toggle', (id) => {
    const t = store.data.todos.find((x) => x.id === id);
    if (t) { t.done = !t.done; commit(); }
  });
  handle('todo:unpin', (id) => {
    const t = store.data.todos.find((x) => x.id === id);
    if (t) { t.note = null; commit(); }
  });
  handle('todo:delete', (id) => {
    store.data.todos = store.data.todos.filter((t) => t.id !== id);
    commit();
  });
  handle('settings:set', changeSettings);
  handle('work:reset', resetWork);
  handle('work:toggle', toggleWork);

  handle('calendar:connect', async (input) => {
    let url;
    try { url = normalizeUrl(input); } catch (e) { return { error: e.code === 'ERR_INVALID_URL' ? 'To nie wygląda na poprawny adres.' : e.message }; }
    if (!safeStorage.isEncryptionAvailable()) return { error: 'System nie pozwala bezpiecznie zapisać adresu.' };
    try {
      const events = await fetchCalendar(url);
      store.data.settings.calendarSecret = safeStorage.encryptString(url).toString('base64');
      Object.assign(calendar, { events, status: 'ok', error: '', updatedAt: Date.now() });
      commit();
      return {};
    } catch (e) {
      return { error: e.message.startsWith('net::') || e.name === 'TimeoutError' ? 'Brak połączenia z kalendarzem.' : e.message };
    }
  });
  handle('calendar:disconnect', () => {
    store.data.settings.calendarSecret = '';
    Object.assign(calendar, { events: [], status: 'off', error: '', updatedAt: 0 });
    commit();
  });
  handle('calendar:refresh', refreshCalendar);

  handle('reminder:test', () => {
    testReminder = { id: 'test', title: 'To jest próbne przypomnienie', at: Date.now() + 10 * 60_000, lead: 10, kind: 'test', stage: 'lead' };
    tick();
  });
  handle('push:test', async () => {
    const { pushEnabled, pushTopic } = store.data.settings;
    if (!pushEnabled) return { error: 'Najpierw włącz powiadomienia.' };
    try {
      await push.send(net.fetch, pushTopic, { title: 'Wiewiórka działa', at: Date.now(), stage: 'start' });
      return {};
    } catch { return { error: 'Nie udało się wysłać. Sprawdź połączenie z internetem.' }; }
  });
  handle('reminder:answer', (action) => {
    if (!active) return;
    if (active.id === 'test') testReminder = null;
    else {
      acknowledge(store.data.reminders, active, Date.now(), action === 'snooze' ? 10 : 0);
      if (action === 'done') {
        const t = store.data.todos.find((x) => x.id === active.id);
        if (t) t.done = true;
      }
    }
    commit();
  });

  ipcMain.on('pet:mouse', (_e, catching) => {
    if (catching) pet.setIgnoreMouseEvents(false);
    else pet.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on('pet:grabbed', () => { if (active && show.fetch) notes.take(active.id); });
  ipcMain.on('pet:digging', (_e, state) => { if (active && show.fetch) notes.pull(active.id, state === 'sink' ? 'sink' : 'shake'); });
  ipcMain.on('pet:add', () => openQuickAdd());
  ipcMain.on('pet:drag', () => {
    clearInterval(dragTimer);
    placePet(displays().find((d) => d.id === petDisplayId) || currentDisplay(), true);
    // przeniesiona nad inny dozwolony monitor przechodzi na niego
    dragTimer = setInterval(() => {
      const over = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      if (over.id !== petDisplayId && !petFalling && allowedDisplays().some((d) => d.id === over.id)) placePet(over, true);
    }, 80);
  });
  ipcMain.on('pet:drop', () => { petFalling = true; });
  ipcMain.on('pet:landed', () => { clearInterval(dragTimer); dragTimer = null; petFalling = false; if (petDisplayId !== null) placePet(displays().find((d) => d.id === petDisplayId) || currentDisplay()); });
  ipcMain.on('pet:menu', () => buildMenu().popup());
  // wiewiórka wybiegła za krawędź: przejdź na sąsiedni monitor albo zawróć
  ipcMain.on('pet:left', (_e, dir) => {
    const list = allowedDisplays();
    const i = list.findIndex((d) => d.id === petDisplayId);
    const next = list[i + (dir > 0 ? 1 : -1)];
    if (next && !active) {
      placePet(next);
      pet.webContents.send('entered', dir > 0 ? 'left' : 'right');
    } else pet.webContents.send('entered', dir > 0 ? 'right' : 'left');
  });
}
