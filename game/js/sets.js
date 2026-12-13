/* =========================================================
 * sets.js — Round 4：套裝中心（入口卡片）＋神秘抽獎畫面
 * 規則與資料在 state.js（State.doDraw 等）與 data.js（SETS / SETS_CONFIG）。
 * 收藏冊 openBook()、舞會 openBall() 目前是「即將開放」佔位，之後的呼叫會補上。
 * 純金幣／抽獎券，沒有任何真錢購買介面。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;
  const SC = D.SETS_CONFIG;

  const Sets = PG.Sets = {
    ballJitter: null, // 測試用：強制舞會評審的個人加減分（null = 隨機）
    openHub, openDraw, openBook, openBall, updateBadge, zoomButton,
    previewWorn() {
      const look = State.heroineLook();
      if (!look.setId) return PG.Wardrobe.open();
      enlarge(look.label, () => PG.HUD.heroineArt(), () => PG.Wardrobe.open('closet', 'sets'), null, '打開衣櫥');
    },
  };

  /* ---------------- 小工具 ---------------- */
  function cardArt(def) {
    return UI.assetBox(PG.Assets.setCard(def.id), { emoji: def.emoji, label: def.name, colors: def.colors });
  }

  function enlarge(name, art, details, locked, actionText) {
    const remaining = locked && State.royalProgress().remaining + 3 *
      D.QUIZ_SETS.filter(s => !State.setOwned(s.id)).indexOf(locked);
    const buttons = [{ label: '返回', cls: 'btn-soft' }];
    if (details) buttons.push({ label: actionText || '套裝詳情與穿搭', cls: 'btn-primary', onClick: details });
    const frame = h('button', { class: 'zoom-picture', 'aria-label': '切換放大倍率', 'aria-pressed': 'false',
      onClick: () => {
        const large = frame.classList.toggle('magnified');
        frame.setAttribute('aria-pressed', String(large));
        const pane = frame.parentElement;
        pane.scrollLeft = (pane.scrollWidth - pane.clientWidth) / 2;
        pane.scrollTop = 0;
      } }, art());
    UI.modal({ title: name || '公主圖卡', cls: 'outfit-viewer', buttons,
      body: h('div', null, h('div', { class: 'zoom-pane' }, frame),
        h('small', null, '點圖放大或縮小，放大後可滑動欣賞'),
        locked && h('div', { class: 'quiz-only' }, '答題限定 · 蓋比歐王子與安琪拉公主',
          h('div', { class: 'royal-progress' }, '再答對 ' + remaining + ' 題，解鎖這套禮服'))) });
  }

  function zoomButton(cls, art, name) {
    return h('button', { class: cls + ' zoom-open', 'aria-label': '放大' + (name || '公主圖卡'),
      onClick: () => enlarge(name, art) }, art());
  }

  const ownedCount = () => D.SETS.filter((s) => State.setOwned(s.id)).length;
  const sIcon = (id, emoji, size) => UI.setuiIcon(id, emoji, size);

  /** 抽獎檢查失敗時的友善訊息 */
  function messageFor(chk) {
    if (chk.reason === 'all') return `抽獎的 ${D.DRAW_SETS.length} 套已集滿！`;
    if (chk.reason === 'tickets') return `還沒有抽獎券喔～再完成 ${chk.need} 個任務就會有一張！`;
    if (chk.reason === 'gold') return `金幣還差 ${chk.short} 枚～先去賺一些吧！`;
    return '';
  }

  /** 底部「套裝」按鈕上的紅點：有抽獎券或舞會邀請函時顯示 */
  function updateBadge() {
    const el = root.document.querySelector('.dock-btn[data-action="sets-hub"] .dock-badge');
    if (!el) return;
    el.hidden = !(State.has() && ((State.tickets() > 0 && !State.drawComplete()) || State.invites() > 0 || claimable()));
  }
  /** 有任何一個系列集滿、還沒領取獎勵 */
  function claimable() {
    return Object.keys(D.SERIES).some((k) => { const p = State.seriesProgress(k); return p.complete && !p.claimed; });
  }
  PG.bus.on('change', updateBadge);
  PG.bus.on('screen', updateBadge);
  PG.bus.on('ticket', (e) => {
    setTimeout(() => UI.toast(e.n === 1 ? '獲得 1 張抽獎券！' : `獲得 ${e.n} 張抽獎券！`, 2200), 250);
  });

  /* ---------------- 入口：三張大卡片 ---------------- */
  let currentHub = null;
  function openHub() {
    if (!State.has()) return null;
    if (currentHub && !currentHub.closed) return currentHub; // 已經開著就不要疊第二個
    const m = UI.modal({ title: '套裝', cls: 'sets-hub', body: h('div', { class: 'hub-cards' }) });
    currentHub = m;
    const box = m.body.firstChild;
    const card = (action, iconId, emoji, title, lines, fn, dot) => h('button', {
      class: 'hub-card', 'data-action': action,
      onClick: () => { m.close(); fn(); },
    }, h('span', { class: 'hub-art' }, sIcon(iconId, emoji, 58)),
    h('span', { class: 'hub-info' }, h('b', null, title), lines.map((t) => h('small', null, t))),
    dot ? h('span', { class: 'hub-dot', 'aria-label': '有獎勵可以領取' }) : null);
    const all = State.drawComplete();
    UI.append(box, [
      card('hub-draw', 'draw_machine', '🎰', '神秘抽獎', [`抽獎券 ×${State.tickets()}`, all ? '抽獎套裝已集滿！' : '每次都有機會抽到套裝喔！'], openDraw),
      card('hub-book', 'book_closed', '📖', '套裝收藏冊', [`已收集 ${ownedCount()}/${D.SETS.length} 套`], () => openBook(), claimable()),
      card('hub-ball', 'ball_invite', '💌', '舞會時間', [`舞會邀請函 ×${State.invites()}`], openBall, State.invites() > 0),
    ]);
    return m;
  }

  /** 暫時的「即將開放」畫面（之後會換成真正的收藏冊／舞會） */
  function comingSoon(title, iconId, emoji, action) {
    return UI.modal({
      title, cls: 'sets-soon',
      body: h('div', { class: 'soon' }, sIcon(iconId, emoji, 72), h('p', null, '即將開放，敬請期待！')),
      buttons: [{ label: '返回', cls: 'btn-soft', action: action + '-back', onClick: () => openHub() }],
    });
  }
  /* ---------------- 舞會時間 ---------------- */
  let currentBall = null;
  /**
   * 全螢幕舞會畫面（sheet 做成滿版，背景 sets.ball_bg）。兩個階段：
   *  1) 準備：公主圖卡（同一個 heroineArt，隨換裝即時更新）、穿搭檢查、邀請函、按鈕
   *  2) 評審：3 位妖精依序出現（可點一下跳過）→ 總分、星星、獎勵 → 再跳一支舞／回到城堡
   * 開始舞會時才消耗 1 張邀請函（State.attendBall），用 starting 旗標避免連點開兩場。
   */
  function openBall() {
    if (!State.has()) return null;
    if (currentBall && !currentBall.sh.closed) { currentBall.render(); return currentBall.sh; }
    let phase = 'dress'; // 'dress' | 'judge'
    let starting = false;
    let timers = [];
    let skipFn = null;
    const sh = UI.sheet({ title: '舞會時間', cls: 'sets-sheet ball-sheet', onClose: () => { timers.forEach(clearTimeout); timers = []; skipFn = null; starting = false; } });
    sh.el.dataset.testid = 'ball-screen';
    sh.el.setAttribute('data-testid', 'ball-screen');
    const bg = PG.Assets.ballBg();
    if (bg) sh.body.style.backgroundImage = `linear-gradient(rgba(255,247,234,.18), rgba(255,247,234,.35)), url("${bg}")`;
    sh.body.classList.add('ball-body');
    const view = h('div', { class: 'ball-view' });
    sh.body.appendChild(view);
    const off = PG.bus.on('change', () => { if (sh.closed) { off(); return; } if (phase === 'dress') render(); });

    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    const worn = () => Object.assign({}, State.get().clothes.worn);

    function render() { if (phase === 'dress') renderDress(); }

    /* ----- 準備畫面 ----- */
    function checkRows() {
      const w = State.get().clothes.worn;
      const setDef = w.set && D.setById[w.set];
      const rows = [{ slot: 'set', name: '套裝', val: setDef ? setDef.name : null, star: false }];
      [['crown', '皇冠'], ['necklace', '項鍊'], ['earrings', '耳環'], ['bracelet', '手環']].forEach(([slot, name]) => {
        const it = D.clothingById[w[slot]];
        rows.push({ slot, name, val: it ? it.name : null, star: !!(it && setDef && setDef.pieces.indexOf(it.id) >= 0) });
      });
      return rows;
    }

    function renderDress() {
      clear(view);
      const inv = State.invites();
      const rows = checkRows();
      const check = h('div', { class: 'ball-check', 'data-testid': 'ball-check' },
        h('h4', null, '穿搭檢查'),
        rows.map((r) => h('div', { class: 'ck-row' + (r.val ? ' on' : ''), 'data-slot': r.slot, 'data-on': r.val ? '1' : '0' },
          h('span', { class: 'ck-name' }, r.name),
          h('span', { class: 'ck-val' }, r.val || '－'),
          h('span', { class: 'ck-mark' }, r.val ? '✓' : '－', r.star ? h('span', { class: 'ck-star', title: '配套' }, '★') : null))),
        h('p', { class: 'ck-hint' }, '配套越完整，妖精們給的分數越高喔～'));
      const startBtn = h('button', { class: 'btn btn-primary btn-big', 'data-action': 'ball-start', disabled: inv < 1 ? true : null, onClick: start },
        UI.label('✨ 開始舞會'));
      UI.append(view, [
        h('div', { class: 'ball-invite-row' },
          UI.setuiIcon('ball_invite', '💌', 44),
          h('span', null, '舞會邀請函 ', h('b', { 'data-testid': 'ball-invites' }, '×' + inv))),
        inv < 1 ? h('div', { class: 'ball-msg' }, `再完成 ${State.inviteNeed()} 個任務就有新的邀請函！`) : null,
        h('div', { class: 'ball-main' },
          zoomButton('ball-card', () => PG.HUD.heroineArt(worn(), 'ball-art'), State.heroineLook(worn()).label),
          check),
        h('div', { class: 'ball-buttons' },
          startBtn,
          h('div', { class: 'ball-row' },
            h('button', { class: 'btn btn-soft', 'data-action': 'ball-wardrobe', onClick: () => PG.Wardrobe.open() }, UI.label('🪞 換裝')),
            h('button', { class: 'btn btn-soft', 'data-action': 'ball-matching', onClick: matching }, UI.label('🎁 一鍵穿上配套')),
            h('button', { class: 'btn btn-soft', 'data-action': 'ball-close', onClick: () => sh.close() }, UI.label('離開')))),
      ]);
    }

    /** 一鍵穿上配套：穿著套裝 → 補齊它的配套首飾；沒穿但有套裝 → 穿上最新取得的套裝＋首飾 */
    function matching() {
      const st = State.get();
      let id = st.clothes.worn.set;
      if (!id) {
        id = st.sets.owned[st.sets.owned.length - 1];
        if (!id) { UI.toast('還沒有套裝，去抽獎看看吧～'); return; }
        State.wearSet(id);
      }
      State.wearSetPieces(id);
      UI.toast(`穿上了「${D.setById[id].name}」的配套！`);
    }

    /* ----- 評審畫面 ----- */
    function start() {
      if (starting) return;
      starting = true;
      const res = State.attendBall(); // 這一刻才消耗邀請函
      if (!res.ok) { starting = false; UI.toast(`再完成 ${res.need} 個任務就有新的邀請函！`); renderDress(); return; }
      phase = 'judge';
      renderJudge(res);
    }

    function renderJudge(res) {
      clear(view);
      const judgeEls = res.judges.map((j, i) => {
        const f = D.fairyById[j.fairy];
        return h('div', { class: 'judge hidden', 'data-judge': String(i) },
          h('div', { class: 'judge-av' }, UI.assetBox(PG.Assets.fairy(f.id), { emoji: f.emoji, colors: f.colors })),
          h('div', { class: 'judge-bubble' },
            h('b', null, f.name, '：'), h('span', { class: 'judge-score' }, h('b', { 'data-testid': 'ball-judge-' + i }, String(j.score)), ' 分'),
            h('small', null, j.comment)));
      });
      const final = h('div', { class: 'ball-final hidden' });
      const skip = h('div', { class: 'judge-skip' }, '點一下可以跳過');
      const stage = h('div', { class: 'ball-judges', 'data-action': 'ball-skip', role: 'button' }, judgeEls, skip);
      UI.append(view, [h('div', { class: 'ball-judge-title' }, '評審妖精們來囉～'), stage, final]);

      let done = false;
      const showFinal = () => {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout); timers = []; skipFn = null;
        judgeEls.forEach((e) => e.classList.remove('hidden'));
        skip.remove();
        final.classList.remove('hidden');
        buildFinal(final, res);
        if (res.score >= 60) UI.confetti(sh.el, 30);
      };
      skipFn = showFinal;
      stage.addEventListener('click', showFinal);
      judgeEls.forEach((e, i) => later(() => { if (!done) e.classList.remove('hidden'); }, 400 + i * 700));
      later(showFinal, 400 + judgeEls.length * 700 + 700);
    }

    function buildFinal(box, res) {
      const rw = res.rewards;
      const chips = [];
      if (rw.keepsake) {
        const kp = D.keepsakeById[rw.keepsake];
        chips.push(h('span', { class: 'chip', 'data-testid': 'ball-keepsake' }, UI.setuiIcon(kp.id, kp.emoji, 24, 'keepsake'), ' ' + kp.name));
      }
      if (rw.ticket) chips.push(h('span', { class: 'chip' }, UI.setuiIcon('draw_ticket', '🎫', 22), ' 抽獎券 +1'));
      const canAgain = State.invites() > 0;
      UI.append(box, [
        h('div', { class: 'final-art' }, UI.setuiIcon(res.score >= 60 ? 'ball_trophy' : 'dance_card', res.score >= 60 ? '🏆' : '💃', 72)),
        h('div', { class: 'final-score', 'data-testid': 'ball-score' }, String(res.score)),
        h('div', { class: 'final-stars', 'aria-label': res.stars + ' 顆星' }, [0, 1, 2, 3, 4].map((i) => h('span', { class: i < res.stars ? 'on' : '' }, i < res.stars ? '★' : '☆'))),
        h('p', { class: 'final-text' }, res.score >= 80 ? '太棒了，像真正的公主！' : res.score >= 50 ? '好漂亮的舞會登場～' : '玩得好開心！下次搭配更多首飾會更閃亮喔～'),
        UI.rewardChips({ gold: rw.gold, magic: rw.magic, clothing: [] }),
        chips.length ? h('div', { class: 'reward-chips' }, chips) : null,
        rw.star ? h('p', { class: 'final-star-note' }, UI.setuiIcon('medal_gold', '🏅', 24), ` 「${D.setById[rw.star].name}」獲得舞會之星勳章！`) : null,
        h('div', { class: 'ball-row final-buttons' },
          h('button', {
            class: 'btn btn-primary', 'data-action': 'ball-again', disabled: canAgain ? null : true,
            onClick: () => { phase = 'dress'; starting = false; renderDress(); },
          }, UI.label('💃 再跳一支舞')),
          h('button', { class: 'btn btn-soft', 'data-action': 'ball-home', onClick: () => sh.close() }, UI.label('🏰 回到城堡'))),
        canAgain ? null : h('p', { class: 'ck-hint' }, `再完成 ${State.inviteNeed()} 個任務就有新的邀請函！`),
      ]);
    }

    renderDress();
    currentBall = { sh, render };
    return sh;
  }

  /* ---------------- 套裝收藏冊 ---------------- */
  /**
   * 兩個分頁：套裝（5 套＋系列獎勵）、小物（16 格）。點已擁有的套裝進詳細頁。
   * 未擁有的一律用「畫好的剪影圖」＋鎖頭緞帶，不用 CSS 濾鏡處理彩色圖卡（避免洩漏設計）。
   */
  let currentBook = null;
  function openBook(tabArg) {
    if (!State.has()) return null;
    if (currentBook && !currentBook.sh.closed) { // 已經開著 → 重用（需要時切換分頁）
      if (tabArg === 'keep' || tabArg === 'sets') currentBook.setTab(tabArg); else currentBook.render();
      return currentBook.sh;
    }
    let tab = tabArg === 'keep' ? 'keep' : 'sets';
    let detail = null; // 詳細頁的套裝 id
    const sh = UI.sheet({ title: '套裝收藏冊', cls: 'sets-sheet book-sheet' });
    const tabs = h('div', { class: 'tabs book-tabs' });
    const content = h('div', { class: 'book-content' });
    UI.append(sh.body, [tabs, content]);

    const setTab = (t) => { tab = t; detail = null; render(); };
    const off = PG.bus.on('change', () => { if (sh.closed) { off(); return; } render(); });

    function renderTabs() {
      clear(tabs);
      [['sets', '套裝', 'book-tab-sets'], ['keep', '小物', 'book-tab-keep']].forEach(([id, name, action]) => {
        tabs.appendChild(h('button', {
          class: 'tab' + (tab === id ? ' active' : ''), 'data-action': action, 'aria-pressed': tab === id ? 'true' : 'false',
          onClick: () => setTab(id),
        }, name));
      });
    }

    function render() {
      renderTabs();
      const keepY = sh.body.scrollTop;
      clear(content);
      if (tab === 'keep') renderKeep();
      else if (detail && State.setOwned(detail)) renderDetail(detail);
      else { detail = null; renderGrid(); }
      sh.body.scrollTop = keepY;
    }

    /* ----- 套裝格子 ----- */
    function renderGrid() {
      const n = ownedCount();
      UI.append(content, [
        h('div', { class: 'book-top' },
          h('b', { 'data-testid': 'book-count' }, `已收集 ${n} / ${D.SETS.length}`),
          h('button', { class: 'btn btn-soft btn-mini', 'data-action': 'book-back', onClick: () => { sh.close(); openHub(); } }, UI.label('◀ 返回'))),
      ]);
      content.appendChild(PG.Royal.progress());
      const grid = h('div', { class: 'book-grid' });
      const worn = State.get().clothes.worn.set;
      D.QUIZ_SETS.concat(D.DRAW_SETS).forEach((def) => {
        const own = State.setOwned(def.id);
        const badges = [];
        if (own && worn === def.id) badges.push(h('span', { class: 'book-badge worn', title: '穿著中' }, UI.uiIcon('✅', 18)));
        if (own && State.get().sets.ballStars[def.id]) badges.push(h('span', { class: 'book-badge star', title: '舞會之星' }, UI.setuiIcon('medal_gold', '🏅', 22)));
        grid.appendChild(h('button', {
          class: 'book-cell' + (def.quizOnly ? ' festive' : '') + (own ? ' own' : ''), 'data-action': 'set-card-' + def.id, 'data-testid': 'book-cell-' + def.id, 'data-owned': own ? '1' : '0',
          onClick: () => {
            if (!own && !def.quizOnly) return UI.toast('抽獎有機會得到喔～');
            const details = () => { detail = def.id; render(); sh.body.scrollTop = 0; };
            enlarge(def.name, () => cardArt(def), own ? details : null, def.quizOnly && !own ? def : null);
          },
        },
        h('div', { class: 'book-img' },
          own || def.quizOnly ? UI.assetBox(PG.Assets.setCard(def.id), { emoji: def.emoji, label: def.name, colors: def.colors })
            : UI.assetBox(PG.Assets.setSil(def.id), { emoji: '❓', colors: ['#e6e0ee', '#d9d2e6'] }),
          own ? null : h('div', { class: 'book-lock' }, UI.setuiIcon('ribbon_lock', '🔒', 56)),
          badges.length ? h('div', { class: 'book-badges' }, badges) : null),
        h('b', { class: 'book-name' }, own || def.quizOnly ? def.name : '？？？')));
      });
      content.appendChild(grid);
      renderSeries();
    }

    /* ----- 系列獎勵 ----- */
    function renderSeries() {
      const box = h('div', { class: 'series' }, h('h3', { class: 'series-title' }, '系列收藏獎勵'));
      Object.keys(D.SERIES).forEach((key) => {
        const se = D.SERIES[key];
        const p = State.seriesProgress(key);
        const deco = D.furnitureById[se.deco];
        const claimBtn = h('button', {
          class: 'btn series-btn ' + (p.complete && !p.claimed ? 'btn-primary' : 'btn-soft'),
          'data-action': 'series-claim-' + key, disabled: (p.complete && !p.claimed) ? null : true,
          onClick: () => claim(key),
        }, p.claimed ? '已領取' : '領取');
        box.appendChild(h('div', { class: 'series-row' + (p.complete ? ' complete' : '') + (p.claimed ? ' claimed' : ''), 'data-testid': 'series-' + key },
          h('div', { class: 'series-deco' + (p.complete ? '' : ' locked') },
            UI.furniIcon(deco, 'series-deco-ico'),
            p.complete ? null : h('span', { class: 'series-lock' }, UI.uiIcon('🔒', 20))),
          h('div', { class: 'series-info' },
            h('b', null, `${se.name}`),
            h('small', null, `獎勵：${se.decoName}`),
            h('div', { class: 'series-bar' }, h('i', { style: { width: Math.round(p.have / p.total * 100) + '%' } })),
            h('small', { 'data-testid': 'series-progress-' + key }, `${p.have}/${p.total}`)),
          h('div', { class: 'series-actions' }, claimBtn,
            p.claimed ? h('button', { class: 'btn btn-primary series-btn', 'data-action': 'series-place-' + key, onClick: () => placeDeco(key) }, '放進城堡') : null)));
      });
      content.appendChild(box);
    }

    function claim(key) {
      const r = State.claimSeries(key);
      if (!r.ok) { UI.toast(r.reason === 'claimed' ? '已經領過囉！' : '還沒集滿喔～'); return; }
      const se = D.SERIES[key];
      const deco = D.furnitureById[se.deco];
      const m = UI.modal({
        title: '領取成功！', cls: 'sets-reveal',
        body: h('div', { class: 'reveal', 'data-testid': 'claim-reveal' },
          h('div', { class: 'claim-deco' }, UI.furniIcon(deco, 'series-deco-ico')),
          h('h3', { class: 'reveal-name' }, se.decoName),
          h('span', { class: 'chip chip-cloth' }, '已放進收納箱'),
          h('p', { class: 'reveal-sub' }, '可以放進城堡的任何一個房間喔！')),
        buttons: [
          { label: '放進城堡', cls: 'btn-primary', action: 'claim-place-' + key, onClick: () => { setTimeout(() => placeDeco(key), 0); } },
          { label: '好的', cls: 'btn-soft', action: 'claim-ok' },
        ],
      });
      UI.confetti(m.el, 14);
    }

    /** 把已領取的裝飾放進城堡：目前所在房間（大廳走廊不能擺 → 去公主的房間），用 castle.js 的一般擺放流程 */
    function placeDeco(key) {
      const se = D.SERIES[key];
      const f = State.get().furniture.find((x) => x.fid === se.deco);
      if (!f) { UI.toast('找不到這個裝飾'); return; }
      if (f.room) { // 已經擺在某個房間了 → 帶她去看
        UI.toast(`已經擺在「${D.roomById[f.room].name}」囉！`);
        sh.close();
        PG.Castle.goto(f.room, 'fade');
        return;
      }
      let target = State.get().room;
      if (D.roomById[target].hub) target = 'princess';
      sh.close();
      if (State.get().room !== target) PG.Castle.goto(target, 'fade');
      if (PG.Castle.placeFromStorage(f.uid)) UI.toast(`「${se.decoName}」擺進「${D.roomById[target].name}」了！`);
    }

    /* ----- 詳細頁 ----- */
    function renderDetail(id) {
      const def = D.setById[id];
      const st = State.get();
      const wornNow = st.clothes.worn.set === id;
      const pieces = def.pieces.map((pid) => {
        const it = D.clothingById[pid];
        const worn = it && st.clothes.worn[it.slot] === pid;
        const own = State.owns(pid);
        return h('li', { class: 'piece' + (worn ? ' worn' : own ? ' own' : ''), dataset: { piece: pid } },
          UI.itemIcon(it, 'piece-ico'), h('span', { class: 'piece-name' }, it ? it.name : pid),
          h('span', { class: 'piece-mark' }, worn ? '✓✓' : own ? '✓' : '－'));
      });
      UI.append(content, [
        h('div', { class: 'book-top' },
          h('button', { class: 'btn btn-soft btn-mini', 'data-action': 'detail-back', onClick: () => { detail = null; render(); } }, UI.label('◀ 返回')),
          h('b', null, def.name)),
        h('div', { class: 'detail', 'data-testid': 'set-detail-' + id },
          zoomButton('detail-card', () => cardArt(def), def.name),
          h('p', { class: 'detail-desc' }, def.desc),
          h('ul', { class: 'pieces' }, pieces),
          h('div', { class: 'detail-buttons' },
            h('button', {
              class: 'btn btn-primary', 'data-action': 'set-wear-' + id,
              onClick: () => { if (wornNow) { State.wearSet(null); UI.toast('已脫下套裝'); } else { State.wearSet(id); UI.toast(`穿上了「${def.name}」！`); } },
            }, wornNow ? '脫下' : '穿上'),
            h('button', {
              class: 'btn btn-soft', 'data-action': 'set-matching-' + id,
              onClick: () => { const n = State.wearSetPieces(id); UI.toast(n ? `穿上了 ${n} 件配套首飾！` : '還沒有配套首飾'); },
            }, '一鍵穿上配套首飾'))),
      ]);
    }

    /* ----- 小物 ----- */
    function renderKeep() {
      const kp = State.get().sets.keepsakes;
      const n = D.KEEPSAKES.filter((k) => kp[k.id] > 0).length;
      UI.append(content, [
        h('div', { class: 'book-top' },
          h('b', { 'data-testid': 'keep-count' }, `已收集 ${n} / ${D.KEEPSAKES.length}`),
          h('button', { class: 'btn btn-soft btn-mini', 'data-action': 'book-back', onClick: () => { sh.close(); openHub(); } }, UI.label('◀ 返回'))),
      ]);
      const grid = h('div', { class: 'keep-grid' });
      D.KEEPSAKES.forEach((k) => {
        const c = kp[k.id] || 0;
        grid.appendChild(h('div', { class: 'keep-cell' + (c ? ' own' : ''), 'data-testid': 'keep-cell-' + k.id, 'data-owned': c ? '1' : '0', title: c ? k.name : '？' },
          h('div', { class: 'keep-art' }, c ? UI.setuiIcon(k.id, k.emoji, 52, 'keepsake') : UI.setuiIcon('ribbon_lock', '🔒', 44)),
          h('small', null, c ? k.name : '？'),
          c ? h('span', { class: 'keep-count' }, '×' + c) : null));
      });
      content.appendChild(grid);
    }

    render();
    currentBook = { sh, render, setTab };
    return sh;
  }

  /* ---------------- 神秘抽獎 ---------------- */
  let currentDraw = null; // 目前開著的抽獎畫面 { sh, go }：避免疊出第二個、「再抽一次」直接在原畫面再抽
  function drawAgain() {
    if (currentDraw && !currentDraw.sh.closed) currentDraw.go();
    else { const sh = openDraw(); if (sh) setTimeout(() => currentDraw && currentDraw.go(), 0); }
  }

  function openDraw() {
    if (!State.has()) return null;
    if (currentDraw && !currentDraw.sh.closed) { currentDraw.refresh(); return currentDraw.sh; }
    let busy = false;
    let pending = null;      // 已結算、還沒顯示結果的抽獎（動畫中途離開時仍會顯示）
    let timers = [];
    let finishAnim = null;
    const sh = UI.sheet({ title: '神秘抽獎', cls: 'sets-sheet draw-sheet', onClose: onClosed });

    const tickets = h('b', { 'data-testid': 'draw-tickets' });
    const cost = h('b', { 'data-testid': 'draw-cost' }, String(SC.drawCost));
    const goldNow = h('b', { 'data-testid': 'draw-gold' });
    const thumbs = h('div', { class: 'draw-thumbs' });
    const msg = h('div', { class: 'draw-msg', 'data-testid': 'draw-msg', role: 'status' });
    const goBtn = h('button', { class: 'btn btn-primary btn-big draw-go', 'data-action': 'draw-go', onClick: go }, UI.label('🎁 抽！'));
    const machine = h('div', { class: 'draw-machine' }, sIcon('draw_machine', '🎰', 84));

    // 上面（可捲動）：機器、券／價格／金幣、縮圖；下面固定在抽獎畫面底部：訊息與按鈕，所以「抽！」永遠看得到
    UI.append(sh.body, [
      machine,
      h('div', { class: 'draw-chips' },
        h('span', { class: 'chip draw-chip' }, sIcon('draw_ticket', '🎫', 22), ' 抽獎券 ', tickets),
        h('span', { class: 'chip draw-chip chip-gold' }, '每次 ', UI.uiIcon('🪙', 18), ' ', cost),
        h('span', { class: 'chip draw-chip' }, '現有 ', UI.uiIcon('🪙', 18), ' ', goldNow)),
      thumbs,
      h('p', { class: 'draw-note' }, `每完成 ${SC.ticketEvery} 個任務得 1 張抽獎券；節慶套裝只能在皇家小學堂答題取得。`),
    ]);
    sh.el.appendChild(h('div', { class: 'draw-footer' },
      msg,
      h('div', { class: 'draw-buttons' },
        goBtn,
        h('div', { class: 'draw-row' },
          h('button', { class: 'btn btn-soft', 'data-action': 'draw-back', onClick: () => { sh.close(); openHub(); } }, UI.label('◀ 返回')),
          h('button', { class: 'btn btn-soft', 'data-action': 'draw-close', onClick: () => sh.close() }, UI.label('關閉'))))));

    function render() {
      tickets.textContent = '×' + State.tickets();
      goldNow.textContent = String(State.get().gold);
      const all = State.drawComplete();
      goBtn.disabled = busy || all;
      clear(thumbs);
      D.DRAW_SETS.forEach((def) => {
        const own = State.setOwned(def.id);
        thumbs.appendChild(h('div', { class: 'draw-thumb' + (own ? ' own' : ''), 'data-owned': own ? '1' : '0', 'data-testid': 'draw-thumb-' + def.id },
          h('div', { class: 'draw-thumb-img' }, own
            ? UI.assetBox(PG.Assets.setCard(def.id), { emoji: def.emoji, colors: def.colors })
            : UI.assetBox(PG.Assets.setSil(def.id), { emoji: '❓', colors: ['#e6e0ee', '#d9d2e6'] })),
          h('small', null, own ? def.name : '？？？')));
      });
      if (all && !msg.textContent) msg.textContent = messageFor({ reason: 'all' });
    }
    function say(t) { msg.textContent = t || ''; }

    const off = PG.bus.on('change', () => { if (sh.closed) { off(); return; } render(); });
    render();
    currentDraw = { sh, go, refresh: render };

    function go() {
      if (busy) return;
      const chk = State.canDraw();
      if (!chk.ok) { say(messageFor(chk)); return; }
      say('');
      busy = true;
      render();
      const res = State.doDraw(); // 先結算並存檔，動畫只是演出
      if (!res.ok) { busy = false; say(messageFor(res)); render(); return; }
      pending = res;
      playAnim(() => {
        busy = false;
        const r = pending; pending = null;
        if (!sh.closed) render();
        if (r) reveal(r);
      });
    }

    /** 約 1.5 秒的抽獎演出：機器搖晃 → 扭蛋彈出 → 禮物盒打開；點一下可跳過，絕不卡住 */
    function playAnim(done) {
      const caps = ['capsule_pink', 'capsule_blue', 'capsule_gold'];
      const cap = caps[Math.floor(Math.random() * caps.length)];
      const layer = h('div', { class: 'draw-anim', 'data-action': 'draw-skip', role: 'button', 'aria-label': '點一下跳過' },
        h('div', { class: 'anim-machine' }, sIcon('draw_machine', '🎰', 150)),
        h('div', { class: 'anim-slot' }),
        h('div', { class: 'anim-skip' }, '點一下跳過'));
      const slot = layer.querySelector('.anim-slot');
      sh.el.appendChild(layer);
      let ended = false;
      finishAnim = () => {
        if (ended) return;
        ended = true;
        timers.forEach(clearTimeout); timers = [];
        finishAnim = null;
        layer.remove();
        done();
      };
      layer.addEventListener('click', () => finishAnim && finishAnim());
      timers.push(setTimeout(() => { slot.appendChild(h('div', { class: 'anim-capsule' }, sIcon(cap, '🔮', 72))); }, 650));
      timers.push(setTimeout(() => { clear(slot); slot.appendChild(h('div', { class: 'anim-box' }, sIcon('gift_box_open', '🎁', 90), h('span', { class: 'anim-spark' }, '✨'))); }, 1100));
      timers.push(setTimeout(() => { finishAnim && finishAnim(); }, 1500));
    }

    function onClosed() {
      timers.forEach(clearTimeout); timers = [];
      if (finishAnim) { const f = finishAnim; finishAnim = null; f(); } // 動畫中關閉：直接顯示結果，不遺失
      else if (pending) { const r = pending; pending = null; reveal(r); }
    }
    return sh;
  }

  /* ---------------- 抽獎結果 ---------------- */
  function reveal(res) {
    if (res.kind === 'set') return revealSet(res.set);
    return revealConsolation(res);
  }

  function revealSet(def) {
    const m = UI.modal({
      title: '新套裝！', cls: 'sets-reveal', dismissible: false,
      body: h('div', { class: 'reveal', 'data-testid': 'reveal-set', dataset: { set: def.id } },
        zoomButton('reveal-card', () => cardArt(def), def.name),
        h('h3', { class: 'reveal-name' }, def.name),
        h('p', { class: 'reveal-desc' }, def.desc),
        h('p', { class: 'reveal-sub' }, '配套的皇冠、項鍊、耳環、手環也一起放進衣櫥囉！')),
      buttons: [
        { label: '馬上穿上', cls: 'btn-primary', action: 'reveal-wear', onClick: () => { State.wearSet(def.id); State.wearSetPieces(def.id); UI.toast(`穿上了「${def.name}」整套！`); } }, // 套裝＋已擁有的配套首飾（取得套裝時已一併放進衣櫥）
        { label: '收藏冊', cls: 'btn-soft', action: 'reveal-book', onClick: () => { setTimeout(() => { if (currentDraw && !currentDraw.sh.closed) currentDraw.sh.close(); openBook(); }, 0); } },
        { label: '再抽一次', cls: 'btn-soft', action: 'reveal-again', onClick: () => { setTimeout(drawAgain, 0); } },
      ],
    });
    UI.confetti(m.el, 30);
    return m;
  }

  function revealConsolation(res) {
    const kp = res.keepsake;
    const n = State.get().sets.keepsakes[kp.id] || 1;
    const m = UI.modal({
      title: '小禮物！', cls: 'sets-reveal consolation', dismissible: false,
      body: h('div', { class: 'reveal', 'data-testid': 'reveal-consolation' },
        h('p', { class: 'reveal-text' }, '這次是小禮物～ 離套裝又近一步囉！'),
        h('div', { class: 'reveal-keepsake' }, UI.setuiIcon(kp.id, kp.emoji, 96, 'keepsake')),
        h('h3', { class: 'reveal-name' }, kp.name, n > 1 ? ` ×${n}` : ''),
        UI.rewardChips({ gold: res.gold, magic: 0, clothing: [] }),
        h('p', { class: 'reveal-sub' }, '每一次都有機會抽到新套裝喔～')),
      buttons: [
        { label: '好的', cls: 'btn-primary', action: 'reveal-ok' },
        { label: '再抽一次', cls: 'btn-soft', action: 'reveal-again', onClick: () => { setTimeout(drawAgain, 0); } },
      ],
    });
    UI.confetti(m.el, 12);
    return m;
  }
})(window);
