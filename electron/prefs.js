const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = { remote: false };

const file = () => path.join(app.getPath('userData'), 'prefs.json');

let cache = null;

function get() {
  if (!cache) {
    try {
      cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), 'utf8')) };
    } catch {
      cache = { ...DEFAULTS };
    }
  }
  return cache;
}

function set(patch) {
  const next = { ...get() };
  if (typeof patch?.remote === 'boolean') next.remote = patch.remote;
  cache = next;
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(next));
  return next;
}

module.exports = { get, set };
