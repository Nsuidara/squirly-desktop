'use strict';
// Karteczki na pulpicie: jedno małe okno na zadanie, zwykły poziom (nie zasłaniają pracy).
const { screen } = require('electron');
const path = require('node:path');

const W = 260, H = 220, GAP = 12;

class Notes {
  constructor({ createWindow, onMoved, onReady, homeDisplay, latest }) {
    Object.assign(this, { createWindow, onMoved, onReady, homeDisplay, latest });
    this.windows = new Map(); // id zadania -> okno
    this.taken = null;        // karteczka, którą trzyma wiewiórka
  }

  freeSpot(todos) {
    const a = this.homeDisplay().workArea;
    const used = todos.filter((t) => t.note && !t.done).map((t) => t.note);
    for (let x = a.x + a.width - W - GAP; x >= a.x; x -= W + GAP) {
      for (let y = a.y + GAP; y + H < a.y + a.height * .7; y += H + GAP) {
        if (!used.some((n) => Math.abs(n.x - x) < W && Math.abs(n.y - y) < H)) return { x, y };
      }
    }
    return { x: a.x + 40, y: a.y + 40 };
  }

  // Gdy monitor jest odłączony, karteczka pokazuje się na głównym, ale zapisane miejsce zostaje.
  visibleSpot({ x, y }) {
    const inside = screen.getAllDisplays().some(({ workArea: a }) => x + W / 2 >= a.x && x + W / 2 <= a.x + a.width && y >= a.y - 5 && y + 30 <= a.y + a.height);
    if (inside) return { x, y };
    const a = screen.getPrimaryDisplay().workArea;
    return { x: a.x + a.width - W - 40, y: a.y + 40 };
  }

  sync(todos) {
    const wanted = new Map(todos.filter((t) => t.note && !t.done).map((t) => [t.id, t]));
    for (const [id, win] of this.windows) {
      if (!wanted.has(id)) { this.windows.delete(id); if (!win.isDestroyed()) win.destroy(); }
    }
    for (const [id, todo] of wanted) {
      let win = this.windows.get(id);
      if (!win) win = this.open(todo);
      else win.webContents.send('note', todo);
      if (this.taken === id) win.hide();
      else if (win.ready && !win.isVisible()) win.showInactive();
    }
  }

  open(todo) {
    const win = this.createWindow({
      ...this.visibleSpot(todo.note), width: W, height: H, title: 'Karteczka', show: false, frame: false, transparent: true,
      resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    });
    this.windows.set(todo.id, win);
    win.todoId = todo.id;
    win.loadFile(path.join(__dirname, 'note.html'));
    win.once('ready-to-show', () => { win.ready = true; if (this.taken !== todo.id) win.showInactive(); this.onReady(); });
    win.webContents.on('did-finish-load', () => win.webContents.send('note', this.latest(todo.id) || todo));
    win.on('moved', () => { const { x, y } = win.getBounds(); this.onMoved(todo.id, { x, y }); });
    return win;
  }

  loading(id) { const win = this.windows.get(id); return !!win && !win.ready; }

  boundsOf(id) {
    const win = this.windows.get(id);
    return win && win.ready && !win.isDestroyed() ? win.getBounds() : null;
  }

  // Które okno jest pod kursorem (do pokazania przycisków).
  hover(point) {
    for (const win of this.windows.values()) {
      if (win.isDestroyed() || !win.isVisible()) continue;
      const b = win.getBounds();
      const over = point.x >= b.x && point.x < b.x + b.width && point.y >= b.y && point.y < b.y + b.height;
      if (over !== !!win.over) { win.over = over; win.webContents.send('note:hover', over); }
    }
  }

  // Na czas wspinaczki karteczka wychodzi nad inne okna, żeby było widać, po co wiewiórka idzie.
  raise(id, on) { this.windows.get(id)?.setAlwaysOnTop(on, 'floating'); }

  // Piesek kopie: karteczka się trzęsie ('shake'), potem wpada pod ziemię ('sink').
  pull(id, state) { this.windows.get(id)?.webContents.send('note:pull', state); }

  take(id) { this.taken = id; this.windows.get(id)?.hide(); }

  putBack() {
    const win = this.windows.get(this.taken);
    this.taken = null;
    for (const w of this.windows.values()) { w.setAlwaysOnTop(false); w.webContents.send('note:pull', ''); }
    win?.showInactive();
  }
}

module.exports = { Notes };
