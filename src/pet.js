'use strict';
const $ = (id) => document.getElementById(id);
const pet = $('pet'), flip = $('flip'), body = $('body'), bubble = $('bubble');
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const REST = { calm: [40, 100], normal: [12, 35], lively: [3, 9] }; // sekundy odpoczynku
let settings = { size: 170, character: 'wiewiorka', activity: 'normal', monitor: 'primary' };
let frames = {};      // nazwa pozy -> <img>
let runFrames = [], climbFrames = [], digFrames = [];
const characters = {}; // nazwa postaci -> { nazwa pozy: <img> }
let shown = null;

let y = 0; // wysokość nad paskiem zadań podczas wspinaczki
let x = 200, dir = -1, target = null, mode = 'rest';
let restUntil = performance.now() + 2500, phase = 0;
let holding = false; // czy ma już karteczkę w łapce
let reminder = null, hovering = false, waiting = false;
let mouse = null, catching = false;

function show(name) {
  const img = frames[name] || frames.idle;
  if (img === shown) return;
  shown?.classList.remove('on');
  img.classList.add('on');
  shown = img;
}

function setMode(next) {
  mode = next;
  // własne grafiki machania mają karteczkę narysowaną, a w biegu łapka jest gdzie indziej
  const ownArt = (next === 'run' && runFrames.length) || ((next === 'wave' || next === 'slide') && frames.wave_1) || next === 'fetch';
  body.className = [next, reminder && holding && !ownArt ? 'carry' : ''].join(' ');
  body.style.transform = '';
  pet.dataset.mode = next;
  $('zzz').className = next === 'sleep' ? (dir > 0 ? 'on right' : 'on') : '';
  if (next !== 'run' && next !== 'climb' && next !== 'slide' && next !== 'dig') show(next === 'fetch' ? 'fetch' : next === 'fall' && frames.run_1 ? 'run_1' : next === 'sleep' ? 'sleep' : next === 'wave' ? 'wave_1' : 'idle');
}

const maxX = () => Math.max(0, innerWidth - settings.size);

function runTo(t) { target = t; phase = 0; setMode('run'); }

function rest() {
  const [a, b] = REST[settings.activity] || REST.normal;
  const seconds = rand(a, b);
  restUntil = performance.now() + seconds * 1000;
  setMode(frames.sleep && seconds > 25 && Math.random() < .6 ? 'sleep' : 'rest');
}

function place() {
  pet.style.transform = `translate(${x}px, ${-y}px)`;
  flip.style.transform = dir > 0 ? 'scaleX(-1)' : ''; // grafiki patrzą w lewo
}

// Animacja klatkowa tylko w biegu; w spoczynku pracuje samo CSS i pętla śpi.
let last = 0;
function step(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0);
  last = now;
  if (mode === 'run' && !waiting && !(hovering && !reminder)) {
    const speed = settings.size * (reminder ? 2.6 : 1.7);
    dir = target > x ? 1 : -1;
    x += dir * speed * dt;
    phase += dt * (reminder ? 3.1 : 2.4);
    if (runFrames.length) show(runFrames[Math.floor(phase * runFrames.length) % runFrames.length]);
    else show('idle');
    const amp = runFrames.length ? 0 : .13; // klatki mają własny ruch, łapki zostają na pasku
    const hop = Math.abs(Math.sin(phase * Math.PI));
    const tilt = digFrames.length ? Math.sin(phase * Math.PI * 2) * 2 : runFrames.length ? 0 : Math.cos(phase * Math.PI * 2) * 5;
    const squash = runFrames.length ? 0 : (1 - hop) * .06;
    body.style.transform = `translateY(${-hop * amp * settings.size}px) rotate(${tilt}deg) scale(${1 + squash}, ${1 - squash})`;
    if ((target - x) * dir <= 0) {
      x = target;
      arrived();
    }
    place();
    hitTest();
  }
  if (mode === 'climb' || mode === 'slide') climbStep(dt);
  if (mode === 'dig' || mode === 'fetch') digStep(dt);
  if (mode === 'held') heldStep(dt);
  if (mode === 'fall') fallStep(dt);
  if (moving()) requestAnimationFrame(step);
}
const moving = () => ['run', 'climb', 'slide', 'dig', 'fetch', 'held', 'fall'].includes(mode);

// ---------- przenoszenie myszką ----------
let grab = null; // { sx, sy: kursor na ekranie, ox, oy: gdzie złapana, started }
let tilt = 0, fallSpeed = 0;

function heldStep(dt) {
  const s = settings.size, before = x;
  x = clamp(grab.sx - screenX - grab.ox, 0, maxX());
  y = clamp(screenY + innerHeight - grab.sy - grab.oy, 0, Math.max(0, innerHeight - s));
  const wanted = clamp((x - before) / (dt || .016) / s * -6, -28, 28); // buja się za ruchem
  tilt += (wanted - tilt) * Math.min(1, dt * 9);
  body.style.transform = `rotate(${tilt}deg)`;
  place();
}

function fallStep(dt) {
  const s = settings.size;
  fallSpeed += s * 20 * dt;
  y -= fallSpeed * dt;
  if (y <= 0) {
    y = 0;
    const hit = Math.min(1, fallSpeed / (s * 10));
    window.api.landed();
    if (reminder) present(true); else rest();
    body.animate([{ transform: `scale(${1 + .16 * hit}, ${1 - .26 * hit})` }, { transform: `scale(${1 - .05 * hit}, ${1 + .07 * hit})`, offset: .55 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
  }
  place();
  hitTest();
}

function release() {
  if (!grab) return;
  const started = grab.started;
  grab = null;
  $('hitbox').classList.remove('held');
  if (!started) { hitTest(); return; }
  fallSpeed = 0;
  window.api.drop();
  setMode('fall');
}

$('hitbox').onpointerdown = (e) => {
  if (e.button !== 0) return;
  $('hitbox').setPointerCapture(e.pointerId);
  grab = { sx: e.screenX, sy: e.screenY, fromX: e.screenX, fromY: e.screenY, started: false };
};
// Nasłuch na całym oknie: przy powiększaniu okna system potrafi odebrać przechwycenie myszy.
addEventListener('pointermove', (e) => {
  if (!grab) return;
  if (!(e.buttons & 1)) return release(); // puszczenie umknęło poza oknem
  grab.sx = e.screenX;
  grab.sy = e.screenY;
  if (grab.started || Math.hypot(grab.sx - grab.fromX, grab.sy - grab.fromY) < 6) return;
  if (!['rest', 'sleep', 'wave', 'fall'].includes(mode) && !(mode === 'run' && !reminder)) return; // nie w trakcie akcji z karteczką
  grab.ox = grab.fromX - screenX - x;
  grab.oy = screenY + innerHeight - grab.fromY - y;
  grab.started = true;
  waiting = false;
  tilt = 0;
  bubble.hidden = true;
  closeClock();
  $('hitbox').classList.add('held');
  window.api.drag(); // okno rośnie na cały ekran
  const wasMoving = moving();
  setMode('held');
  if (!wasMoving) wake();
});
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
$('hitbox').onlostpointercapture = (e) => {
  if (grab) try { $('hitbox').setPointerCapture(e.pointerId); } catch { /* wystarczy nasłuch na oknie */ }
};

// ---------- wspinaczka po karteczkę ----------
const STRIDE = .208; // droga na jeden cykl łapek (ułamek wielkości): chwytająca łapka stoi wtedy na linie
const ROPE_AT = .297; // gdzie na klatkach climb_* przebiega lina (ułamek szerokości, od lewej)
const ropeX = () => reminder.fetch.x + reminder.fetch.width / 2;

// Skąd i w którą stronę się wspinać, żeby łapki trafiły w linę i nic nie wyszło za ekran.
function climbSpot() {
  const s = settings.size, at = digFrames.length ? DIG_AT : ROPE_AT;
  if (!frames.climb_1 && !digFrames.length) return { x: clamp(ropeX() - s / 2, 0, maxX()), dir };
  const left = ropeX() - at * s; // patrzy w lewo, lina (albo dołek) po lewej
  return left <= maxX() ? { x: left, dir: -1 } : { x: ropeX() - (1 - at) * s, dir: 1 };
}

const climbTop = () => Math.max(0, innerHeight - reminder.fetch.y - reminder.fetch.height * .5 - settings.size * .6);

function startClimb() {
  phase = 0;
  dir = climbSpot().dir;
  $('rope').style.left = `${ropeX()}px`;
  $('rope').style.top = `${reminder.fetch.y + reminder.fetch.height * .5}px`;
  $('rope').hidden = false;
  setMode('climb');
}

function climbStep(dt) {
  const s = settings.size, up = mode === 'climb';
  if (up) {
    if (climbFrames.length) {
      const dy = s * 1.15 * dt * (.7 + .5 * Math.abs(Math.sin(phase * Math.PI * 2))); // mocniej w połowie chwytu
      y += dy;
      phase += dy / (STRIDE * s);
      show(climbFrames[Math.floor(phase * climbFrames.length) % climbFrames.length]);
      body.style.transform = `rotate(${Math.sin(phase * Math.PI * 2) * 1.5}deg)`;
    } else {
      phase += dt * 2.6;
      y += s * 2.1 * dt * (.35 + Math.abs(Math.sin(phase * Math.PI)));
      body.style.transform = `rotate(${Math.sin(phase * Math.PI * 2) * 6}deg)`;
    }
    if (y >= climbTop()) {
      y = climbTop();
      holding = true;
      x = clamp(ropeX() - s / 2, 0, maxX()); // zjeżdża przodem, środkiem na linie
      window.api.grabbed();
      setMode('slide');
    }
  } else {
    show(holding && frames.wave_1 ? 'wave_1' : 'idle');
    y -= s * 4.2 * dt;
    body.style.transform = 'rotate(-4deg)';
    if (y <= 0) { y = 0; landed(); }
  }
  place();
  hitTest();
}

// ---------- kopanie po karteczkę ----------
const DIG_AT = .275; // gdzie na klatkach dig_* kopią łapki (ułamek szerokości, od lewej)
const DIG = { sink: 1.5, done: 2.3, fetch: 1.1 }; // sekundy: karteczka znika, koniec kopania, pokazanie zdobyczy
let digTime = 0, dirtDue = 0, sunk = false;

function startDig() {
  digTime = dirtDue = 0;
  sunk = false;
  dir = climbSpot().dir;
  const hole = $('hole');
  hole.style.left = `${ropeX()}px`;
  hole.className = dir > 0 ? 'right' : '';
  hole.style.setProperty('--open', 0);
  hole.hidden = false;
  window.api.digging('shake');
  setMode('dig');
}

function digStep(dt) {
  digTime += dt;
  if (mode === 'dig') {
    show(digFrames[Math.floor(digTime * 13) % digFrames.length]);
    $('hole').style.setProperty('--open', Math.min(1, .25 + digTime / DIG.sink).toFixed(3));
    for (dirtDue += dt * 42; dirtDue >= 1; dirtDue--) throwDirt();
    if (!sunk && digTime >= DIG.sink) { sunk = true; window.api.digging('sink'); }
    if (digTime >= DIG.done) {
      digTime = 0;
      holding = true;
      window.api.grabbed();
      setMode('fetch');
    }
  } else {
    // wyciąga karteczkę z dołka: głowa w górę, małe otrząśnięcie
    const up = Math.min(1, digTime / .25);
    body.style.transform = `rotate(${up * 7 + Math.sin(digTime * 26) * 2.5 * Math.max(0, 1 - digTime / .8)}deg)`;
    if (digTime >= DIG.fetch) { endDig(); present(); }
  }
  place();
  hitTest();
}

function endDig() {
  $('hole').classList.add('closing');
  setTimeout(() => { if (mode !== 'dig' && mode !== 'fetch') $('hole').hidden = true; }, 500);
  window.api.landed();
}

// Grudka ziemi leci łukiem do tyłu, za pieska.
function throwDirt() {
  const s = settings.size, el = document.createElement('div'), size = s * rand(.025, .06);
  el.className = 'dirt';
  el.style.cssText = `left:${ropeX()}px;bottom:${s * .03}px;width:${size}px;height:${size * rand(.7, 1)}px;background:${['#6f4a2c', '#8a5f3b', '#4b2f1b'][Math.floor(rand(0, 3))]}`;
  document.body.append(el);
  const far = -dir * s * rand(.25, 1.15), high = s * rand(.25, .75), steps = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    steps.push({ transform: `translate(${far * t}px, ${-high * 4 * t * (1 - t)}px) rotate(${t * 400}deg)`, opacity: t > .9 ? 0 : 1 });
  }
  el.animate(steps, { duration: rand(420, 700) }).onfinish = () => el.remove();
}

function landed() {
  $('rope').hidden = true;
  window.api.landed();
  if (!reminder) rest();
  else if (holding) present();
  else begin();
}

function begin() { // przybiega pod karteczkę albo na środek; jeśli już tam jest, bierze rozbieg
  const f = reminder.fetch;
  holding = !f;
  const goal = f ? climbSpot().x : maxX() / 2;
  if (Math.abs(goal - x) > innerWidth * .4 || x < 0 || x > maxX()) x = clamp(goal + (x > goal ? 1 : -1) * innerWidth * .4, 0, maxX());
  if (Math.abs(goal - x) < 5) x = goal > maxX() / 2 ? goal - settings.size : goal + settings.size;
  const wasMoving = moving();
  runTo(goal);
  if (!wasMoving) wake();
}

function wake() { last = performance.now(); requestAnimationFrame(step); }

function arrived() {
  if (reminder) return reminder.fetch && !holding ? (digFrames.length ? startDig() : startClimb()) : present();
  if (x < 0 || x > maxX()) { waiting = true; window.api.leftScreen(dir); return; }
  rest();
}

function wander() {
  if (settings.monitor === 'all' && Math.random() < .35) runTo(Math.random() < .5 ? -settings.size * 1.2 : innerWidth + settings.size * .2);
  else {
    let t = rand(0, maxX());
    if (Math.abs(t - x) < settings.size) t = x > maxX() / 2 ? rand(0, maxX() / 3) : rand(maxX() * 2 / 3, maxX());
    runTo(t);
  }
  wake();
}

setInterval(() => {
  if (reminder || hovering) return;
  if ((mode === 'rest' || mode === 'sleep') && performance.now() > restUntil) wander();
}, 500);

setInterval(() => { // mruganie
  if (mode !== 'rest' || !frames.blink) return;
  show('blink');
  setTimeout(() => { if (mode === 'rest') show('idle'); }, 140);
}, 4300);

const WAVE = ['wave_1', 'wave_2', 'wave_1', 'wave_2', 'wave_1', 'wave_2', 'wave_blink', 'wave_2', 'wave_blink', 'wave_2'];
let waveStep = 0;
setInterval(() => { // machanie, co jakiś czas z radosnym zmrużeniem oczu
  if (mode !== 'wave' || !frames.wave_2) return;
  const name = WAVE[++waveStep % WAVE.length];
  show(frames[name] ? name : 'wave_1');
}, 260);

// ---------- przypomnienie ----------
const verb = (r) => (r.kind === 'event' ? 'Zaczyna się' : 'Trzeba to zrobić');
function whenText(r) {
  const min = Math.round((r.at - Date.now()) / 60000);
  const d = new Date(r.at);
  const time = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  if (min > 0) {
    const h = Math.floor(min / 60), m = min % 60;
    const left = h >= 48 ? `${Math.round(h / 24)} dni` : [h && `${h} godz.`, m && `${m} min`].filter(Boolean).join(' ');
    return `${verb(r)} za ${left} (o ${time})`;
  }
  if (min > -2) return `${verb(r)} teraz (${time})`;
  const today = d.toDateString() === new Date().toDateString();
  return `Termin minął: ${today ? time : d.toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;
}

function present(quiet) {
  setMode('wave');
  dir = -1;
  place();
  bubble.hidden = false;
  layoutBubble();
  hitTest();
  if (settings.sound && !quiet) chime();
}

// Dwa ciche, miękkie dźwięki; bez plików audio.
function chime() {
  const ctx = new AudioContext();
  [[659.25, 0], [987.77, .14]].forEach(([freq, delay]) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + .03 + delay;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.12, t + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, t + .7);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + .75);
  });
  setTimeout(() => ctx.close(), 1500);
}

function layoutBubble() {
  const s = settings.size, center = x + s / 2, w = bubble.offsetWidth;
  const left = clamp(center - w * .5, 8, innerWidth - w - 8);
  bubble.style.left = `${left}px`;
  bubble.style.bottom = `${s * .84}px`;
  $('tail').style.left = `${clamp(center - s * .1 - left - 7, 16, w - 30)}px`;
}

window.api.onReminder((r) => {
  const same = r && reminder && r.seq === reminder.seq;
  reminder = r;
  if (!r) {
    bubble.hidden = true;
    holding = false;
    if (mode === 'dig' || mode === 'fetch') { endDig(); rest(); }
    else if (y > 0) setMode('slide');
    else if (mode === 'wave' || mode === 'run') { x = clamp(x, 0, maxX()); rest(); }
    hitTest();
    return;
  }
  $('title').textContent = r.title;
  $('text').textContent = r.body || '';
  $('text').hidden = !r.body;
  $('when').textContent = whenText(r);
  $('done').hidden = r.kind !== 'todo';
  $('done').style.display = r.kind === 'todo' ? '' : 'none';
  $('snooze').style.display = r.kind === 'test' ? 'none' : '';
  if (same) { if (!bubble.hidden) layoutBubble(); return; }
  bubble.hidden = true;
  waiting = false;
  $('hole').hidden = true;
  if (y > 0) { holding = false; setMode('slide'); } // najpierw na ziemię
  else begin();
});
$('done').onclick = () => window.api.answer('done');
$('snooze').onclick = () => window.api.answer('snooze');
$('ok').onclick = () => window.api.answer('ok');

// ---------- mysz: okno łapie kliknięcia tylko nad wiewiórką i dymkiem ----------
function hitTest() {
  if (grab) return; // w trakcie przenoszenia mysz jest nasza
  const el = mouse && document.elementFromPoint(mouse.x, mouse.y);
  const hit = el?.closest('.hit');
  const onPet = hit?.id === 'hitbox' || hit?.id === 'clock';
  openClock(onPet);
  hovering = onPet || clockOpen(); // nie ucieka, gdy sięgasz do przycisków
  if (!!hit !== catching) { catching = !!hit; window.api.catchMouse(catching); }
}
addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; hitTest(); });
document.addEventListener('mouseleave', () => { mouse = null; hitTest(); });
$('hitbox').ondblclick = () => window.api.addTask(); // pojedynczy klik celowo nic nie robi
$('hitbox').oncontextmenu = (e) => { e.preventDefault(); window.api.openMenu(); };

// ---------- monitory i ustawienia ----------
window.api.onEntered((side) => {
  waiting = false;
  if (reminder) return;
  const wasRunning = mode === 'run';
  if (side === 'any') { x = clamp(x, 0, maxX()); place(); rest(); return; }
  x = side === 'left' ? -settings.size : innerWidth;
  runTo(side === 'left' ? rand(maxX() * .1, maxX() * .6) : rand(maxX() * .4, maxX() * .9));
  place();
  if (!wasRunning) wake();
});

// Stoper pracy: czas liczy proces główny, tu tylko napis.
function showWork(w) {
  $('clock').hidden = !w;
  if (!w) return;
  const two = (n) => String(n).padStart(2, '0');
  $('clock').classList.toggle('paused', !w.running);
  const label = w.paused ? 'Uruchom stoper' : 'Zatrzymaj stoper';
  if ($('clockToggle').title !== label) {
    $('clockToggle').title = label;
    $('clockToggle').setAttribute('aria-label', label);
    $('clockToggle').querySelector('path').setAttribute('d', w.paused ? 'M4 2.5v11l9-5.5z' : 'M4 3h3v10H4zM9 3h3v10H9z');
  }
  $('clock').querySelector('span').textContent = `${Math.floor(w.seconds / 3600)}:${two(Math.floor(w.seconds / 60) % 60)}:${two(w.seconds % 60)}`;
}
window.api.onWork(showWork);
$('clockToggle').onclick = () => window.api.toggleWork();
$('clockReset').onclick = () => window.api.resetWork();

// Przyciski stopera widać po najechaniu na wiewiórkę; chwila zwłoki pozwala na nie zjechać.
let clockTimer = 0;
const clockOpen = () => $('clock').classList.contains('open');
function openClock(on) {
  if (on) {
    clearTimeout(clockTimer);
    clockTimer = 0;
    if (clockOpen() || $('clock').hidden) return;
    $('clock').classList.add('open');
    const r = $('clock').getBoundingClientRect(); // przy krawędzi ekranu przesuń do środka
    $('clock').style.marginLeft = `${clamp(0, 4 - r.left, innerWidth - 4 - r.right)}px`;
  } else if (clockOpen() && !clockTimer) clockTimer = setTimeout(closeClock, 700);
}
function closeClock() {
  clearTimeout(clockTimer);
  clockTimer = 0;
  $('clock').classList.remove('open');
  $('clock').style.marginLeft = '';
  hitTest();
}

function useCharacter(name) {
  frames = characters[name] || characters.wiewiorka;
  const pick = (start) => Object.keys(frames).filter((n) => n.startsWith(start));
  climbFrames = pick('climb_');
  digFrames = pick('dig_');
  runFrames = pick('run_');
  // bez czwartej klatki wracamy przez drugą: wyciągnięta, lądowanie, skulona, wybicie
  if (runFrames.length === 3) runFrames.push(runFrames[1]);
  pet.dataset.character = name;
  if (!moving()) setMode(mode);
}

function apply(state) {
  showWork(state.work);
  settings = state.settings;
  if (characters[settings.character] !== frames) useCharacter(settings.character);
  document.documentElement.style.setProperty('--s', `${settings.size}px`);
  setGround(state.ground);
  if (mode !== 'run') { x = clamp(x, 0, maxX()); place(); }
  if (!bubble.hidden) layoutBubble();
}
addEventListener('resize', () => {
  if (mode !== 'run') x = clamp(x, 0, maxX());
  else if (!waiting && target >= 0 && target <= innerWidth) target = clamp(target, 0, maxX());
  place();
  if (!bubble.hidden) layoutBubble();
});
const setGround = (px) => document.documentElement.style.setProperty('--ground', `${px}px`);
window.api.onGround(setGround);
window.api.onState(apply);

(async () => {
  for (const name of ['wiewiorka', 'pies']) {
    const dir = `../assets/sprites/${name}`, set = characters[name] = {};
    for (const n of await (await fetch(`${dir}/sprites.json`)).json()) {
      const img = new Image();
      img.src = `${dir}/${n}.png`;
      img.draggable = false;
      $('frames').append(img);
      set[n] = img;
    }
  }
  apply(await window.api.getState());
  if (mode !== 'run') setMode(mode);
  place();
})();
