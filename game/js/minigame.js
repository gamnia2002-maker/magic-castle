/* =========================================================
 * minigame.js — 小遊戲介面（第 1 階段：stub；第 2 階段實作各類型）
 *
 * 第 2 階段註冊方式：
 *   PG.Minigames.register('catch', {
 *     mount(root, params, api) {
 *       // root：全螢幕小遊戲內容區（已設 touch-action:none）
 *       // params：任務的 params（見 data.js TASKS）
 *       // api.setStatus('⭐ 3 / 15')  更新上方狀態列
 *       // api.win()  完成（會發獎勵）    api.lose() 失敗/放棄
 *       // api.onCleanup(fn) 關閉時清理（計時器、事件）
 *       return function cleanup() {};   // 也可以直接回傳清理函式
 *     }
 *   });
 *
 * 呼叫：PG.Minigames.play(task) → Promise<{ success:boolean }>
 * 未註冊的類型自動使用 stub：顯示說明＋「完成任務」按鈕（直接給獎勵）。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const { h } = PG.UI;

  const registry = {};
  let active = null;

  const Minigames = PG.Minigames = {
    register(type, impl) {
      if (!type || !impl || typeof impl.mount !== 'function') throw new Error('minigame impl 需要 mount()');
      registry[type] = impl;
    },
    has(type) { return !!registry[type]; },
    isActive() { return !!active; },
    current() { return active ? active.task : null; },
    /** 關閉目前的小遊戲（算放棄） */
    abort() { if (active) active.api.lose({ reason: 'quit' }); }, // 放棄：不算一次遊玩
    /** 測試用：立刻讓目前的小遊戲成功／失敗（失敗不帶 reason = 真的失敗，算一次遊玩） */
    winActive(extra) { if (!active) return false; active.api.win(extra); return true; },
    loseActive(extra) { if (!active) return false; active.api.lose(extra); return true; },

    play(task) {
      if (active) active.api.finish(false, { reason: 'replaced' });
      return new Promise((resolve) => {
        const info = D.TASK_TYPES[task.type] || { name: '小遊戲', icon: '🎲' };
        const fairy = D.fairyById[task.fairy];
        const status = h('div', { class: 'mg-status' });
        const quit = h('button', { class: 'btn btn-soft mg-quit', 'aria-label': '放棄' }, PG.UI.label('✕ 放棄'));
        const body = h('div', { class: 'mg-body' });
        const overlay = h('div', { class: 'overlay mg-overlay', role: 'dialog', 'aria-modal': 'true', dataset: { type: task.type } },
          h('div', { class: 'mg-card' },
            h('div', { class: 'mg-head' },
              h('div', { class: 'mg-title' },
                h('span', { class: 'mg-icon' }, PG.UI.taskIcon(task.type, 28)),
                h('span', null, task.title),
                fairy ? h('small', null, `（${fairy.name}）`) : null),
              quit),
            status,
            body));

        const cleanups = [];
        let finished = false;
        const api = {
          task,
          params: task.params || {},
          root: body,
          setStatus(text) { status.textContent = text || ''; status.classList.toggle('show', !!text); },
          onCleanup(fn) { if (typeof fn === 'function') cleanups.push(fn); },
          win(extra) { api.finish(true, extra); },
          lose(extra) { api.finish(false, extra); },
          finish(success, extra) {
            if (finished) return;
            finished = true;
            cleanups.splice(0).forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 160);
            if (active && active.api === api) active = null;
            resolve(Object.assign({ success: !!success }, extra || {}));
          },
        };
        quit.addEventListener('click', () => api.lose({ reason: 'quit' }));
        active = { task, api };
        document.getElementById('overlays').appendChild(overlay);

        const impl = registry[task.type];
        try {
          if (impl) {
            const c = impl.mount(body, api.params, api);
            if (typeof c === 'function') api.onCleanup(c);
          } else {
            mountStub(body, task, info, api);
          }
        } catch (err) {
          console.error('[minigame]', task.type, err);
          PG.UI.clear(body);
          mountStub(body, task, info, api);
        }
      });
    },
  };

  /** 第 1 階段的暫代畫面 */
  function mountStub(body, task, info, api) {
    body.classList.add('mg-stub');
    PG.UI.append(body, [
      h('div', { class: 'mg-stub-icon' }, PG.UI.taskIcon(task.type, 64)),
      h('h3', { text: `${info.name}` }),
      h('p', { class: 'mg-desc', text: task.desc }),
      h('p', { class: 'mg-note', text: '✨ 這個小遊戲還在施魔法準備中，先按「完成任務」領取獎勵吧！' }),
      h('div', { class: 'mg-stub-buttons' },
        h('button', { class: 'btn btn-primary btn-big', 'data-action': 'win', onClick: () => api.win({ stub: true }) }, PG.UI.label('🎉 完成任務')),
        h('button', { class: 'btn btn-soft', onClick: () => api.lose({ reason: 'quit' }) }, '下次再玩')),
    ]);
    api.setStatus(info.hint);
  }
})(window);
