/* =========================================================
 * tasks.js — 妖精對話、任務流程、取物送物（世界內任務）、任務追蹤條
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;

  // 取物任務「尋找物品」在房間裡的固定位置
  const ITEM_SPOTS = [[20, 76], [80, 74], [50, 86], [28, 84], [72, 86], [88, 82]]; // 都在妖精(y≈52)下方
  function spotFor(taskId) {
    const n = parseInt(taskId.slice(1), 10) || 0;
    return ITEM_SPOTS[n % ITEM_SPOTS.length];
  }

  const Tasks = PG.Tasks = {
    openFairy(fairyId) {
      const fairy = D.fairyById[fairyId];
      if (!fairy || !State.has()) return;
      // 取物任務：正要送給這位妖精？
      const f = State.get().fetch;
      if (f && f.stage === 'deliver') {
        const t = D.taskById[f.taskId];
        if (t && t.params.deliverTo === fairyId) { Tasks.deliver(t); return; }
      }
      const art = UI.assetBox(PG.Assets.fairy(fairyId), { emoji: fairy.emoji, colors: fairy.colors }, 'fairy-portrait');
      const list = h('div', { class: 'task-list' });
      const line = fairy.lines[Math.floor(Math.random() * fairy.lines.length)];
      const m = UI.modal({
        cls: 'fairy-modal',
        body: h('div', { class: 'fairy-dialog' },
          h('div', { class: 'fairy-head' },
            h('div', { class: 'fairy-portrait-wrap' }, art),
            h('div', { class: 'fairy-info' },
              h('h2', null, `${fairy.emoji} ${fairy.name}`),
              h('small', null, fairy.title),
              h('p', { class: 'fairy-personality' }, fairy.personality))),
          h('p', { class: 'speech' }, `「${line}」`),
          list),
      });
      (D.tasksByFairy[fairyId] || []).forEach((t) => {
        const st = State.taskStatus(t.id);
        const info = D.TASK_TYPES[t.type];
        const rec = State.get().tasks[t.id];
        const row = h('div', { class: 'task-row ' + st, dataset: { task: t.id } },
          h('div', { class: 'task-ico' }, UI.taskIcon(t.type, 40)),
          h('div', { class: 'task-main' },
            h('b', null, t.title),
            h('small', null, st === 'locked' ? [UI.uiIcon('🔒', 14), ' 先完成前一個任務'] : t.desc),
            h('small', { class: 'task-reward' }, st === 'done'
              ? [UI.uiIcon('✅', 14), ` 已完成（再玩 +${D.CONFIG.replayGold}`, UI.uiIcon('🪙', 14), '）']
              : ['獎勵 ', UI.uiIcon('🪙', 14), ` ${t.reward}　${info.name}`])),
          st === 'locked' ? null
            : h('button', {
              class: 'btn ' + (st === 'done' ? 'btn-soft' : 'btn-primary'),
              'data-action': 'start-task',
              onClick: () => { m.close(); Tasks.start(t.id); },
            }, st === 'done' ? '再玩' : '接任務'));
        void rec;
        list.appendChild(row);
      });
    },

    /** 開始任務（hook 與 UI 共用） */
    start(taskId) {
      const t = D.taskById[taskId];
      if (!t || !State.has()) return Promise.resolve({ success: false });
      if (PG.Minigames.isActive()) return Promise.resolve({ success: false });
      if (t.type === 'fetch') return Tasks.startFetch(t);
      return PG.Minigames.play(t).then((res) => {
        if (res && res.success) return Tasks.finish(t).then(() => res);
        return res;
      });
    },

    finish(task) {
      const res = State.completeTask(task.id);
      State.save();
      const fairy = D.fairyById[task.fairy];
      return UI.celebrate({
        emoji: '🎉',
        title: res.first ? '任務完成！' : '再玩一次，好開心！',
        text: fairy ? `${fairy.name}：「${fairy.thanks}」` : '',
        got: res.reward,
      }).then(() => { if (PG.Wizard) PG.Wizard.check(true); });
    },

    /* ----- 取物送物 ----- */
    startFetch(task) {
      const p = task.params;
      const giver = D.fairyById[task.fairy];
      State.get().fetch = { taskId: task.id, stage: p.findIn ? 'find' : 'deliver' };
      State.scheduleSave();
      PG.bus.emit('change', 'fetch');
      const to = D.fairyById[p.deliverTo];
      UI.toast(p.findIn
        ? `🔍 去「${D.roomById[p.findIn].name}」找${p.item.emoji}${p.item.name}`
        : `${giver.emoji} ${giver.name}把${p.item.emoji}${p.item.name}交給妳，送去給${to.name}吧！`, 2600);
      return Promise.resolve({ success: false, started: true });
    },
    pickup(task) {
      const f = State.get().fetch;
      if (!f || f.taskId !== task.id) return;
      f.stage = 'deliver';
      State.scheduleSave();
      PG.bus.emit('change', 'fetch');
      const to = D.fairyById[task.params.deliverTo];
      UI.toast(`找到${task.params.item.emoji}${task.params.item.name}了！送去給${to.name}（${D.roomById[to.room].name}）`, 2600);
    },
    deliver(task) {
      Tasks.finish(task);
    },
    cancelFetch() {
      if (!State.get().fetch) return;
      State.get().fetch = null;
      State.scheduleSave();
      PG.bus.emit('change', 'fetch');
      UI.toast('任務先放一邊囉');
    },
    currentFetch() {
      const f = State.has() && State.get().fetch;
      return f ? { fetch: f, task: D.taskById[f.taskId] } : null;
    },

    /* ----- 追蹤條 ----- */
    renderTracker() {
      const el = UI.$('#tracker');
      if (!el) return;
      clear(el);
      const cur = State.has() && PG.currentScreen === 'main' ? Tasks.currentFetch() : null;
      el.hidden = !cur;
      if (!cur) return;
      const { fetch: f, task } = cur;
      const p = task.params;
      const target = f.stage === 'find' ? D.roomById[p.findIn] : D.roomById[D.fairyById[p.deliverTo].room];
      const ico = UI.icon(p.item.emoji, 20);
      const txt = f.stage === 'find'
        ? [UI.uiIcon('🔍', 20), ' 去找 ', ico, `${p.item.name}（${target.name}）`]
        : [ico, ` 送給 ${D.fairyById[p.deliverTo].name}（${target.name}）`];
      UI.append(el, [
        h('span', { class: 'tr-text' }, txt),
        State.get().room !== target.id
          ? h('button', { class: 'btn btn-mini', 'data-action': 'track-go', onClick: () => PG.Castle.goto(target.id, 'fade') }, '前往')
          : null,
        h('button', { class: 'icon-btn tr-x', 'aria-label': '取消任務', onClick: Tasks.cancelFetch }, UI.uiIcon('✕', 16)),
      ]);
    },
  };

  // 場景裝飾：要找的物品、要送達的妖精高亮
  PG.bus.on('stage', ({ layer, roomId }) => {
    layer.querySelectorAll('.fetch-item').forEach((e) => e.remove());
    layer.querySelectorAll('.fairy.deliver-target').forEach((e) => e.classList.remove('deliver-target'));
    const cur = Tasks.currentFetch();
    if (!cur) return;
    const { fetch: f, task } = cur;
    if (f.stage === 'find' && task.params.findIn === roomId) {
      const [x, y] = spotFor(task.id);
      const it = task.params.item;
      layer.appendChild(h('button', {
        class: 'fetch-item', 'aria-label': it.name, 'data-action': 'pickup',
        style: { left: x + '%', top: y + '%' },
        onClick: () => Tasks.pickup(task),
      }, UI.icon(it.emoji, 46)));
    } else if (f.stage === 'deliver') {
      const el = layer.querySelector(`.fairy[data-fairy="${task.params.deliverTo}"]`);
      if (el) el.classList.add('deliver-target');
    }
  });
  PG.bus.on('change', () => Tasks.renderTracker());
  PG.bus.on('screen', () => Tasks.renderTracker());
})(window);
