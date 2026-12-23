'use strict';
// Po udanym buildzie zostawia w dist/ tylko instalator bieżącej wersji.
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const dist = path.join(__dirname, '..', 'dist');
const current = `Wiewiorka-instalator-${version}.exe`;
if (!fs.existsSync(path.join(dist, current))) {
  console.error(`Brak ${current}, starszych wersji nie usuwam.`);
  process.exit(1);
}
for (const f of fs.readdirSync(dist)) {
  if (/^Wiewiorka-instalator-\d+\.\d+\.\d+\.exe(\.blockmap)?$/.test(f) && !f.startsWith(current)) {
    fs.unlinkSync(path.join(dist, f));
    console.log(`Usunięto ${f}`);
  }
}
