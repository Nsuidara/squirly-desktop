'use strict';
const crypto = require('node:crypto');

const SERVER = 'https://ntfy.sh/';
const newTopic = () => `wiewiorka-${crypto.randomBytes(12).toString('hex')}`;
const pushKey = (r) => `${r.id}|${r.at}|${r.stage}`;

// Temat i treść idą w ciele żądania, a nie w adresie.
function message(topic, r) {
  const time = new Date(r.at).toLocaleString('pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return { topic, title: r.title, message: r.stage === 'start' ? `Termin: ${time}` : `Zbliża się: ${time}`, tags: ['chipmunk'], priority: 4 };
}

async function send(fetch, topic, r) {
  const res = await fetch(SERVER, { method: 'POST', body: JSON.stringify(message(topic, r)), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`ntfy odpowiedziało kodem ${res.status}`);
}

module.exports = { send, message, newTopic, pushKey };
