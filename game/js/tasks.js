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
      const painters = [];
      (D.tasksByFairy[fairyId] || []).forEach((t) => {
        const st = State.taskStatus(t.id);
        const info = D.TASK_TYPES[t.type];
        const cdKey = t.type === 'fetch' ? null : 'task:' + t.id; // 取物送物不是小遊戲，不受冷卻限制
        const cdInfo = h('small', { class: 'cd-info' });
        const act = h('div', { class: 'task-act' });
        const row = h('div', { class: 'task-row ' + st, dataset: { task: t.id } },
          h('div', { class: 'task-ico' }, UI.taskIcon(t.type, 40)),
          h('div', { class: 'task-main' },
            h('b', null, t.title),
            h('small', null, st === 'locked' ? [UI.uiIcon('🔒', 14), ' 先完成前一個任務'] : t.desc),
            h('small', { class: 'task-reward' }, st === 'done'
              ? [UI.uiIcon('✅', 14), ` 已完成（再玩 +${D.CONFIG.replayGold}`, UI.uiIcon('🪙', 14), '）']
              : ['獎勵 ', UI.uiIcon('🪙', 14), ` ${t.reward}　${info.name}`]),
            cdInfo),
          act);
        list.appendChild(row);
        if (st === 'locked') return;
        // 按鈕與冷卻文字：狀態（休息中／剩餘次數）改變才重畫，所以每秒更新也不會干擾點擊
        let sig = null;
        const maxPlays = D.COOLDOWN_CONFIG.plays;
        painters.push(() => {
          const left = cdKey ? State.cooldownLeft(cdKey) : 0;
          const used = cdKey ? maxPlays - State.cooldownPlaysLeft(cdKey) : 0;
          const s = left > 0 ? 'L' + Math.ceil(left / 1000) : 'F' + used;
          if (s === sig) return;
          sig = s;
          clear(act); clear(cdInfo);
          if (left > 0) {
            UI.append(cdInfo, [UI.uiIcon('🔒', 14), ' 休息中 ', h('b', { 'data-testid': 'cd-left-' + t.id }, PG.Cooldown.fmt(left))]);
            act.appendChild(h('button', { class: 'btn btn-soft', 'data-action': 'start-task', 'data-testid': 'cd-btn-' + t.id, disabled: true },
              '休息中 ' + PG.Cooldown.fmt(left)));
          } else {
            if (used > 0) cdInfo.appendChild(h('span', { 'data-testid': 'cd-plays-' + t.id }, `還能玩 ${maxPlays - used} 次`));
            act.appendChild(h('button', {
              class: 'btn ' + (st === 'done' ? 'btn-soft' : 'btn-primary'),
              'data-action': 'start-task', 'data-testid': 'cd-btn-' + t.id,
              onClick: () => { m.close(); Tasks.start(t.id); },
            }, st === 'done' ? '再玩' : '接任務'));
          }
        });
      });
      painters.forEach((p) => p());
      // 共用的 1 秒計時器：對話框關掉就自動取消訂閱
      if (painters.length) {
        PG.Cooldown.subscribe(() => {
          if (m.closed || !list.isConnected) return false;
          painters.forEach((p) => p());
          return true;
        });
      }
    },

    /** 開始任務（hook 與 UI 共用） */
    start(taskId) {
      const t = D.taskById[taskId];
      if (!t || !State.has()) return Promise.resolve({ success: false });
      if (PG.Minigames.isActive() || (PG.English && PG.English.isOpen())) return Promise.resolve({ success: false });
      if (t.type === 'fetch') return Tasks.startFetch(t);
      // 冷卻：休息中不能玩（友善提示＋即時倒數）
      const key = 'task:' + t.id;
      if (State.cooldownLeft(key) > 0) {
        PG.Cooldown.lockModal(key);
        return Promise.resolve({ success: false, locked: true });
      }
      return PG.Minigames.play(t).then((res) => {
        res = res || { success: false };
        // 放棄（✕）或被取代不算一次遊玩；勝利或真的失敗才算，而且在慶祝視窗之前就先記錄並存檔
        const abandoned = res.reason === 'quit' || res.reason === 'replaced';
        const cd = abandoned ? null : State.countPlay(key);
        const restToast = () => { if (cd && cd.locked) UI.toast(`這個小遊戲要休息 ${Math.round(D.COOLDOWN_CONFIG.lockMs / 60000)} 分鐘囉～去玩玩別的吧！`, 3000); };
        if (res.success) return Tasks.finish(t).then(() => { restToast(); return res; });
        restToast();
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
    async startFetch(task) {
      const active = State.get().fetch;
      if (active && active.taskId !== task.id) {
        const ok = await UI.confirm('要先放下「' + D.taskById[active.taskId].title + '」，改接「' + task.title + '」嗎？', '改接新任務', '繼續原任務');
        if (!ok) return { success: false, started: false };
      }
      if (active && active.taskId === task.id) return { success: false, started: true };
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
