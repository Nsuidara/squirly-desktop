'use strict';
const $ = (id) => document.getElementById(id);
let todo;
window.api.onNote((t) => {
  todo = t;
  $('text').textContent = t.title;
  $('body').textContent = t.body || '';
  $('body').hidden = !t.body;
  document.body.classList.toggle('long', !!t.body);
  $('when').textContent = t.at ? new Date(t.at).toLocaleString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
});
// obszar przeciągania połyka zdarzenia myszy, dlatego stan "nad karteczką" przysyła proces główny
window.api.onNoteHover((over) => document.body.classList.toggle('over', over));
window.api.onNotePull((state) => { document.body.dataset.pull = state; });
$('done').onclick = () => window.api.toggleTodo(todo.id);
$('off').onclick = () => window.api.unpinTodo(todo.id);
