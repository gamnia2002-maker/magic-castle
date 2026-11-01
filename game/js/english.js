/* =========================================================
 * english.js — Round 5：英語小測驗（每個房間一個，只拿金幣）
 * 題庫：PG.QUIZ_BANK（quizbank.js，唯讀）。規則見 docs/SPEC_R5.md 第 D 節。
 * 冷卻：key = "eng:<roomId>"，5 次後休息 5 分鐘（State.countPlay／PG.Cooldown）。
 * 關閉（✕、closeAll、換畫面）不算一次遊玩、也不給金幣；走到結果畫面才算。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;
  const EC = D.ENGLISH_CONFIG;
  const LOCK_TEXT = { title: '🔒 英語小測驗在休息', text: '這個小測驗還要 {t} 才能再玩～' };

  let quiz = null;      // 目前的一場測驗；沒有 = 沒在測驗
  let sheet = null;
  let viewEl = null;
  let forced = [];      // englishForce：下一場測驗優先使用的題目 id
  let pill = null;
  let pillStatus = null;
  let pillSub = null;   // 計時器訂閱（只在休息中才訂閱）

  const bank = () => (Array.isArray(PG.QUIZ_BANK) ? PG.QUIZ_BANK : []);
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const byId = () => { const m = {}; bank().forEach((q) => { m[q.id] = q; }); return m; };
  const curQ = () => (quiz ? byId()[quiz.ids[quiz.idx]] : null);

  /* ---------------- 出題 ---------------- */
  /** 5 題不重複：先用 englishForce 指定的，其餘盡量單字填空與句型選擇各至少 2 題，避開最近 15 題（不夠再放寬） */
  function pickIds() {
    const b = bank();
    const map = byId();
    const n = Math.min(EC.questions, b.length);
    const recent = new Set(State.get().english.recent);
    const chosen = [];
    const used = new Set();
    forced.forEach((id) => { if (map[id] && !used.has(id) && chosen.length < n) { chosen.push(id); used.add(id); } });
    forced = [];
    const rest = [];
    const pool = (t, avoid) => b.filter((q) => (!t || q.t === t) && !used.has(q.id) && (!avoid || !recent.has(q.id)));
    const take = (arr) => arr.splice(Math.floor(Math.random() * arr.length), 1)[0];
    const add = (q) => { rest.push(q.id); used.add(q.id); };
    const have = (t) => chosen.concat(rest).filter((id) => map[id].t === t).length;
    ['blank', 'pattern'].forEach((t) => {
      while (have(t) < 2 && chosen.length + rest.length < n) {
        let p = pool(t, true);
        if (!p.length) p = pool(t, false);
        if (!p.length) break;
        add(take(p));
      }
    });
    while (chosen.length + rest.length < n) {
      let p = pool(null, true);
      if (!p.length) p = pool(null, false);
      if (!p.length) break;
      add(take(p));
    }
    return chosen.concat(shuffle(rest));
  }

  /* ---------------- 開始／結束 ---------------- */
  function open(roomId) {
    if (!State.has()) return null;
    if (sheet && !sheet.closed) return sheet;
    if (PG.Minigames.isActive()) { UI.toast('先把小遊戲玩完喔～'); return null; }
    roomId = roomId || State.get().room;
    const key = 'eng:' + roomId;
    if (State.cooldownLeft(key) > 0) { PG.Cooldown.lockModal(key, LOCK_TEXT); return null; }
    if (!bank().length) { UI.toast('題目還沒準備好，等一下再來喔～'); return null; }
    sheet = UI.sheet({
      title: '📖 英語小測驗', cls: 'sets-sheet english-sheet',
      onClose: () => { quiz = null; sheet = null; viewEl = null; paintPill(); }, // 中途關閉：不算遊玩、不給金幣
    });
    sheet.el.setAttribute('data-testid', 'english-screen');
    viewEl = h('div', { class: 'eng-view' });
    sheet.body.appendChild(viewEl);
    begin(roomId);
    return sheet;
  }

  function begin(roomId) {
    const ids = pickIds();
    if (!ids.length) { if (sheet) sheet.close(); return; }
    quiz = { roomId, key: 'eng:' + roomId, ids, idx: 0, correct: 0, answered: false, finished: false };
    showQuestion();
  }

  function markAsked(id) {
    const en = State.get().english;
    en.recent = en.recent.concat(id).slice(-15);
    State.scheduleSave();
  }

  /** 「今天英文金幣 120 / 300」；領滿了改成友善的提示（class capped） */
  function dailyLine() {
    const info = State.englishDailyInfo();
    return h('div', { class: 'eng-daily' + (info.left <= 0 ? ' capped' : ''), 'data-testid': 'english-daily' },
      info.left <= 0 ? '今天的英文金幣已經領滿囉，明天再來' : `今天英文金幣 ${info.earned} / ${info.cap}`);
  }

  /* ---------------- 題目畫面 ---------------- */
  /** 題目文字：___ 變成醒目的空格（文字內容保持 "___"） */
  function qNodes(text) {
    const parts = String(text).split('___');
    const out = [];
    parts.forEach((p, i) => {
      if (i > 0) out.push(h('span', { class: 'eng-gap' }, '___'));
      if (p) out.push(p);
    });
    return out;
  }

  function showQuestion() {
    if (!quiz || !viewEl) return;
    const q = curQ();
    if (!q) { finishTest(); return; }
    quiz.answered = false;
    markAsked(q.id);
    const n = quiz.ids.length;
    const feedback = h('div', { class: 'eng-feedback', 'data-testid': 'english-feedback', role: 'status' });
    const nextBtn = h('button', {
      class: 'btn btn-primary btn-big eng-next', 'data-action': 'english-next', 'data-testid': 'english-next', hidden: true, onClick: next,
    }, UI.label(quiz.idx >= n - 1 ? '看結果' : '下一題'));
    clear(viewEl);
    UI.append(viewEl, [
      h('div', { class: 'eng-head' },
        h('b', { 'data-testid': 'english-q-n' }, `第 ${quiz.idx + 1} / ${n} 題`),
        h('span', { class: 'eng-dots' }, quiz.ids.map((_, i) => h('i', { class: i < quiz.idx ? 'done' : i === quiz.idx ? 'cur' : '' })))),
      dailyLine(),
      h('div', { class: 'eng-type' }, q.t === 'blank' ? '單字填空' : '句型選擇'),
      h('div', { class: 'eng-q', 'data-testid': 'english-q-text' }, qNodes(q.q)),
      h('p', { class: 'eng-zh' }, q.zh),
      h('div', { class: 'eng-opts' }, q.o.map((text, i) => h('button', {
        class: 'eng-opt', 'data-testid': 'english-opt-' + i, 'data-action': 'english-opt-' + i, onClick: () => pick(i),
      }, text))),
      feedback,
      nextBtn,
    ]);
  }

  /** 點選一個選項（鎖定答案）。回傳是否答對；已經答過回傳 null */
  function pick(i) {
    if (!quiz || quiz.answered || quiz.finished || !viewEl) return null;
    const q = curQ();
    if (!q) return null;
    quiz.answered = true;
    const ok = i === q.a;
    if (ok) quiz.correct += 1;
    const opts = viewEl.querySelectorAll('.eng-opt');
    opts.forEach((b) => { b.disabled = true; });
    if (opts[q.a]) opts[q.a].classList.add('ok');
    if (!ok && opts[i]) opts[i].classList.add('soft'); // 錯的用柔和橘色，不用紅色
    const fb = viewEl.querySelector('.eng-feedback');
    clear(fb);
    fb.className = 'eng-feedback ' + (ok ? 'good' : 'gentle');
    if (ok) {
      fb.appendChild(h('div', null, UI.uiIcon('✨', 20, 'ui_burst'), ' 答對了！好棒！'));
      if (opts[q.a]) opts[q.a].appendChild(h('span', { class: 'eng-spark', 'aria-hidden': 'true' }, '✨'));
    } else {
      fb.appendChild(h('div', null, `沒關係～正確答案是『${q.o[q.a]}』，下次一定會！`));
      if (q.q.indexOf('___') >= 0) fb.appendChild(h('div', { class: 'eng-full' }, `完整句子：${q.q.replace('___', q.o[q.a])}`));
    }
    const nb = viewEl.querySelector('.eng-next');
    if (nb) nb.hidden = false;
    return ok;
  }

  function next() {
    if (!quiz || !quiz.answered || quiz.finished) return;
    if (quiz.idx >= quiz.ids.length - 1) finishTest();
    else { quiz.idx += 1; showQuestion(); }
  }

  /* ---------------- 結果畫面 ---------------- */
  function finishTest() {
    if (!quiz || quiz.finished) return;
    quiz.finished = true;
    const k = quiz.correct;
    const n = quiz.ids.length;
    const full = k * EC.goldPerCorrect;
    const gold = State.englishDailyAdd(Math.min(full, State.englishDailyInfo().left)); // 每日上限：只付剩下的額度（可能 0）
    const en = State.get().english;
    en.played += 1; en.correctTotal += k; en.goldTotal += gold; // goldTotal 記實際領到的
    if (gold) State.addGold(gold);       // 走一般的金幣 API，HUD 會更新
    const cd = State.countPlay(quiz.key); // 走到結果畫面才算一次遊玩（同時存檔）
    State.save();
    showResult(k, n, gold, cd, full);
  }

  function showResult(k, n, gold, cd, full) {
    const msg = k >= n ? '全對！太厲害了！' : k >= 3 ? '很棒喔！' : k >= 1 ? '繼續加油，你做得到！' : '沒關係，多看幾次就會了！';
    const roomId = quiz.roomId;
    const again = h('button', {
      class: 'btn btn-primary', 'data-action': 'english-again', 'data-testid': 'english-again', disabled: cd.locked ? true : null,
      onClick: () => { if (State.cooldownLeft('eng:' + roomId) > 0) { PG.Cooldown.lockModal('eng:' + roomId, LOCK_TEXT); return; } begin(roomId); },
    }, UI.label('🔁 再玩一次'));
    clear(viewEl);
    UI.append(viewEl, [
      h('div', { class: 'eng-result', 'data-testid': 'english-result' },
        h('div', { class: 'eng-result-title' }, UI.uiIcon(k >= 3 ? '🏆' : '🎉', 56)),
        h('div', { class: 'eng-score', 'data-testid': 'english-score' }, `答對 ${k} / ${n} 題`),
        h('div', { class: 'final-stars eng-stars', 'aria-label': k + ' 顆星' }, Array.from({ length: n }, (_, i) => h('span', { class: i < k ? 'on' : '' }, i < k ? '★' : '☆'))),
        h('p', { class: 'eng-tier' }, msg),
        h('div', { class: 'eng-reward', 'data-testid': 'english-reward' },
          gold ? UI.rewardChips({ gold, magic: 0, clothing: [] })
            : k > 0 ? '今天的英文金幣已經領滿囉，明天再來'  // 答對了但今天的額度已滿
              : '這次沒有金幣，下次一定可以！'),
        gold > 0 && gold < full ? h('p', { class: 'eng-partial', 'data-testid': 'english-partial' }, `今天只剩 ${gold} 金幣可領，已全部領取囉`) : null,
        dailyLine(),
        cd.locked
          ? h('p', { class: 'eng-rest' }, UI.uiIcon('🔒', 16), ` 這個房間的小測驗要休息 ${Math.round(EC.lockMs / 60000)} 分鐘囉～去玩玩別的吧！`)
          : h('p', { class: 'eng-rest' }, `還能玩 ${cd.left} 次`),
        h('div', { class: 'eng-buttons' }, again,
          h('button', { class: 'btn btn-soft', 'data-action': 'english-close', 'data-testid': 'english-close', onClick: () => { if (sheet) sheet.close(); } }, UI.label('關閉')))),
    ]);
    if (k >= n) UI.confetti(sheet.el, 14);
  }

  /* ---------------- 舞台上的小按鈕（每個房間都有） ---------------- */
  function paintPill() {
    if (!pill) return;
    const show = State.has() && PG.currentScreen === 'main';
    pill.hidden = !show;
    if (!show) { dropSub(); return; }
    const key = 'eng:' + State.get().room;
    const left = State.cooldownLeft(key);
    const text = left > 0 ? '休息中 ' + PG.Cooldown.fmt(left) : `還能玩 ${State.cooldownPlaysLeft(key)} 次`;
    pill.classList.toggle('locked', left > 0);
    if (pillStatus.textContent !== text) pillStatus.textContent = text;
    if (left > 0) ensureSub(); else dropSub();
  }
  function ensureSub() {
    if (pillSub) return;
    pillSub = PG.Cooldown.subscribe(() => { paintPill(); return !!pillSub; });
  }
  function dropSub() {
    if (!pillSub) return;
    const f = pillSub;
    pillSub = null;
    f();
  }

  /** 由 main.js 在 Castle.mount 之後呼叫一次（Castle.mount 會清空場景，所以不能更早建立） */
  function mountPill() {
    const scene = root.document.getElementById('scene');
    if (!scene || pill) return;
    pillStatus = h('small', { class: 'eng-pill-status', 'data-testid': 'english-status' });
    pill = h('button', {
      class: 'english-pill', 'data-action': 'english-test', 'data-testid': 'english-btn', hidden: true,
      onClick: () => { if (State.has()) open(State.get().room); },
    }, h('span', { class: 'eng-pill-title' }, '📖 英語小測驗'), pillStatus);
    scene.appendChild(pill);
    PG.bus.on('change', paintPill);   // 換房間、金幣等任何狀態改變
    PG.bus.on('screen', paintPill);
    paintPill();
  }

  PG.English = {
    open, mountPill,
    isOpen: () => !!(sheet && !sheet.closed),
    force(ids) { forced = Array.isArray(ids) ? ids.slice() : []; },
    state: () => (State.has() ? JSON.parse(JSON.stringify(State.get().english)) : null),
    quiz: () => (quiz ? { ids: quiz.ids.slice(), idx: quiz.idx, correct: quiz.correct, answered: quiz.answered, finished: quiz.finished, roomId: quiz.roomId } : null),
    answerOk() { const q = curQ(); return q ? pick(q.a) : null; },
    answerWrong() { const q = curQ(); if (!q) return null; const i = q.o.findIndex((_, x) => x !== q.a); return pick(i); },
    next,
  };
})(window);
