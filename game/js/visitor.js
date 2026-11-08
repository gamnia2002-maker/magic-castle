/* =========================================================
 * visitor.js — v1.8：來訪公主＋撲克牌比大小（三戰兩勝）
 * 規則見 docs/SPEC_R6_PETS.md 第 3 節。狀態：State.visitor（pending / cooldownUntil / wins / losses / played）。
 * 贏了 → 寵物神秘禮服（State.petGrantMystery；5 套都有了就 50 金幣）。不花任何金幣或抽獎券，輸了也沒有損失。
 * 冷卻一律用 State.now()（advanceTime 有效，重新載入也算）。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;
  const PC = D.PET_CONFIG;

  const SUITS = ['♠', '♥', '♦', '♣'];
  const rankText = (r) => (r <= 10 ? String(r) : ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r]);
  const isRed = (s) => s === '♥' || s === '♦';
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  function newDeck() { // 標準 52 張，A 最大（14）
    const d = [];
    SUITS.forEach((s) => { for (let r = 2; r <= 14; r++) d.push({ rank: r, suit: s }); });
    return shuffle(d);
  }
  const clampRank = (n) => Math.max(2, Math.min(14, Math.floor(Number(n)) || 2));
  const randSuit = () => SUITS[Math.floor(Math.random() * SUITS.length)];

  let chanceOverride = null; // setVisitChance：測試用（null = 用 PET_CONFIG.visitChance）
  let forcedPairs = [];      // forcePoker：接下來幾次抽牌用的 [我的點數, 她的點數]
  let match = null;          // 進行中的一場撲克牌
  let lastMatch = null;      // 上一場的摘要（getPoker 在沒有進行中的比賽時回傳）
  let sheet = null;
  let view = null;
  let ui = null;             // 撲克牌畫面上的元素
  let btn = null;            // 備用的小按鈕（大立繪被收起來時才出現）
  let avatar = null;
  let btnSig = '';
  let sceneEl = null;
  let stageEl = null;        // 房間底部的大立繪覆蓋層 visitor-stage
  let stageSig = '';
  let stageMode = null;      // 'ask' | 'goodbye' | null
  let stageId = null;
  let stageText = '';
  let hiddenAt = null;       // 玩家按 ✕ 收起的那位來訪者（pending.at）
  let goodbye = null;        // { id, text, auto, timer }：道別畫面（只存在記憶體，不存檔）

  const visName = (id) => (D.visitorById[id] || {}).name || '公主';
  const ASK_TEXT = (id) => `我是${visName(id)}！要不要和我玩撲克牌比大小？三戰兩勝喔～`;
  const DISMISS_TEXT = '沒問題～下次再來找妳玩！';
  const LOSE_TEXT = '和妳玩好開心！下次再一起玩喔～';

  /* ---------------- 房間底部的大立繪 ---------------- */
  /** 由 main.js 在 Castle.mount 之後呼叫一次 */
  function mount() {
    const scene = root.document.getElementById('scene');
    if (!scene || btn) return;
    sceneEl = scene;
    avatar = h('span', { class: 'vis-av' });
    btn = h('button', {
      class: 'visitor-btn', 'data-testid': 'visitor-btn', 'data-action': 'visitor-open', hidden: true, 'aria-label': '有公主來拜訪',
      onClick: () => open(),
    }, avatar, h('span', { class: 'vis-tag' }, '♥ 來玩囉'));
    scene.appendChild(btn); // 在英語小按鈕之後加入：版面上放在它的正上方
    stageEl = h('div', { class: 'visitor-stage', 'data-testid': 'visitor-stage', hidden: true });
    scene.appendChild(stageEl);
    PG.bus.on('change', paint);
    PG.bus.on('screen', () => {
      hiddenAt = null; // 重新回到主畫面時，她還在就再出現一次
      if (PG.currentScreen !== 'main') dropGoodbye();
      paint();
    });
    PG.bus.on('assets', () => { btnSig = ''; stageSig = ''; paint(); });
    PG.bus.on('room-enter', (roomId) => maybeSpawn(roomId));
    paint();
  }

  /** 全身立繪：visitors/<id>_full.png → 找不到退回縮圖 visitors/<id>.png → 再不行就是 👸 */
  function figure(id) {
    const box = h('div', { class: 'vs-fig' }, h('span', { class: 'vs-emoji' }, (D.visitorById[id] || {}).emoji || '👸'));
    function addImg(url, onFail) {
      if (!url) { onFail(); return; }
      const img = new root.Image();
      img.className = 'vs-img';
      img.alt = '';
      img.draggable = false;
      img.onload = () => { box.classList.add('has-img'); };
      img.onerror = () => { img.remove(); onFail(); };
      img.src = url;
      box.appendChild(img);
    }
    addImg(PG.Assets.visitorFull(id), () => addImg(PG.Assets.visitor(id), () => { /* 都沒有 → emoji */ }));
    return box;
  }

  function dropGoodbye() {
    if (goodbye && goodbye.timer) clearTimeout(goodbye.timer);
    goodbye = null;
  }

  /** 婉拒：大立繪說再見（記錄冷卻是立刻生效的，畫面只是演出），約 4 秒後自動離開 */
  function dismiss(id) {
    dropGoodbye();
    goodbye = { id, text: DISMISS_TEXT, auto: true, timer: null };
    State.visitorClear(); // pending = null、開始 15 分鐘冷卻（觸發 change → paint）
    paint();
  }

  /** 「掰掰～」：淡出離開 */
  function bye() {
    if (!goodbye || !stageEl) return;
    if (goodbye.timer) { clearTimeout(goodbye.timer); goodbye.timer = null; }
    stageEl.classList.add('leaving');
    setTimeout(() => {
      goodbye = null;
      if (stageEl) stageEl.classList.remove('leaving');
      paint();
    }, 350);
  }

  function buildStage(mode, id, text) {
    clear(stageEl);
    const bubble = h('div', { class: 'vs-bubble ' + mode, 'data-testid': mode === 'ask' ? 'visitor-dialog' : 'visitor-goodbye', role: 'status' }, text);
    let buttons;
    if (mode === 'ask') {
      buttons = h('div', { class: 'vs-buttons' },
        h('button', { class: 'btn btn-primary vs-btn', 'data-action': 'visitor-play', 'data-testid': 'visitor-play', onClick: () => openPoker(id) }, UI.label('好呀，一起玩！')),
        h('button', { class: 'btn btn-soft vs-btn', 'data-action': 'visitor-dismiss', 'data-testid': 'visitor-dismiss', onClick: () => dismiss(id) }, UI.label('下次再玩好嗎？')));
    } else {
      buttons = h('div', { class: 'vs-buttons single' },
        h('button', { class: 'btn btn-primary vs-btn', 'data-action': 'visitor-bye', 'data-testid': 'visitor-bye', onClick: bye }, UI.label('掰掰～')));
    }
    const hideBtn = mode === 'ask'
      ? h('button', {
        class: 'vs-hide', 'data-action': 'visitor-hide', 'data-testid': 'visitor-hide', 'aria-label': '先收起來',
        onClick: () => { const p = State.visitor().pending; hiddenAt = p ? p.at : null; paint(); },
      }, UI.uiIcon('✕', 18))
      : null;
    UI.append(stageEl, [figure(id), bubble, hideBtn, buttons]);
  }

  /**
   * 決定要顯示什麼：
   *  - 道別（goodbye）優先；其次是「有來訪者且沒被收起來」→ 詢問；撲克牌視窗開著時覆蓋層先退下。
   *  - 覆蓋層沒顯示、但有來訪者時 → 顯示備用的小按鈕。
   */
  function paint() {
    if (!stageEl || !btn) return;
    const has = State.has();
    const pend = has ? State.visitor().pending : null;
    const onMain = has && PG.currentScreen === 'main';
    const pokerOpen = !!(sheet && !sheet.closed);
    let mode = null; let id = null; let text = '';
    if (onMain && !pokerOpen) {
      if (goodbye) { mode = 'goodbye'; id = goodbye.id; text = goodbye.text; }
      else if (pend && hiddenAt !== pend.at) { mode = 'ask'; id = pend.id; text = ASK_TEXT(pend.id); }
    }
    const shown = !!mode;
    stageEl.hidden = !shown;
    if (sceneEl) sceneEl.classList.toggle('visitor-on', shown); // 蓋住下面的英語小按鈕與妖精（CSS）
    const sig = mode ? `${mode}|${id}|${text}|${PG.Assets.manifest ? 1 : 0}` : '';
    if (sig !== stageSig) {
      stageSig = sig;
      if (shown) buildStage(mode, id, text);
    }
    stageMode = mode; stageId = id; stageText = text;
    if (mode === 'goodbye' && goodbye && goodbye.auto && !goodbye.timer) goodbye.timer = setTimeout(bye, 4000);
    // 備用小按鈕
    const showBtn = !!pend && onMain && !pokerOpen && !shown;
    btn.hidden = !showBtn;
    if (showBtn) {
      const bsig = pend.id + '|' + (PG.Assets.manifest ? 1 : 0);
      if (bsig !== btnSig) {
        btnSig = bsig;
        const def = D.visitorById[pend.id];
        clear(avatar).appendChild(UI.assetBox(PG.Assets.visitor(pend.id), { emoji: def.emoji, colors: ['#fde4ef', '#e6dcfb'] }, 'vis-av-img'));
        btn.setAttribute('aria-label', `${def.name}來拜訪`);
      }
    }
  }

  /** 進入房間時有機率讓公主來訪：要有寵物、沒有別的來訪者、冷卻已過、沒有其他視窗或小遊戲 */
  function maybeSpawn(roomId) {
    if (!State.has() || PG.currentScreen !== 'main') return;
    const v = State.visitor();
    if (!State.pet().species || v.pending) return;
    if (State.now() < v.cooldownUntil) return;
    if (UI.topOverlay() || PG.Minigames.isActive()) return;
    const chance = chanceOverride != null ? chanceOverride : PC.visitChance;
    if (Math.random() >= chance) return;
    State.visitorSpawn(null, roomId);
    // 大立繪（visitor-stage）會自己宣告來訪，所以不再跳提示（會蓋住對話泡泡）；萬一大立繪沒有顯示才補一個提示
    if (!stageInfo().shown) UI.toast('有一位公主來找妳玩囉～', 2200, 'top');
  }

  /* ---------------- 打開來訪（大立繪）與撲克牌視窗 ---------------- */
  /** openVisitor：把大立繪叫出來（被收起來也會再出現）。回傳 visitorStage() 的資訊 */
  function open() {
    if (!State.has()) return null;
    const pend = State.visitor().pending;
    if (!pend) { UI.toast('現在沒有公主來拜訪喔～'); return null; }
    hiddenAt = null;
    paint();
    return stageInfo();
  }

  function stageInfo() {
    return { shown: !!(stageEl && !stageEl.hidden), mode: stageMode, id: stageId, text: stageText };
  }

  /** 「好呀，一起玩！」：直接進入撲克牌（沒有中間的介紹視窗） */
  function openPoker(id) {
    if (!State.has()) return null;
    if (sheet && !sheet.closed) return sheet;
    const def = D.visitorById[id] || D.VISITORS[0];
    sheet = UI.sheet({ title: `${def.emoji} 和${def.name}玩撲克牌`, cls: 'sets-sheet vis-sheet', onClose: onClosed });
    sheet.el.setAttribute('data-testid', 'visitor-sheet');
    view = h('div', { class: 'vis-view' });
    sheet.body.appendChild(view);
    startMatch(def.id);
    paint(); // 撲克牌視窗開著時，房間裡的大立繪先退下
    return sheet;
  }

  /** 結束後回到房間的道別文字（獎勵與冷卻在比賽結束時就已經發好，這裡只是演出） */
  function endText(m) {
    if (m.outcome === 'win') {
      const r = m.reward;
      if (r && r.kind === 'mystery') return `妳好厲害！送妳的${(D.petMysteryById[r.id] || {}).name || '神秘禮服'}要好好珍惜喔～下次見！`;
      return `妳好厲害！送妳的 ${r && r.gold ? r.gold : PC.pokerGoldWhenFull} 金幣收好囉～下次見！`;
    }
    return LOSE_TEXT;
  }

  function onClosed() {
    const m = match;
    sheet = null; view = null; ui = null;
    if (m && !m.done) { // 比賽中途離開 = 婉拒：開始冷卻、沒有獎勵，也一樣說再見
      match = null;
      dropGoodbye();
      goodbye = { id: m.visitor, text: DISMISS_TEXT, auto: true, timer: null };
      State.visitorClear();
    } else if (m && m.done) { // 打完了：回到房間，大立繪還在，說道別的話
      dropGoodbye();
      goodbye = { id: m.visitor, text: endText(m), auto: false, timer: null };
    }
    paint();
  }

  /* ---------------- 撲克牌 ---------------- */
  function cardEl(testid, who) {
    return h('div', { class: 'pcard', 'data-testid': testid, 'aria-label': who },
      h('div', { class: 'pcard-in' },
        h('div', { class: 'pcard-back' }, '♥'),
        h('div', { class: 'pcard-front' }, h('span', { class: 'pc-rank' }), h('span', { class: 'pc-suit' }))));
  }
  function showCard(card, c) {
    card.querySelector('.pc-rank').textContent = rankText(c.rank);
    card.querySelector('.pc-suit').textContent = c.suit;
    card.classList.toggle('red', isRed(c.suit));
    card.classList.remove('deal');
    void card.offsetWidth; // 重新觸發翻牌動畫
    card.classList.add('revealed', 'deal');
  }

  function startMatch(id) {
    if (!sheet || !view) return;
    match = { visitor: id, deck: newDeck(), me: 0, her: 0, rounds: [], done: false, outcome: null, reward: null };
    const name = visName(id);
    const cardMe = cardEl('poker-card-me', '妳的牌');
    const cardHer = cardEl('poker-card-her', `${name}的牌`);
    const score = h('div', { class: 'poker-score', 'data-testid': 'poker-score' });
    const msg = h('div', { class: 'poker-msg', 'data-testid': 'poker-msg', role: 'status' }, '按「抽牌」，看誰的牌比較大！');
    const drawBtn = h('button', { class: 'btn btn-primary btn-big', 'data-action': 'poker-draw', 'data-testid': 'poker-draw', onClick: () => draw() }, UI.label('抽牌'));
    const result = h('div', { class: 'poker-result', 'data-testid': 'poker-result', hidden: true });
    // 「妳 x : y 公主」：妳在左邊、公主在右邊，和計分板的順序一致
    const screen = h('div', { class: 'poker-screen', 'data-testid': 'poker-screen' },
      score,
      h('div', { class: 'poker-table' },
        h('div', { class: 'poker-side' }, h('div', { class: 'poker-av me' }, UI.uiIcon('👸', 44)), h('b', null, '妳'), cardMe),
        h('div', { class: 'poker-vs' }, 'VS'),
        h('div', { class: 'poker-side' }, h('div', { class: 'poker-av' }, UI.assetBox(PG.Assets.visitor(id), { emoji: D.visitorById[id].emoji, colors: ['#fde4ef', '#e6dcfb'] }, 'vis-av-img')),
          h('b', null, name), cardHer)),
      msg, drawBtn, result);
    ui = { screen, score, msg, cardMe, cardHer, drawBtn, result };
    clear(view);
    UI.append(view, [screen]);
    paintScore();
  }

  function paintScore() { if (ui && match) ui.score.textContent = `妳 ${match.me} : ${match.her} 公主`; }

  /**
   * 抽一輪牌（按鈕與 __game.pokerDraw 共用）。回傳 { me, her, meSuit, herSuit, result:'win'|'lose'|'tie', score:{me,her}, done, outcome, reward }；
   * 沒有進行中的比賽（或已結束）→ null。平手不計分，重抽。先拿到 PET_CONFIG.winsNeeded 勝的人獲勝。
   */
  function draw() {
    if (!match || match.done) return null;
    let a; let b;
    if (forcedPairs.length) {
      const p = forcedPairs.shift();
      a = { rank: clampRank(p[0]), suit: randSuit() };
      b = { rank: clampRank(p[1]), suit: randSuit() };
    } else {
      if (match.deck.length < 2) match.deck = newDeck();
      a = match.deck.pop();
      b = match.deck.pop();
    }
    const result = a.rank > b.rank ? 'win' : a.rank < b.rank ? 'lose' : 'tie';
    if (result === 'win') match.me += 1; else if (result === 'lose') match.her += 1;
    match.rounds.push({ me: a.rank, her: b.rank, result });
    const done = match.me >= PC.winsNeeded || match.her >= PC.winsNeeded;
    if (done) {
      match.done = true;
      match.outcome = match.me >= PC.winsNeeded ? 'win' : 'lose';
      match.reward = match.outcome === 'win' ? State.petGrantMystery() : null; // 贏：神秘禮服（全收集了給 50 金幣）
      State.visitorFinish(match.outcome === 'win');                              // 記錄勝負、她離開、開始冷卻
    }
    const info = {
      me: a.rank, her: b.rank, meSuit: a.suit, herSuit: b.suit, result, score: { me: match.me, her: match.her },
      done, outcome: done ? match.outcome : null, reward: done ? match.reward : null,
    };
    lastMatch = { visitor: match.visitor, me: match.me, her: match.her, rounds: match.rounds.slice(), done, outcome: match.outcome, reward: match.reward };
    if (ui) paintRound(a, b, info);
    return info;
  }

  function paintRound(a, b, info) {
    showCard(ui.cardMe, a);
    showCard(ui.cardHer, b);
    paintScore();
    ui.msg.textContent = info.result === 'tie' ? '平手！再抽一次～'
      : info.result === 'win' ? '這一局妳贏了！' : '這一局公主贏了～再接再厲！';
    if (info.done) {
      ui.drawBtn.hidden = true;
      ui.screen.classList.add('ended'); // 結束後把牌桌縮小，結果與按鈕才不會掉到畫面外
      showResult(info);
    }
  }

  function showResult(info) {
    const box = ui.result;
    const name = visName(match.visitor);
    clear(box);
    box.hidden = false;
    if (info.outcome === 'win') {
      const r = info.reward;
      if (r && r.kind === 'mystery') {
        const def = D.petMysteryById[r.id];
        const sp = State.pet().species || D.PET_SPECIES[0].id;
        UI.append(box, [
          h('p', { class: 'poker-result-text' }, `妳贏了！${name}送妳一套神秘禮服：${def.name}！`),
          h('div', { class: 'poker-result-art' }, PG.Pets.petArt(sp, r.id)),
          h('p', { class: 'poker-result-desc' }, def.desc),
          h('div', { class: 'vis-buttons' },
            h('button', { class: 'btn btn-primary', 'data-action': 'poker-wear', 'data-testid': 'poker-wear',
              onClick: () => { State.petDress(r.id); UI.toast(`幫寶貝穿上了「${def.name}」！`); if (sheet) sheet.close(); } }, UI.label('幫寶貝穿上')),
            h('button', { class: 'btn btn-soft', 'data-action': 'poker-ok', 'data-testid': 'poker-ok', onClick: () => { if (sheet) sheet.close(); } }, UI.label('好開心！'))),
        ]);
      } else {
        const gold = r && r.gold ? r.gold : PC.pokerGoldWhenFull;
        UI.append(box, [
          h('p', { class: 'poker-result-text' }, `妳贏了！神秘禮服都收集齊了，${name}送妳 ${gold} 金幣～`),
          UI.rewardChips({ gold, magic: 0, clothing: [] }),
          h('div', { class: 'vis-buttons' }, h('button', { class: 'btn btn-primary', 'data-action': 'poker-ok', 'data-testid': 'poker-ok', onClick: () => { if (sheet) sheet.close(); } }, UI.label('好開心！'))),
        ]);
      }
      UI.confetti(sheet.el, 16);
    } else {
      UI.append(box, [
        h('p', { class: 'poker-result-text' }, `好可惜～下次一定有機會！${name}說和妳玩好開心`),
        h('div', { class: 'vis-buttons' }, h('button', { class: 'btn btn-primary', 'data-action': 'poker-ok', 'data-testid': 'poker-ok', onClick: () => { if (sheet) sheet.close(); } }, UI.label('好的'))),
      ]);
    }
  }

  PG.Visitor = {
    mount, open, draw,
    force(pairs) { forcedPairs = Array.isArray(pairs) ? pairs.filter((p) => Array.isArray(p) && p.length >= 2) : []; },
    setChance(x) { chanceOverride = (x == null || isNaN(Number(x))) ? null : Number(x); return chanceOverride; },
    /** 目前（或上一場）撲克牌的摘要；從來沒玩過 → null */
    poker() {
      const m = match
        ? { visitor: match.visitor, me: match.me, her: match.her, rounds: match.rounds.slice(), done: match.done, outcome: match.outcome, reward: match.reward }
        : lastMatch;
      return m ? Object.assign({ active: !!(match && !match.done) }, m) : null;
    },
    refresh: paint,
    stage: stageInfo,     // visitorStage() hook：{ shown, mode:'ask'|'goodbye'|null, id, text }
  };
})(window);
