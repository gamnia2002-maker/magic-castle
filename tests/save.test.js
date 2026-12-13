const test = require('node:test');
const assert = require('node:assert/strict');
const castle = require('./castle');

function session() {
  const db = new Map();
  const { State: a, DATA: d } = castle(db);
  a.newGame('星星');
  a.addGold(500);
  a.giveTickets(3);
  assert.ok(a.save());
  const b = castle(db).State;
  assert.ok(b.load());
  return { db, a, b, key: d.CONFIG.saveKey };
}

test('a pending autosave, background flush or manual save cannot overwrite another tab’s draw', () => {
  const { db, a, b, key } = session();
  b.addGold(1);
  a.forceDraw(['set']);
  const prize = a.doDraw().set.id;
  const winner = db.get(key);
  b.flush();
  assert.equal(b.saveIssue(), 'conflict');
  assert.equal(b.save(), false);
  assert.equal(b.switchSlot(2), false);
  assert.equal(b.doDraw().ok, false);
  assert.equal(db.get(key), winner);
  assert.ok(b.load());
  assert.ok(b.setOwned(prize));
  assert.equal(b.tickets(), 2);
  assert.ok(b.save());
});

test('loading and leaving an untouched save does not write it back', () => {
  const { db, a, b, key } = session();
  a.ownSet('rose');
  a.flush();
  const winner = db.get(key);
  b.flush();
  assert.equal(b.saveIssue(), null);
  assert.equal(db.get(key), winner);
  assert.ok(b.load());
  b.flush();
  assert.equal(db.get(key), winner);
});

test('a stale royal answer never pays twice or erases the new award', () => {
  const { a, b } = session();
  a.get().royal.correct = 2;
  a.royalVisit();
  a.advanceTime(26000);
  const q = a.royalVisit();
  assert.ok(b.load());
  assert.equal(a.royalAnswer(q, 0).set.id, 'noel');
  assert.equal(b.royalAnswer(b.get().royal.pending, 0), null);
  assert.equal(b.saveIssue(), 'conflict');
  assert.ok(b.load());
  assert.equal(b.get().royal.correct, 3);
  assert.ok(b.setOwned('noel'));
  assert.equal(b.get().gold, a.get().gold);
});

test('a legacy write can lose fields but the same game recovers outfits without paying rewards', () => {
  const { db, a, b, key } = session();
  const old = db.get(key);
  a.ownSet('toy');
  a.ownSet('rose');
  a.save();
  db.set(key, old);
  assert.ok(b.load());
  assert.ok(b.setOwned('toy') && b.setOwned('rose'));
  assert.equal(b.get().gold, JSON.parse(old).gold);
  assert.equal(b.wearSetPieces('toy'), 4);
  assert.ok(b.save());
  assert.ok(b.restoreEmpty(2, JSON.parse(old)));
  assert.equal(b.peekSave(2).sets.owned.length, 0);
  b.newGame('星星', true);
  assert.ok(b.save());
  assert.ok(b.load());
  assert.equal(b.get().sets.owned.length, 0);
});

test('write failures preserve last successful save and retry without a second draw', () => {
  const { db, a, key } = session();
  const old = db.get(key);
  const errors = [];
  const tab = castle(db);
  tab.bus.on('save-error', reason => errors.push(reason));
  const s = tab.State;
  s.load();
  const set = db.set.bind(db);
  db.set = () => { throw new Error('quota'); };
  s.forceDraw(['set']);
  const id = s.doDraw().set.id;
  assert.equal(s.get().savedAt, a.get().savedAt);
  assert.equal(db.get(key), old);
  assert.equal(s.saveIssue(), 'storage');
  assert.deepEqual(errors, ['storage']);
  db.set = set;
  s.flush();
  assert.equal(s.saveIssue(), null);
  assert.ok(a.load());
  assert.ok(a.setOwned(id));
  assert.equal(a.tickets(), 2);
});

test('only recover outfits supported by prior awards and known milestones', () => {
  const { a, db, key } = session();
  const raw = JSON.parse(db.get(key));
  raw.sets.seriesClaimed.B = true;
  raw.sets.ballStars.gold = true;
  raw.royal.correct = 27;
  db.set(key, JSON.stringify(raw));
  assert.ok(a.load());
  for (const id of ['noel','ginger','butterfly','lantern','spring','rose','gold']) assert.ok(a.setOwned(id));
  assert.equal(a.get().sets.owned.length, 7);
  assert.equal(a.claimSeries('B').ok, false);
});

test('a changed, deleted or newly occupied slot is not overwritten, even by restart', () => {
  const { db, a, b, key } = session();
  const newcomer = castle(db).State;
  newcomer.newGame('空格');
  assert.equal(newcomer.save(), false);
  a.addGold(15);
  a.save();
  b.newGame('新公主', true);
  assert.equal(b.save(), false);
  assert.equal(a.peekSave().name, '星星');
  db.delete(key);
  assert.equal(a.save(), false);
  assert.equal(db.has(key), false);
});
