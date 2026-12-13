/* =========================================================
 * main.js — 啟動、標題／取名／開場／主畫面流程、底部按鈕、設定、window.__game
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear, $ } = UI;

  /* ---------------- 標題 ---------------- */
  function renderTitle() {
    const scr = $('#screen-title');
    clear(scr);
    const bg = UI.assetBox(PG.Assets.title(), { emoji: '🏰', colors: ['#fff3e6', '#e9d5f5'] }, 'title-bg');
    const save = State.peekSave();
    const has = !!save;
    UI.append(scr, [
      bg,
      h('div', { class: 'title-content' },
        h('div', { class: 'title-plate' },
          h('div', { class: 'title-sub' }, '✿ 小公主的 ✿'),
          h('h1', { class: 'title-logo' }, D.CONFIG.title)),
        h('div', { class: 'title-buttons' },
          has ? h('button', { class: 'btn btn-primary btn-big', 'data-action': 'continue', onClick: continueGame },
            UI.label('▶ 繼續遊戲'), h('small', null, `${State.princessName(save)}　`, UI.uiIcon('🪙'), ` ${save.gold}`)) : null,
          !State.hasSave() ? h('button', { class: 'btn btn-primary btn-big', 'data-action': 'new', onClick: newGame }, UI.label('✨ 開始新遊戲')) : null,
          h('button', { class: 'btn btn-soft', 'data-action': 'profiles', onClick: PG.Profiles.open }, UI.label('👑 切換公主與備份')),
          h('button', { class: 'btn btn-soft', onClick: showHelp }, UI.label('❓ 玩法說明')))),
    ]);
  }
  function showTitle() {
    PG.Assets.load();
    UI.closeAll();
    renderTitle();
    UI.showScreen('title');
  }
  function continueGame() {
    if (!State.load()) { UI.toast('找不到存檔'); return; }
    if (!State.get().introDone) { startIntro(); return; }
    enterMain();
  }
  function newGame() {
    if (State.hasSave()) {
      renderTitle();
      UI.toast('這一格已有進度，請選擇繼續遊戲。');
      return;
    }
    showNaming();
  }

  /* ---------------- 取名 ---------------- */
  function showNaming(restart = false) {
    const scr = $('#screen-name');
    clear(scr);
    const input = h('input', {
      id: 'name-input', class: 'name-input', type: 'text', maxlength: String(D.CONFIG.nameMaxLength),
      value: D.CONFIG.defaultName, placeholder: '公主的名字', autocomplete: 'off', enterkeyhint: 'done',
    });
    const chips = h('div', { class: 'name-chips' }, D.CONFIG.nameSuggestions.map((n) =>
      h('button', { class: 'chip-btn', onClick: () => { input.value = n; } }, n)));
    const go = () => {
      const name = PG.util.cleanName(input.value) || D.CONFIG.defaultName;
      State.newGame(name, restart);
      State.save();
      startIntro();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    UI.append(scr, h('div', { class: 'name-card frame' },
      h('div', { class: 'name-emoji' }, UI.uiIcon('👸', 72)),
      h('h2', null, '幫公主取個名字吧'),
      input, chips,
      h('div', { class: 'name-buttons' },
        h('button', { class: 'btn btn-soft', onClick: showTitle }, UI.label('◀ 返回')),
        h('button', { class: 'btn btn-primary btn-big', 'data-action': 'start', onClick: go }, '出發！'))));
    UI.showScreen('name');
  }

  /* ---------------- 開場 ---------------- */
  function startIntro() {
    const scr = $('#screen-intro');
    clear(scr);
    const pages = D.STORY.intro;
    let i = 0;
    const emoji = h('div', { class: 'story-emoji' });
    const text = h('p', { class: 'story-text' });
    const dots = h('div', { class: 'story-dots' });
    const next = h('button', { class: 'btn btn-primary btn-big', 'data-action': 'intro-next' });
    const skip = h('button', { class: 'btn btn-soft btn-mini', onClick: finish }, '略過');
    UI.append(scr, h('div', { class: 'story-card frame' }, emoji, text, dots, h('div', { class: 'story-buttons' }, skip, next)));
    function show() {
      clear(emoji).appendChild(UI.uiIcon(pages[i].emoji, 72));
      text.textContent = UI.fill(pages[i].text);
      clear(next);
      next.appendChild(i < pages.length - 1 ? h('span', { class: 'lbl' }, '繼續 ', UI.uiIcon('▶')) : h('span', { class: 'lbl' }, '進入城堡！'));
      clear(dots);
      pages.forEach((_, k) => dots.appendChild(h('i', { class: k === i ? 'on' : '' })));
    }
    function finish() { State.setIntroDone(); State.save(); enterMain(); }
    next.addEventListener('click', () => { if (i < pages.length - 1) { i++; show(); } else finish(); });
    show();
    UI.showScreen('intro');
  }

  /* ---------------- 主畫面 ---------------- */
  function enterMain() {
    PG.Assets.load();
    UI.closeAll();
    UI.showScreen('main');
    PG.HUD.update(true);
    PG.Letters.update();
    PG.Castle.renderStage();
    PG.Tasks.renderTracker();
    setTimeout(() => PG.Wizard.check(false), 600);
    setTimeout(() => PG.Pets.checkRecovery(), 800); // 還沒領養卻已完成過房間 → 補顯示領養視窗
  }

  function buildDock() {
    const dock = clear($('#dock'));
    const btn = (icon, label, action, fn) =>
      h('button', { class: 'dock-btn', 'data-action': action, onClick: fn },
        h('span', { class: 'dock-icon' }, typeof icon === 'string' ? UI.uiIcon(icon, 26) : icon),
        h('span', { class: 'dock-label' }, label),
        action === 'sets-hub' ? h('span', { class: 'dock-badge', hidden: true, 'aria-label': '有新東西' }) : null);
    UI.append(dock, [
      btn('🛒', '家具店', 'shop', () => PG.Shop.openShop()),
      btn('📦', '收納箱', 'storage', () => PG.Shop.openStorage()),
      btn('👗', '服裝店', 'clothes-shop', () => PG.Wardrobe.openShop()),
      btn('🪞', '衣櫥', 'wardrobe', () => PG.Wardrobe.open()),
      btn(PG.Letters.icon(), '來信', 'letters', PG.Letters.open),
      btn('⚙️', '設定', 'settings', openSettings),
      btn(UI.setuiIcon('gift_box', '🎁', 26), '套裝', 'sets-hub', () => PG.Sets.openHub()),
    ]);
    PG.Sets.updateBadge();
    PG.Letters.update();
  }
  function manualSave() {
    if (State.save()) UI.toast('💾 已存檔！');
  }
  function showHelp() {
    UI.modal({
      title: '❓ 玩法說明', cls: 'help-modal',
      body: h('ul', { class: 'help-list' }, D.STORY.help.map((x) => h('li', null, h('span', null, UI.uiIcon(x.icon, 24)), h('p', null, x.text)))),
      buttons: [{ label: '知道了', cls: 'btn-primary' }],
    });
  }
  function openSettings() {
    const s = UI.sheet({ title: '⚙️ 設定' });
    UI.append(s.body, h('div', { class: 'settings' }, [
      h('button', { class: 'btn btn-primary btn-big', 'data-action': 'save', onClick: manualSave }, UI.label('💾 存檔')),
      h('button', { class: 'btn btn-soft btn-big', 'data-action': 'backup-now', onClick: PG.Profiles.backupCurrent }, '下載目前進度備份'),
      h('button', { class: 'btn btn-soft btn-big', onClick: () => { s.close(); showHelp(); } }, UI.label('❓ 玩法說明')),
      h('button', { class: 'btn btn-soft btn-big', onClick: () => { if (!State.save()) { UI.toast('存檔失敗，請先留在遊戲裡'); return; } s.close(); showTitle(); } }, UI.label('🏠 回標題・切換公主')),
      h('button', {
        class: 'btn btn-danger btn-big', 'data-action': 'restart',
        onClick: async () => {
          const ok = await UI.confirm(`確定要讓${State.princessName()}重新開始嗎？取好新名字並按「出發」後，原本的進度就會被取代。`, '重新開始', '先不要');
          if (ok) { s.close(); showNaming(true); }
        },
      }, UI.label('🔄 重新開始')),
      h('p', { class: 'ver' }, `${D.CONFIG.title} v${D.CONFIG.version}`),
    ]));
  }

  /** CSS 偽元素用的圖示（已穿徽章 ✔、完成房間閃光 ✨）：只有 manifest 有圖才改用 background-image，否則維持文字 */
  function applyCssIcons() {
    const rootEl = document.documentElement;
    [['--ui-check-badge', 'ui_check_badge', 'has-ui-check'], ['--ui-burst', 'ui_burst', 'has-ui-burst']].forEach(([v, id, cls]) => {
      const url = PG.Assets.ui(id);
      if (url) rootEl.style.setProperty(v, `url("${url}")`); else rootEl.style.removeProperty(v);
      rootEl.classList.toggle(cls, !!url);
    });
  }

  /* ---------------- 啟動 ---------------- */
  function boot() {
    PG.bus.on('save-error', PG.Profiles.warn);
    root.addEventListener('storage', e => {
      if (PG.currentScreen === 'title' && (e.key === null || e.key.startsWith(D.CONFIG.saveKey))) renderTitle();
    });
    PG.HUD.mount($('#hud'));
    PG.Castle.mount($('#scene'));
    PG.English.mountPill(); // 每個房間舞台上的「英語小測驗」小按鈕（必須在 Castle.mount 之後）
    PG.Visitor.mount();     // 來訪公主按鈕（放在英語小按鈕的正上方；要在 mountPill 之後）
    PG.Royal.mount();
    buildDock();
    PG.Assets.load();
    PG.bus.on('assets', () => {
      if (PG.currentScreen === 'title') renderTitle();
      buildDock(); // manifest 載入後把導覽列 emoji 換成插畫
      applyCssIcons();
    });
    renderTitle();
    UI.showScreen('title');
    // 手機：禁止雙指縮放/長按選單造成的干擾
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('.furni, .mg-field, .fairy')) e.preventDefault(); });
  }

  /* ---------------- 除錯／測試 hook ---------------- */
  function ensureGame() {
    if (!State.has()) { State.newGame(D.CONFIG.defaultName); State.get().introDone = true; }
    if (PG.currentScreen !== 'main') enterMain();
  }
  root.__game = {
    version: D.CONFIG.version,
    PG,
    getState: () => (State.has() ? JSON.parse(JSON.stringify(State.get())) : null),
    setState(partial) { ensureGame(); State.patch(partial); PG.HUD.update(true); PG.Castle.renderStage(); return root.__game.getState(); },
    getStats: () => (State.has() ? State.stats() : null),
    screen: () => PG.currentScreen,
    newGame(name) { State.reset(name || D.CONFIG.defaultName); State.get().introDone = true; State.save(); enterMain(); return root.__game.getState(); },
    reset() { State.clearSave(); State.newGame(); showTitle(); },
    showTitle, showNaming, startIntro, enterMain,
    save: () => State.save(),
    load() { const ok = State.load(); if (ok) enterMain(); return ok; },
    giveGold(n) { ensureGame(); return State.addGold(n == null ? 100 : n); },
    goto(roomId) { ensureGame(); return PG.Castle.goto(roomId, 'fade'); },
    currentRoom: () => (State.has() ? State.get().room : null),
    startTask(id) { ensureGame(); return PG.Tasks.start(id); },
    /** 不玩小遊戲直接完成任務（測試用） */
    completeTask(id) { ensureGame(); const t = D.taskById[id]; return t ? PG.Tasks.finish(t) : null; },
    openShop(tab) { ensureGame(); return PG.Shop.openShop(tab); },
    openStorage() { ensureGame(); return PG.Shop.openStorage(); },
    openWardrobe(catId) { ensureGame(); return PG.Wardrobe.open('closet', catId); },
    openClothesShop(catId) { ensureGame(); return PG.Wardrobe.openShop(catId); },
    openMap() { ensureGame(); return PG.Castle.openMap(); },
    openSettings,
    buyFurniture(fid) { ensureGame(); return State.buyFurniture(fid); },
    /** 把收納箱內一件家具（fid）放進目前房間；x,y 為百分比（可省略） */
    placeFurniture(fid, x, y) {
      ensureGame();
      const f = State.storage().find((i) => i.fid === fid) || State.storage()[0];
      return f ? PG.Castle.placeFromStorage(f.uid, x, y) : false;
    },
    /** 買並放好足夠家具讓目前房間完成（測試用） */
    decorateRoom(roomId) {
      ensureGame();
      roomId = roomId || State.get().room;
      if (State.get().room !== roomId) PG.Castle.goto(roomId, 'fade');
      const room = D.roomById[roomId];
      if (room.hub) return null; // 大廳不能擺家具
      (D.furnitureByRoom[roomId] || []).forEach((f) => {
        let own = State.get().furniture.find((i) => i.fid === f.id);
        if (!own) { State.get().gold += f.price; own = State.buyFurniture(f.id).furniture; }
        if (own && own.room !== roomId) PG.Castle.placeFromStorage(own.uid);
      });
      return State.roomProgress(roomId);
    },
    /** 完成房間（條件已達成走正常流程；否則強制完成，測試用） */
    async completeRoom(roomId) {
      ensureGame();
      roomId = roomId || State.get().room;
      if (State.roomProgress(roomId).ready) return PG.Castle.checkRoom(roomId);
      const res = State.completeRoom(roomId, true);
      if (!res) return null;
      State.save();
      await UI.celebrate({ emoji: '🏆', title: `${res.room.name} 布置完成！`, got: res.reward });
      await PG.Pets.afterRoom(res);
      if (res.grand) await PG.Ending.play(res.grand);
      return res;
    },
    giveClothing(id) { ensureGame(); return State.giveClothing(id); },
    wear(id) { ensureGame(); return State.wear(id); },
    summonWizard(eventId) { ensureGame(); return PG.Wizard.summon(eventId || undefined); },
    wizardPending: () => (State.has() ? State.wizardPending() : null),
    playEnding() { ensureGame(); return PG.Ending.play(null); },
    /* ----- Round 4：套裝／抽獎／收藏冊／舞會 ----- */
    giveTickets(n) { ensureGame(); return State.giveTickets(n == null ? 1 : n); },
    setTickets(n) { ensureGame(); return State.setTickets(n); },
    grantSet(id) { ensureGame(); return State.ownSet(id); },
    forceDraw(list) { ensureGame(); State.forceDraw(list); return true; },
    resetDraw() { ensureGame(); State.resetDraw(); return true; },
    getSets: () => (State.has() ? JSON.parse(JSON.stringify(State.get().sets)) : null),
    wearSet(id) { ensureGame(); return State.wearSet(id == null ? null : id); },
    setBallJitter(n) { return State.setBallJitter(n); }, // n = 0 / 3 / -3…；null = 回到隨機
    ballScore: () => (State.has() ? State.ballScore() : null),
    openSets() { ensureGame(); return PG.Sets.openHub(); },
    openDraw() { ensureGame(); return PG.Sets.openDraw(); },
    openBook(tab) { ensureGame(); return PG.Sets.openBook(tab); }, // tab: 'sets'（預設）| 'keep'
    openBall() { ensureGame(); return PG.Sets.openBall(); },
    claimSeries(key) { ensureGame(); return State.claimSeries(key); },
    giveCompletions(n) { ensureGame(); return State.giveCompletions(n == null ? 1 : n); },
    /* ----- v1.8：寵物 ----- */
    getPet: () => (State.has() ? JSON.parse(JSON.stringify(State.get().pet)) : null),
    adoptPet(sp) { ensureGame(); return State.petAdopt(sp == null ? 'random' : sp); }, // 不開視窗；已有寵物 → 回傳現有物種
    setPet(obj) { ensureGame(); return JSON.parse(JSON.stringify(State.setPet(obj))); },
    givePetClothes(id) { ensureGame(); return State.petGiftRoom(id); },            // 完成房間的寵物禮物邏輯
    grantPetSet(id) { ensureGame(); return State.petGrantMystery(id); },           // 贏撲克牌的神秘禮服邏輯
    dressPet(id) { ensureGame(); return State.petDress(id == null ? null : id); },
    openPetSheet() { ensureGame(); return PG.Pets.openDress(); },
    openAdopt() { ensureGame(); return PG.Pets.openAdopt(); },

    /* ----- v1.8：來訪公主與撲克牌 ----- */
    getVisitor: () => (State.has() ? JSON.parse(JSON.stringify(State.get().visitor)) : null),
    setVisitor(obj) { ensureGame(); return JSON.parse(JSON.stringify(State.setVisitor(obj))); },
    forceVisit(id) { ensureGame(); return JSON.parse(JSON.stringify(State.visitorSpawn(id || null, State.get().room))); }, // 忽略機率與冷卻，馬上讓公主來訪
    setVisitChance(x) { return PG.Visitor.setChance(x); },                                                                 // null = 回到 PET_CONFIG.visitChance
    openVisitor() { ensureGame(); return PG.Visitor.open(); },       // 顯示房間底部的大立繪（回傳 visitorStage() 的資訊）
    visitorStage: () => PG.Visitor.stage(),                           // { shown, mode:'ask'|'goodbye'|null, id, text }
    forcePoker(pairs) { PG.Visitor.force(pairs); return true; },                                                           // [[我的點數, 她的點數], …]
    pokerDraw: () => PG.Visitor.draw(),                                                                                    // = 按「抽牌」
    getPoker: () => PG.Visitor.poker(),

    /* ----- Round 5：英語小測驗 ----- */
    openEnglish() { ensureGame(); return PG.English.open(State.get().room); },
    getEnglish: () => PG.English.state(),
    englishForce(ids) { PG.English.force(ids); return true; },
    getEnglishDaily() { ensureGame(); const info = State.englishDailyInfo(); return Object.assign({ storedDate: State.get().englishDaily.date }, info); },
    setEnglishDaily(v) { ensureGame(); return State.setEnglishDaily(v); },
    taipeiDate: () => State.taipeiDate(),
    englishAnswerOk: () => PG.English.answerOk(),
    englishAnswerWrong: () => PG.English.answerWrong(),
    englishNext() { PG.English.next(); return PG.English.quiz(); },
    getQuiz: () => PG.English.quiz(),

    /* ----- Round 5：小遊戲冷卻 ----- */
    advanceTime(ms) { return State.advanceTime(ms); },
    getCooldowns: () => (State.has() ? JSON.parse(JSON.stringify(State.get().cooldown)) : null),
    setCooldown(key, rec) { ensureGame(); return State.setCooldown(key, rec); },
    cooldownLeft: (key) => (State.has() ? State.cooldownLeft(key) : 0),
    playTask(taskId) { ensureGame(); return PG.Tasks.start(taskId); }, // 和 startTask 相同，會套用冷卻
    winMinigame() { return PG.Minigames.winActive(); },
    loseMinigame() { return PG.Minigames.loseActive(); },
    closeAll: () => UI.closeAll(),
    reloadAssets: () => PG.Assets.load(true),
    data: D,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
