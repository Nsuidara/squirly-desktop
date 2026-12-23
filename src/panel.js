'use strict';
const $ = (id) => document.getElementById(id);
const LEADS = [[0, 'w terminie'], [5, '5 min przed'], [10, '10 min przed'], [15, '15 min przed'], [30, '30 min przed'], [60, 'godzinę przed'], [1440, 'dzień przed']];
for (const id of ['lead', 'defaultLead', 'calendarLead']) for (const [v, t] of LEADS) $(id).add(new Option(t, v));

// okno „Nowe zadanie”: ten sam formularz bez reszty panelu
const quick = location.hash === '#dodaj';
document.body.classList.toggle('quick', quick);
if (quick) {
  document.title = 'Nowe zadanie';
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}
$('title').focus();

let state, editing = null, leadTouched = false;
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function formatWhen(ms, allDay) {
  const d = new Date(ms), day = new Date(d).setHours(0, 0, 0, 0), today = new Date().setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  const name = { '-1': 'wczoraj', 0: 'dzisiaj', 1: 'jutro' }[diff]
    || d.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return allDay ? `${name}, cały dzień` : `${name}, ${d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`;
}

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

// ---------- zakładki ----------
const tabs = [...document.querySelectorAll('[data-tab]')];
for (const b of tabs) b.onclick = () => {
  for (const t of tabs) {
    t.setAttribute('aria-selected', t === b);
    $(`tab-${t.dataset.tab}`).hidden = t !== b;
  }
};

// ---------- zadania ----------
const expanded = new Set(); // id zadań z rozwiniętą notatką

function noteBlock(t) {
  const p = el('p', { className: 'preview', textContent: t.body });
  const box = el('div', { className: 'note' }, p);
  if (t.body.length > 80 || t.body.split('\n').length > 2) {
    const btn = el('button', { className: 'more', onclick: () => { expanded.has(t.id) ? expanded.delete(t.id) : expanded.add(t.id); update(); } });
    const update = () => {
      const open = expanded.has(t.id);
      p.classList.toggle('open', open);
      btn.textContent = open ? 'Zwiń' : 'Pokaż całość';
      btn.setAttribute('aria-expanded', open);
    };
    update();
    box.append(btn);
  }
  return box;
}

function todoRow(t) {
  const text = el('button', { className: 'text', title: 'Edytuj', onclick: () => edit(t) }, t.title);
  if (t.at) text.append(el('small', { className: !t.done && t.at < Date.now() ? 'late' : '', textContent: formatWhen(t.at) }));
  return el('li', { className: 'item' },
    el('input', { type: 'checkbox', checked: t.done, ariaLabel: `Zrobione: ${t.title}`, onchange: () => window.api.toggleTodo(t.id) }),
    el('div', { className: 'main' }, text, ...(t.body ? [noteBlock(t)] : [])),
    el('button', { className: 'del', textContent: 'Usuń', ariaLabel: `Usuń: ${t.title}`, onclick: () => { if (editing === t.id) resetForm(); window.api.deleteTodo(t.id); } }));
}

function edit(t) {
  editing = t.id;
  $('title').value = t.title;
  $('body').value = t.body || '';
  const d = t.at && new Date(t.at);
  $('date').value = d ? isoDay(d) : '';
  $('time').value = d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
  $('lead').value = t.lead;
  $('pinned').checked = !!t.note;
  $('save').textContent = 'Zapisz zmiany';
  $('cancel').hidden = false;
  scrollTo(0, 0);
  $('title').focus();
}

function resetForm() {
  editing = null;
  leadTouched = false;
  $('form').reset();
  $('lead').value = state.settings.defaultLead;
  $('save').textContent = 'Dodaj zadanie';
  $('cancel').hidden = true;
}
$('cancel').onclick = resetForm;
$('lead').onchange = () => { leadTouched = true; };

for (const b of document.querySelectorAll('[data-in]')) b.onclick = () => {
  const d = new Date();
  if (b.dataset.in === 'tomorrow') { d.setDate(d.getDate() + 1); d.setHours(9, 0); }
  else { d.setMinutes(d.getMinutes() + +b.dataset.in); $('lead').value = 0; leadTouched = true; } // „przypomnij za…” = dokładnie wtedy
  $('date').value = isoDay(d);
  $('time').value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function readWhen() {
  const date = $('date').value, time = $('time').value;
  if (!date && !time) return null;
  const at = new Date(`${date || isoDay(new Date())}T${time || '09:00'}`);
  if (!date && at < Date.now()) at.setDate(at.getDate() + 1); // sama godzina, która już minęła = jutro
  return at.getTime();
}

$('body').onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) $('form').requestSubmit(); };
$('form').onsubmit = async (e) => {
  e.preventDefault();
  if (!$('title').value.trim()) return;
  await window.api.saveTodo({ id: editing, title: $('title').value, body: $('body').value, at: readWhen(), lead: +$('lead').value, pinned: $('pinned').checked });
  if (quick) return close();
  resetForm();
  $('title').focus();
};

// ---------- kalendarz ----------
$('calForm').onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.submitter || $('calForm').querySelector('button');
  btn.disabled = true;
  $('calError').textContent = '';
  const { error } = await window.api.connectCalendar($('calUrl').value);
  btn.disabled = false;
  if (error) $('calError').textContent = error;
  else $('calUrl').value = '';
};
$('calOff').onclick = () => window.api.disconnectCalendar();
$('calRefresh').onclick = async () => {
  $('calRefresh').disabled = true;
  await window.api.refreshCalendar();
  $('calRefresh').disabled = false;
};

// ---------- ustawienia ----------
for (const id of ['character', 'monitor', 'activity']) $(id).onchange = () => window.api.setSettings({ [id]: $(id).value });
for (const id of ['defaultLead', 'calendarLead', 'size', 'workIdle']) $(id).onchange = () => window.api.setSettings({ [id]: +$(id).value });
for (const id of ['visible', 'sound', 'workClock', 'autostart', 'pushEnabled']) $(id).onchange = () => window.api.setSettings({ [id]: $(id).checked });
$('workToggle').onclick = () => window.api.toggleWork();
$('workReset').onclick = () => window.api.resetWork();
$('test').onclick = () => window.api.testReminder();
$('pushTest').onclick = async () => {
  $('pushTest').disabled = true;
  const { error } = await window.api.testPush();
  $('pushResult').textContent = error || 'Wysłane. Powiadomienie powinno zaraz pojawić się na telefonie.';
  $('pushTest').disabled = false;
};

// ---------- rysowanie ----------
function render(s) {
  const first = !state;
  state = s;
  const open = s.todos.filter((t) => !t.done).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.createdAt - b.createdAt);
  const done = s.todos.filter((t) => t.done).reverse();
  $('todos').replaceChildren(...open.map(todoRow));
  $('empty').hidden = open.length > 0;
  $('doneBox').hidden = !done.length;
  $('doneBox').firstElementChild.textContent = `Zrobione (${done.length})`;
  $('doneList').replaceChildren(...done.map(todoRow));

  const c = s.calendar;
  $('connect').hidden = c.connected;
  $('connected').hidden = !c.connected;
  $('calStatus').textContent = c.updatedAt ? `Odświeżono ${formatWhen(c.updatedAt)}` : c.error ? '' : 'Pobieram wydarzenia…';
  if (c.connected) $('calError').textContent = c.error;
  else if (!first && !c.error) $('calError').textContent = '';
  $('events').replaceChildren(...c.events.map((e) => el('li', { className: 'item' }, el('div', { className: 'text' }, e.title, el('small', { textContent: formatWhen(e.at, e.allDay) })))));
  $('noEvents').hidden = c.events.length > 0 || c.status !== 'ok';

  const o = s.settings;
  $('monitor').replaceChildren(new Option('Główny monitor', 'primary'), new Option('Wszystkie monitory', 'all'), ...s.displays.map((d) => new Option(d.label, d.id)));
  if (![...$('monitor').options].some((x) => x.value === o.monitor)) $('monitor').add(new Option('Odłączony monitor (na razie główny)', o.monitor));
  for (const id of ['character', 'monitor', 'activity', 'defaultLead', 'calendarLead', 'size', 'workIdle']) $(id).value = o[id];
  for (const id of ['visible', 'sound', 'workClock', 'autostart', 'pushEnabled']) $(id).checked = o[id];
  $('workIdle').disabled = $('workReset').disabled = $('workToggle').disabled = !o.workClock;
  $('workToggle').textContent = s.work?.paused ? 'Uruchom stoper' : 'Zatrzymaj stoper';
  $('pushMore').hidden = !o.pushEnabled;
  $('topic').textContent = o.pushTopic;
  if (!editing && !leadTouched) $('lead').value = o.defaultLead;
}
window.api.onState(render);
window.api.getState().then(render);
setInterval(() => state && render(state), 60_000);
