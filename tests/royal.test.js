const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const castle = require('./castle');

test('all 48 questions have three different choices, an explanation and working art', () => {
  const { RoyalBank, DATA: d } = castle();
  const manifest = require('../assets/manifest.json');
  const prompts = new Set();
  for (const bank of [RoyalBank.math, RoyalBank.nature]) {
    assert.equal(bank.length, 24);
    for (const row of bank) {
      assert.equal(row.length, 5);
      assert.ok(row.every(s => typeof s === 'string' && s.trim()));
      assert.equal(new Set(row.slice(1, 4)).size, 3);
      prompts.add(row[0]);
    }
  }
  assert.equal(prompts.size, 48);
  const assets = [manifest.royal.math, manifest.royal.nature, manifest.furniture.deco_series_f,
    ...d.QUIZ_SETS.map(s => manifest.sets.cards[s.id]), manifest.furniture.deco_series_g];
  for (const file of assets) assert.ok(fs.statSync(path.join(__dirname, '../assets', file)).size > 0);
});

test('v1.9 saves retain the original 15-set goal and start independent visits without pets', () => {
  const db = new Map();
  const { State: s, util, DATA: d } = castle(db);
  const old = util.fresh('小星');
  delete old.royal;
  old.sets.owned = d.SERIES.FINAL.sets;
  db.set(d.CONFIG.saveKey, JSON.stringify(old));
  assert.ok(s.load());
  assert.equal(s.seriesProgress('FINAL').total, 15);
  assert.ok(s.claimSeries('FINAL').ok);
  assert.equal(s.royalVisit(), null);
  s.advanceTime(26000);
  const first = s.royalVisit();
  assert.ok(first);
  s.advanceTime(76000);
  assert.equal(s.royalVisit(), null);
  assert.equal(s.royalProgress().correct, 0);
  s.advanceTime(181000);
  const q = s.royalVisit();
  assert.notEqual(q.kind, first.kind);
  assert.ok(s.royalOpen(q));
  s.advanceTime(900000);
  assert.equal(s.royalVisit(), q);
  assert.ok(s.royalAnswer(q, 1).retry);
  assert.equal(s.royalAnswer(q, 1), null);
  assert.ok(s.load());
  const resumed = s.royalVisit();
  assert.deepEqual(resumed, q);
  assert.equal(s.royalAnswer(q, 0), null);
  assert.ok(s.royalAnswer(resumed, 0).gift);
  assert.equal(s.royalAnswer(resumed, 0), null);
  assert.ok(s.load());
  assert.equal(s.get().gold, old.gold + 10);
  assert.equal(s.royalVisit(), null);
  assert.equal(s.royalProgress().correct, 1);
  assert.ok(s.switchSlot(2));
  const other = castle(db).State;
  other.newGame('花花');
  assert.equal(other.royalProgress().correct, 0);
  assert.equal(other.royalVisit(), null);
  other.save();
  assert.ok(s.load());
  assert.equal(s.royalProgress().correct, 1);
});

test('guests alternate, exhaust both banks, pay once, grant full wearable sets and one decoration', () => {
  const { State: s, DATA: d } = castle();
  s.newGame('小星');
  s.royalVisit();
  const seen = new Set(), gifts = new Set();
  let last;
  for (let i = 1; i <= 48; i++) {
    s.advanceTime(181000);
    const q = s.royalVisit();
    assert.notEqual(q.kind, last);
    last = q.kind;
    assert.equal(q.order.slice().sort().join(''), '012');
    seen.add(q.kind + q.index);
    const result = s.royalAnswer(q, 0);
    gifts.add(result.gift.id);
    assert.equal(gifts.size, Math.min(i, d.KEEPSAKES.length));
    assert.equal(s.royalProgress().correct, i);
    if (i <= 21 && i % 3 === 0) {
      const id = d.QUIZ_SETS[i / 3 - 1].id;
      assert.equal(result.set.id, id);
      assert.ok(s.wearSet(id));
      assert.equal(s.wearSetPieces(id), 4);
    } else assert.ok(!result.set);
    assert.equal(s.royalAnswer(q, 0), null);
  }
  assert.equal(seen.size, 48);
  assert.ok(s.claimSeries('F').ok);
  assert.ok(s.claimSeries("G").ok);
  assert.ok(s.load());
  assert.ok(!s.claimSeries('F').ok);
  assert.equal(s.get().clothes.worn.set, "toy");
  assert.equal(s.get().gold, d.CONFIG.startGold + 480);
  s.advanceTime(181000);
  assert.ok(s.royalVisit());
});

test('reveals are free of penalties and already owned sets are skipped', () => {
  const { State: s, DATA: d } = castle();
  s.newGame('小星');
  s.ownSet('noel');
  s.royalVisit();
  s.advanceTime(26000);
  const q = s.royalVisit();
  assert.equal(s.royalAnswer(q, null).correct, false);
  assert.equal(s.royalAnswer(q, 0), null);
  assert.equal(s.get().gold, d.CONFIG.startGold);
  assert.equal(s.royalProgress().remaining, 3);
  for (let i = 0; i < 3; i++) {
    s.advanceTime(181000);
    s.royalAnswer(s.royalVisit(), 0);
  }
  assert.ok(s.setOwned('ginger'));
  assert.equal(s.royalProgress().next.id, 'butterfly');
});

test('draws exclude every quiz outfit and stop charging at 15 regular sets', () => {
  const { State: s, DATA: d } = castle();
  s.newGame('春天');
  s.addGold(5000);
  s.giveTickets(20);
  s.forceDraw(Array(20).fill('set'));
  const exclusive = ['noel', 'ginger', 'butterfly', 'lantern', 'deer', 'frost', 'toy'];
  assert.deepEqual(Array.from(d.QUIZ_SETS, x => x.id), exclusive);
  for (let i = 0; i < 15; i++) assert.ok(!exclusive.includes(s.doDraw().set.id));
  assert.ok(s.drawComplete());
  assert.ok(!s.allSetsOwned());
  const before = JSON.stringify(s.get());
  assert.equal(s.doDraw().reason, 'all');
  assert.equal(JSON.stringify(s.get()), before);
});

test('returning collectors retain four outfits and the next milestone grants the reindeer hood', () => {
  const { State: s, DATA: d } = castle();
  s.newGame('冬天');
  d.SERIES.F.sets.forEach(id => s.ownSet(id));
  assert.ok(s.claimSeries('F').ok);
  s.get().royal.correct = 14;
  s.save();
  s.load();
  assert.ok(s.seriesProgress('F').claimed);
  s.royalVisit();
  s.advanceTime(26000);
  assert.equal(s.royalAnswer(s.royalVisit(), 0).set.id, 'deer');
  assert.equal(s.get().sets.owned.length, 5);
});
