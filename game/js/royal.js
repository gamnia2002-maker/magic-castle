/* 城堡右下角的邀請。小遊戲、家具布置和既有訪客優先，不自動開啟題目。 */
(function (PG) {
  'use strict';
  const { State, UI, Assets } = PG;
  const { h, append, clear } = UI;
  const guests = {
    math: { name: '蓋比歐王子', subject: '數學', room: 'library', line: '來解開星星的數字謎語吧！' },
    nature: { name: '安琪拉公主', subject: '自然', room: 'garden', line: '一起探索大自然吧！' },
  };
  let call, current, unsubscribe;

  function portrait(kind) {
    const src = Assets.royal(kind);
    return src ? h('img', { class: 'royal-portrait', src, alt: '', draggable: 'false' }) : UI.uiIcon('👑', 42);
  }

  function update() {
    if (document.hidden || UI.topOverlay() || PG.Visitor.stage().shown || PG.Castle.dragging || PG.Castle.selected != null) return;
    if (!State.has()) return;
    const q = State.royalVisit();
    call.hidden = !q;
    if (q === current) return;
    current = q;
    clear(call);
    if (!q) return;
    const g = guests[q.kind];
    call.className = 'royal-call ' + q.kind;
    append(call, [portrait(q.kind), h('span', null, h('b', null, g.name), h('small', null, g.subject + '小挑戰 ›'))]);
  }

  function mount() {
    if (call) return;
    call = h('button', { class: 'royal-call', hidden: true, onClick: open });
    UI.$('#scene').appendChild(call);
    PG.bus.on('assets', () => {
      current = null;
      if (PG.currentScreen === 'main') update();
    });
    PG.bus.on('screen', name => {
      if (unsubscribe) unsubscribe();
      call.hidden = true;
      current = null;
      if (name === 'main') {
        update();
        unsubscribe = PG.Cooldown.subscribe(update);
      }
    });
  }

  function progress() {
    const { next, remaining, correct } = State.royalProgress();
    return h('div', { class: 'royal-progress' },
      next ? h('span', { 'aria-hidden': 'true' }, [0, 1, 2].map(i =>
        h('i', { class: i < 3 - remaining ? 'lit' : '' }, '★'))) : null,
      next ? '再答對 ' + remaining + ' 題，獲得「' + next.name + '」' : '節慶套裝已集滿！累計答對 ' + correct + ' 題');
  }

  function open() {
    const q = current;
    if (!q || UI.topOverlay() || !State.royalOpen(q)) return;
    const g = guests[q.kind];
    const row = PG.RoyalBank[q.kind][q.index];
    const sh = UI.sheet({ title: '皇家小學堂', cls: 'royal-sheet ' + q.kind });
    const panel = h('div', { class: 'royal-panel', 'aria-live': 'polite' });
    const subtitle = h('span', null, g.line);
    append(sh.body, [
      h('div', { class: 'royal-scene' },
        UI.assetBox(Assets.room(g.room), {}, 'royal-back'),
        portrait(q.kind),
        h('div', { class: 'royal-intro' }, h('small', null, g.subject + '小挑戰'), h('b', null, g.name), subtitle)),
      panel,
    ]);

    function ask() {
      const choices = q.order.map((code, i) => {
        const tried = q.tried.includes(code);
        return h('button', {
          class: 'royal-choice', disabled: tried, onClick: () => answer(code),
        }, h('b', null, tried ? '×' : 'ABC'[i]), row[code + 1]);
      });
      append(clear(panel), [
        h('h3', null, row[0]),
        choices,
        h('div', { class: 'royal-tip' }, q.tried.length ? '沒關係！排除灰色的答案，再試一次。' : '答對可獲得一件小物和 10 枚金幣。'),
        progress(),
        h('button', { class: 'royal-reveal', onClick: () => answer(null) }, '直接看解答（這題不領禮物）'),
      ]);
    }

    function answer(code) {
      if (sh.closed) return;
      const result = State.royalAnswer(q, code);
      if (!result) return;
      if (result.retry) { ask(); return; }
      call.hidden = true;
      current = null;
      const { gift, set } = result;
      sh.el.classList.add('royal-result');
      subtitle.textContent = gift ? '答對了！送妳小禮物。' : '一起來看看答案吧！';
      append(clear(panel), [
        h('h3', null, row[0]),
        h('div', { class: 'royal-solution' }, h('b', null, '答案是「' + row[1] + '」'), h('div', null, row[4])),
        gift && h('div', { class: 'royal-gift' },
          UI.assetBox(Assets.keepsake(gift.id), { emoji: gift.emoji }), gift.name, UI.rewardChips({ gold: 10 })),
        set && h('div', { class: 'royal-set' },
          PG.Sets.zoomButton('gift-card', () => UI.assetBox(Assets.setCard(set.id), { emoji: set.emoji }), set.name),
          h('div', null, '獲得新套裝', h('b', null, set.name), '附四件配套首飾')),
        progress(),
        h('div', { class: 'royal-actions' },
          h('button', { class: 'btn btn-soft', onClick: sh.close }, '回到城堡'),
          gift && h('button', { class: 'btn btn-primary', onClick: () => {
            if (sh.closed) return;
            sh.close();
            if (set) {
              State.wearSet(set.id);
              State.wearSetPieces(set.id);
              State.save();
              UI.toast('穿上了「' + set.name + '」！');
            } else PG.Sets.openBook('keep');
          } }, set ? '穿上新套裝' : '看看小物')),
      ]);
      sh.body.scrollTop = 0;
      if (gift) UI.confetti(sh.el, 14);
    }
    ask();
  }

  PG.Royal = { mount, progress };
})(window.PG);
