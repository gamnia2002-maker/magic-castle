/* =========================================================
 * wizard.js — 神秘巫師（條件出現、謎題、贈禮）＋ 結局 Ending
 * 巫師圖：assets/wizard.*；放在奶油色對話卡內並以 multiply 融合。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h } = UI;

  let where = null;   // 巫師目前出現的房間 id（記憶體內，不存檔）
  let talking = false;

  function portrait() {
    return UI.assetBox(PG.Assets.wizard(), { emoji: D.WIZARD.emoji, label: '（巫師圖待補）', colors: ['#efe6ff', '#fff3e0'] }, 'wizard-portrait');
  }

  const Wizard = PG.Wizard = {
    get where() { return where; },

    /** 條件達成時讓巫師現身在目前房間。always=true 則必定出現，否則依機率 */
    check(always) {
      if (!State.has() || PG.currentScreen !== 'main' || where || talking) return false;
      const ev = State.wizardPending();
      if (!ev) return false;
      if (!always && Math.random() > D.WIZARD.appearChance) return false;
      where = State.get().room;
      if (!UI.topOverlay()) UI.toast('🧙 好像有神祕的身影出現了…', 1800, 'top'); // 放在場景上方，不蓋住下方的巫師
      PG.bus.emit('change', 'wizard-appear');
      return true;
    },

    /** 直接開啟巫師對話（測試/hook 用）。eventId 省略 = 目前待觸發的事件；沒有則回傳 null */
    summon(eventId) {
      if (!State.has()) return null;
      let ev = eventId ? D.WIZARD.events.find((e) => e.id === eventId) : State.wizardPending();
      if (!ev) return null;
      if (talking) return null;
      talking = true;
      where = null;
      PG.bus.emit('change', 'wizard-leave');
      return talk(ev).then(() => { talking = false; PG.bus.emit('change', 'wizard-end'); });
    },
  };

  function talk(ev) {
    return new Promise((resolve) => {
      let i = 0;
      const speech = h('div', { class: 'wz-speech' });
      const actions = h('div', { class: 'wz-actions' });
      const card = h('div', { class: 'wizard-card' },
        h('div', { class: 'wz-name' }, UI.uiIcon(D.WIZARD.emoji, 28), ` ${D.WIZARD.name}`),
        h('div', { class: 'wz-portrait' }, portrait()),
        speech, actions);
      const m = UI.modal({ cls: 'wizard-modal', body: card, dismissible: false, onClose: resolve });
      const already = !!State.get().wizard.done[ev.id];

      function line() {
        speech.textContent = UI.fill(ev.lines[i]);
        UI.clear(actions);
        if (i < ev.lines.length - 1) {
          actions.appendChild(h('button', { class: 'btn btn-primary', 'data-action': 'next', onClick: () => { i++; line(); } }, h('span', { class: 'lbl' }, '繼續 ', UI.uiIcon('▶'))));
        } else if (ev.riddle) riddle();
        else claim();
      }
      function riddle() {
        UI.clear(speech);
        UI.append(speech, [UI.uiIcon('🔮', 22), ' 謎題：' + ev.riddle.q]);
        UI.clear(actions);
        const opts = h('div', { class: 'wz-options' });
        ev.riddle.options.forEach((o, k) => opts.appendChild(h('button', {
          class: 'btn btn-soft', dataset: { opt: String(k) },
          onClick: (e) => {
            if (k === ev.riddle.answer) { speech.textContent = '呵呵呵，答對了！聰明的孩子。'; claim(); }
            else { e.currentTarget.disabled = true; speech.textContent = '嗯⋯⋯不對喔，再想想看？'; }
          },
        }, UI.label(o))));
        actions.appendChild(opts);
      }
      function claim() {
        UI.clear(actions);
        let got = null;
        if (!already) { const r = State.wizardDone(ev.id); got = r && r.reward; State.save(); }
        if (got) actions.appendChild(UI.rewardChips(got));
        actions.appendChild(h('button', { class: 'btn btn-primary', 'data-action': 'wizard-done', onClick: () => m.close() },
          already ? '再見～' : '謝謝巫師！'));
      }
      line();
    });
  }

  PG.bus.on('screen', name => { if (name !== 'main') where = null; });

  // 場景裡的巫師（點了才開啟對話）
  PG.bus.on('stage', ({ layer, roomId }) => {
    layer.querySelectorAll('.wizard-sprite').forEach((e) => e.remove());
    if (where && where === roomId) {
      layer.appendChild(h('button', {
        class: 'wizard-sprite', 'aria-label': '神祕巫師', 'data-action': 'wizard',
        style: { left: '50%', top: '80%' }, // 下方中間：避開妖精(36/64,52)、換房鈕、房名標籤
        onClick: () => Wizard.summon(),
      }, UI.assetBox(PG.Assets.wizard(), { emoji: D.WIZARD.emoji, colors: ['#efe6ff', '#fff3e0'] }, 'wizard-img'),
      h('span', { class: 'wizard-spark' }, UI.uiIcon('✨', 22, 'ui_burst'))));
    }
  });
  // 進入房間時有機率現身（若已有待觸發事件）
  PG.bus.on('room-enter', () => {
    if (where && where !== State.get().room) where = null;
    Wizard.check(false);
  });

  /* ---------------- 結局 ---------------- */
  PG.Ending = {
    play(grand) {
      return new Promise((resolve) => {
        const pages = D.STORY.ending;
        let i = 0;
        const emoji = h('div', { class: 'story-emoji' });
        const text = h('p', { class: 'story-text' });
        const extra = h('div', { class: 'story-extra' });
        const btn = h('button', { class: 'btn btn-primary btn-big' });
        const m = UI.modal({
          cls: 'ending-modal', title: '🌈 完美結局', dismissible: false, onClose: resolve,
          body: h('div', { class: 'story' }, emoji, text, extra, btn),
        });
        UI.confetti(m.el, 30);
        function show() {
          UI.clear(emoji).appendChild(UI.uiIcon(pages[i].emoji, 72));
          text.textContent = UI.fill(pages[i].text);
          UI.clear(btn).appendChild(i < pages.length - 1 ? h('span', { class: 'lbl' }, '繼續 ', UI.uiIcon('▶')) : h('span', { class: 'lbl' }, '回到城堡'));
          UI.clear(extra);
          if (i === pages.length - 1 && grand) {
            extra.appendChild(h('p', { class: 'story-note' }, '大獎勵！'));
            extra.appendChild(UI.rewardChips(grand));
          }
        }
        btn.addEventListener('click', () => {
          if (i < pages.length - 1) { i++; show(); } else {
            State.get().endingSeen = true; State.save(); m.close();
          }
        });
        show();
      });
    },
  };
})(window);
