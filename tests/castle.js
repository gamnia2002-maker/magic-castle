const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');

function castle(storage = new Map()) {
  const env = vm.createContext({
    console, setTimeout, clearTimeout,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  });
  env.window = env;
  for (const file of ['data', 'royal-bank', 'state', 'letters']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../game/js', file + '.js'), 'utf8'), env);
    if (file === 'state') env.PG.UI = { $: () => null };
  }
  return env.PG;
}

module.exports = castle;
