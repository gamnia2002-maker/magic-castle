// node --test tests/letters.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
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
  for (const file of ['data', 'state', 'letters']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../game/js', file + '.js'), 'utf8'), env);
    if (file === 'state') env.PG.UI = { $: () => null };
  }
  return env.PG;
}

test('v1.8 stays in slot 1 and imports never overwrite an occupied slot', () => {
  const db = new Map();
  const { State: s, DATA: d, util } = castle(db);
  const old = util.fresh('星語');
  delete old.letters;
  delete old.compact;
  db.set(d.CONFIG.saveKey, JSON.stringify(old));
  assert.ok(s.load());
  assert.equal(s.get().letters.length, 0);
  assert.equal(s.get().compact, false);
  assert.equal(s.restoreEmpty(1, old), false);
  assert.equal(s.restoreEmpty(2, {}), false);
  assert.equal(s.restoreEmpty(2, old), true);
  assert.ok(s.switchSlot(2));
  const other = castle(db).State;
  assert.equal(other.slot, 2);
  other.newGame('朵朵');
  other.save();
  s.addGold(10);
  s.save();
  assert.equal(other.peekSave(1).name, '星語');
  assert.equal(other.peekSave().name, '朵朵');
  assert.equal(other.peekSave().gold, d.CONFIG.startGold);
  assert.equal(other.peekSave(3), null);
});

test('each letter checks both the task and correct room, and pays once across reloads', () => {
  const { State: s, DATA: d, Letters: l } = castle();
  s.newGame('莉亞');
  s.addGold(500);
  assert.equal(new Set(l.entries.map(e => e.room)).size, d.PLAY_ROOMS.length);
  for (const e of l.entries) {
    assert.ok(d.furnitureByRoom[e.room].some(f => f.id === e.fid));
    assert.equal(l.status(e), 'task');
    assert.ok(s.completeTask(e.task));
    assert.equal(l.status(e), 'buy');
    const { uid } = s.buyFurniture(e.fid).furniture;
    assert.equal(l.status(e), 'place');
    s.placeFurniture(uid, e.room === 'garden' ? 'kitchen' : 'garden', 30, 70);
    assert.equal(l.status(e), 'move');
    assert.equal(s.claimLetter(e.room), null);
    s.placeFurniture(uid, e.room, 30, 70);
    assert.equal(l.status(e), 'ready');
    const before = s.get().gold;
    assert.equal(s.claimLetter(e.room).gold, l.reward);
    s.save();
    s.load();
    assert.equal(s.claimLetter(e.room), null);
    assert.equal(s.get().gold, before + l.reward);
  }
  s.flush();
});
