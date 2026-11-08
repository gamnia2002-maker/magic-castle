/* =========================================================
 * pets.js — v1.8：寵物（領養視窗、換衣服、HUD 上的寵物圖）
 * 資料在 data.js（PET_*），狀態與規則在 state.js（State.pet*）。
 * 寵物圖是「整隻寵物穿著那件衣服」的完整畫面；圖載入失敗 → 本體圖 + 小 emoji 徽章 → 再不行就是 emoji。
 * 第二階段（來訪公主＋撲克牌）會接在這裡。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;

  const spName = (id) => (D.petSpeciesById[id] || {}).name || '小寵物';
  const lookDef = (id) => D.petClothById[id] || D.petMysteryById[id] || null;

  /* ---------------- 寵物圖（含備援） ---------------- */
  /** species：物種 id；worn：穿著的衣服 id 或 null。回傳 .pet-art（填滿父層的正方形） */
  function petArt(species, worn) {
    const sp = D.petSpeciesById[species] || D.PET_SPECIES[0];
    const def = worn ? lookDef(worn) : null;
    const box = h('div', { class: 'pet-art', dataset: { species: sp.id, worn: worn || '' } }, h('span', { class: 'pet-emoji' }, sp.emoji));
    function addImg(url, onFail) {
      if (!url) { onFail(); return; }
      const img = new root.Image();
      img.className = 'pet-img';
      img.alt = '';
      img.draggable = false;
      img.onload = () => { box.classList.add('has-img'); };
      img.onerror = () => { img.remove(); onFail(); };
      img.src = url;
      box.appendChild(img);
    }
    const loadBase = (withBadge) => {
      if (withBadge && def) box.appendChild(h('span', { class: 'pet-badge', title: def.name }, def.emoji)); // 穿著的圖壞了：本體 + 小徽章
      addImg(PG.Assets.pet(sp.id, 'base'), () => { /* 連本體圖都沒有 → 維持 emoji */ });
    };
    if (worn && def) addImg(PG.Assets.pet(sp.id, worn), () => loadBase(true));
    else loadBase(false);
    return box;
  }

  /* ---------------- 領養視窗 ---------------- */
  let adoptModal = null;
  let adoptDone = null;

  /** 顯示領養視窗（必須選一隻；沒有 ✕、點背景也關不掉）。回傳 { m, done }；done 在選完並看完歡迎訊息後 resolve(物種或 null) */
  function showAdopt() {
    if (adoptModal && !adoptModal.closed) return { m: adoptModal, done: adoptDone };
    let chosen = false;
    let resolveFn = null;
    adoptDone = new Promise((r) => { resolveFn = r; });
    const choose = (sp) => {
      if (chosen) return;
      chosen = true;
      const id = State.petAdopt(sp);
      m.close();
      UI.celebrate({ emoji: D.petSpeciesById[id].emoji, title: '新朋友！', text: `歡迎 ${spName(id)} 成為妳的好朋友！`, button: '好開心！' })
        .then(() => resolveFn(id));
    };
    const btn = (sp, label, art, id) => h('button', { class: 'adopt-btn', 'data-testid': id, 'data-action': id, onClick: () => choose(sp) },
      h('span', { class: 'adopt-art' }, art), h('b', null, label));
    const grid = h('div', { class: 'adopt-grid' },
      D.PET_SPECIES.map((s) => btn(s.id, s.name, petArt(s.id, null), 'adopt-' + s.id)),
      btn('random', '隨機', UI.uiIcon('🎲', 64), 'adopt-random'));
    const m = UI.modal({
      title: '🐾 有小動物想陪著妳！', cls: 'adopt-modal', dismissible: false,
      body: h('div', { class: 'adopt-body' },
        h('p', { class: 'adopt-text' }, '房間布置得好溫暖，有一隻小可愛想住進城堡，要選哪一隻當妳的好朋友呢？'),
        grid),
      onClose: () => { if (!chosen) { chosen = true; resolveFn(null); } }, // 被 closeAll 關掉：不卡住流程，下次進主畫面會再提示
    });
    m.el.setAttribute('data-testid', 'adopt-modal');
    adoptModal = m;
    return { m, done: adoptDone };
  }
  function openAdopt() {
    if (!State.has()) return null;
    if (State.pet().species) { UI.toast('妳已經有好朋友囉～'); return null; }
    return showAdopt().m;
  }

  /** 讀檔或進入主畫面時：已經完成過房間／被邀請過卻還沒領養 → 補顯示領養視窗 */
  function checkRecovery() {
    if (!State.has() || PG.currentScreen !== 'main') return;
    if (!State.petNeedsAdopt()) return;
    if (adoptModal && !adoptModal.closed) return;
    if (UI.topOverlay()) return; // 其他視窗開著就先不打斷，下次進主畫面再提示
    showAdopt();
  }

  /* ---------------- 完成房間之後：領養／寵物禮物 ---------------- */
  /** res = State.completeRoom 的結果。在房間慶祝視窗之後呼叫；回傳 Promise */
  async function afterRoom(res) {
    if (!res) return;
    if (res.adopt) { await showAdopt().done; return; }
    const g = res.petGift;
    if (!g) return;
    const name = spName(State.pet().species);
    if (g.kind === 'clothes') {
      const def = D.petClothById[g.id];
      await UI.celebrate({ emoji: def ? def.emoji : '🎁', title: '寵物收到禮物！', text: `${name}收到新衣服：${def ? def.name : ''}！`, button: '好可愛！' });
    } else if (g.kind === 'gold') {
      await UI.celebrate({ emoji: '🪙', title: '寵物帶回禮物！', text: `${name}的衣服都收集齊了，牠幫妳帶回了 ${g.gold} 金幣～`, got: { gold: g.gold, magic: 0, clothing: [] }, button: '謝謝！' });
    }
  }

  /* ---------------- 換衣服 ---------------- */
  let dressSheet = null;
  function openDress() {
    if (!State.has()) return null;
    if (!State.pet().species) { UI.toast('先領養一隻小可愛吧～'); return null; }
    if (dressSheet && !dressSheet.closed) return dressSheet;
    const name = spName(State.pet().species);
    const sh = UI.sheet({ title: `🐾 幫 ${name} 換衣服`, cls: 'sets-sheet pet-sheet' });
    sh.el.setAttribute('data-testid', 'pet-sheet');
    dressSheet = sh;
    const off = PG.bus.on('change', () => { if (sh.closed) { off(); return; } render(); });

    function section(title, list, hint) {
      const p = State.pet();
      const tiles = list.map((it) => {
        if (State.petOwnsLook(it.id)) {
          const wornNow = p.wornClothes === it.id;
          return h('button', {
            class: 'pet-tile' + (wornNow ? ' worn' : ''), 'data-testid': 'pet-cloth-' + it.id, 'data-action': 'pet-cloth-' + it.id,
            'aria-pressed': wornNow ? 'true' : 'false', title: it.desc || it.name,
            onClick: () => State.petDress(wornNow ? null : it.id), // 再點一次已穿著的 = 脫掉
          }, h('span', { class: 'pet-tile-art' }, petArt(p.species, it.id)), h('b', null, it.name),
          wornNow ? h('span', { class: 'pet-tile-on' }, UI.uiIcon('✅', 16)) : null);
        }
        return h('div', { class: 'pet-tile locked', 'data-testid': 'pet-locked-' + it.id, title: hint },
          h('span', { class: 'pet-tile-art' }, h('span', { class: 'pet-q' }, '？')), h('b', null, '？？？'));
      });
      const anyLocked = list.some((it) => !State.petOwnsLook(it.id));
      return h('div', { class: 'pet-section' }, h('h3', null, title), h('div', { class: 'pet-tiles' }, tiles),
        anyLocked ? h('p', { class: 'pet-hint' }, hint) : null);
    }

    function render() {
      const body = sh.body;
      const keepY = body.scrollTop;
      clear(body);
      const p = State.pet();
      const worn = p.wornClothes;
      const def = worn ? lookDef(worn) : null;
      UI.append(body, [
        h('div', { class: 'pet-preview' },
          h('div', { class: 'pet-preview-art', 'data-testid': 'pet-preview', dataset: { worn: worn || '' } }, petArt(p.species, worn)),
          h('div', { class: 'pet-preview-name' }, def ? `${name}穿著「${def.name}」` : `${name}還沒穿衣服`),
          h('button', {
            class: 'btn btn-soft', 'data-action': 'pet-undress', 'data-testid': 'pet-undress', disabled: worn ? null : true,
            onClick: () => State.petDress(null),
          }, UI.label('脫掉'))),
        section('日常衣服', D.PET_CLOTHES, '布置完更多房間就會收到喔'),
        section('神秘禮服', D.PET_MYSTERY, '和來訪的公主玩撲克牌贏了就能得到'),
      ]);
      body.scrollTop = keepY;
    }
    render();
    return sh;
  }

  PG.Pets = { petArt, showAdopt, openAdopt, checkRecovery, afterRoom, openDress, spName, lookDef };
})(window);
