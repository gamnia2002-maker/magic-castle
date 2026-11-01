/* =========================================================
 * cooldown.js — Round 5：共用的 1 秒計時器＋「小遊戲在休息」提示視窗
 * 冷卻資料與規則在 state.js（State.cooldown*、State.countPlay、State.now）。
 * 計時器只在有人訂閱時才跑，沒人訂閱就停（沒有洩漏）。訂閱函式回傳 false = 取消訂閱。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const State = PG.State;
  const UI = PG.UI;
  const { h } = UI;

  const subs = [];
  let timer = null;

  /** 毫秒 → "mm:ss"（無條件進位到秒） */
  function fmt(ms) {
    const s = Math.max(0, Math.ceil((ms || 0) / 1000));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  }

  function stop() { if (timer) { root.clearInterval(timer); timer = null; } }
  function unsub(s) {
    const i = subs.indexOf(s);
    if (i >= 0) subs.splice(i, 1);
    if (!subs.length) stop();
  }
  function tick() {
    subs.slice().forEach((s) => {
      let keep = true;
      try { keep = s.fn() !== false; } catch (err) { console.error('[cooldown]', err); keep = false; }
      if (!keep) unsub(s);
    });
    if (!subs.length) stop();
  }
  function subscribe(fn) {
    const s = { fn };
    subs.push(s);
    if (!timer) timer = root.setInterval(tick, 1000);
    return () => unsub(s);
  }

  /** 測試用 advanceTime 之後立刻更新所有畫面 */
  PG.bus.on('tick', tick);

  let openModal = null;
  /** 「這個小遊戲在休息」視窗（倒數會即時更新，歸零自動關閉） */
  /**
   * opts（選用）：{ title, text } —— text 內的 {t} 會換成倒數；預設是小遊戲的說法。
   * 例：英語小測驗用 { title: '🔒 英語小測驗在休息', text: '這個小測驗還要 {t} 才能再玩～' }
   */
  function lockModal(key, opts) {
    if (openModal && !openModal.closed) return openModal;
    opts = opts || {};
    const left = h('b', { 'data-testid': 'cd-modal-left' }, fmt(State.cooldownLeft(key)));
    const text = (opts.text || '這個小遊戲在休息，還要 {t} 才能再玩～').split('{t}');
    const m = UI.modal({
      title: opts.title || '🔒 小遊戲在休息', cls: 'cd-modal',
      body: h('div', { class: 'cd-body' },
        h('p', null, text[0], left, text[1] || ''),
        h('p', { class: 'cd-sub' }, '先去玩玩別的吧！')),
      buttons: [{ label: '好的', cls: 'btn-primary', action: 'cd-ok' }],
    });
    m.el.setAttribute('data-testid', 'cd-modal');
    openModal = m;
    subscribe(() => {
      if (m.closed) return false;
      const ms = State.cooldownLeft(key);
      left.textContent = fmt(ms);
      if (ms <= 0) { m.close(); return false; }
      return true;
    });
    return m;
  }

  PG.Cooldown = { fmt, subscribe, tick, lockModal };
})(window);
