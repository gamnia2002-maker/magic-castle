/* =========================================================
 * hud.js — 上半部：公主圖卡（heroine 點陣圖＋CSS 邊框）、名字、金幣、四條狀態
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const { h, clear, assetBox, addImg } = PG.UI;
  const State = PG.State;

  const STATS = [
    { id: 'charm', name: '魅力', icon: '💖', ui: 'ui_stat_charm' },
    { id: 'decor', name: '裝潢', icon: '🏠', ui: 'ui_stat_decor' },
    { id: 'magic', name: '魔法', icon: '✨', ui: 'ui_stat_magic' },
    { id: 'wardrobe', name: '衣櫥', icon: '👗', ui: 'ui_stat_wardrobe' },
  ];

  let els = null;
  let lastHeroKey = '';
  let prevGold = null;
  let lastPetSig = null;

  /**
   * 這個 look 實際要畫的圖片：穿套裝且有套裝圖卡 → 套裝圖（不上色、首飾位置 key = 'set'）；
   * 否則一般洋裝／紗衣圖卡（out.key = heroine key）。回傳 { url, filter, key }
   */
  function resolveLook(look, out) {
    out = out || {};
    if (look.setId) {
      const su = PG.Assets.setCard(look.setId);
      if (su) {
        out.key = D.setById[look.setId].quizOnly ? 'festive' : 'set';
        return { url: su, filter: 'none', key: out.key };
      }
    }
    const url = PG.Assets.heroine(look, out);
    return { url, filter: look.filter, key: out.key };
  }

  /** 建立公主圖卡的圖片區（也給衣櫥/服裝店試穿使用）。worn 可省略＝目前穿著 */
  function heroineArt(worn, extraClass) {
    const look = State.heroineLook(worn);
    const out = {};
    const rl = resolveLook(look, out);
    const url = rl.url;
    look.filter = rl.filter;
    const box = assetBox(url, { emoji: '👸', label: '（公主圖卡待補）', colors: ['#fff3e6', '#f3dcef'], imgClass: 'heroine-base' }, 'heroine ' + (extraClass || ''));
    if (url) {
      // 框架 = 與圖片完全相同的 3:4 矩形（contain 置中），底圖、染色層、首飾層都放在裡面，百分比座標才不會漂移
      const frame = h('div', { class: 'hframe' });
      const base = box.querySelector('.heroine-base');
      if (base) frame.appendChild(base);
      box.appendChild(frame);
      // 顏色：遮罩只露出洋裝區塊，避免臉和頭髮也變色
      if (look.filter && look.filter !== 'none') addImg(frame, url, 'heroine-tint', look.filter);
      // 首飾層一定在染色層之上
      frame.appendChild(jewelryLayer(worn || State.get().clothes.worn, out.key, look.setId));
    } else if (look.filter && look.filter !== 'none') {
      // 沒有圖時，placeholder 也跟著變色讓小朋友看得出差別
      box.querySelector('.ph').style.filter = look.filter;
    }
    box.dataset.key = (url || 'none') + '|' + look.filter;
    return box;
  }

  /**
   * 首飾疊圖層（HUD 圖卡、衣櫥預覽、服裝店試穿共用 heroineArt，所以都用這一個）。
   * 座標是公主圖片的 %，圖層放在 .hframe（與圖片同矩形）。順序：項鍊、皇冠、耳環(左右)、手環。
   * manifest 沒有對應 PNG 就不畫。顏色用該衣物顏色款式的 hue-rotate。
   */
  function jewelryLayer(worn, heroineKey, setId) {
    const table = D.HEROINE_JEWELRY[heroineKey] || D.HEROINE_JEWELRY.daily;
    const layer = h('div', { class: 'jlayer' });
    const add = (item, cat, side, x, y, w) => {
      const url = PG.Assets.jewelryWorn(cat, item.style, side);
      if (!url) return;
      const img = new root.Image();
      img.className = 'jimg';
      img.alt = '';
      img.draggable = false;
      img.style.left = x + '%';
      img.style.top = y + '%';
      img.style.width = w + '%';
      img.style.filter = (item.filter && item.filter !== 'none' ? item.filter + ' ' : '') + 'drop-shadow(0 1px 1px rgba(0,0,0,.25))';
      img.onerror = () => img.remove();
      img.src = url;
      layer.appendChild(img);
    };
    ['necklace', 'crown', 'earrings', 'bracelet'].forEach((cat) => {
      const item = D.clothingById[worn && worn[cat]];
      // 頭套與舞帽已經畫在禮服上。
      if (cat === 'crown' && (setId === 'deer' || setId === 'toy')) return;
      const t = table[cat];
      if (!item || !t) return;
      if (cat === 'earrings') {
        add(item, cat, 'l', t.x - t.dx, t.y, t.w);
        add(item, cat, 'r', t.x + t.dx, t.y, t.w);
      } else add(item, cat, null, t.x, t.y, t.w);
    });
    return layer;
  }

  function accessoryBadges(worn) {
    const items = State.wornItems(worn).filter((it) => !it.main);
    return h('div', { class: 'card-badges' }, items.map((it) =>
      h('span', { class: 'acc-badge', title: it.name, style: { '--sw': it.hex } }, PG.UI.itemIcon(it))));
  }

  const HUD = PG.HUD = {
    heroineArt,
    accessoryBadges,

    mount(container) {
      clear(container);
      const art = h('div', { class: 'card-art' });
      const ribbon = h('div', { class: 'card-ribbon' });
      const badges = h('div', { class: 'card-badges-wrap' });
      const petSlot = h('div', { class: 'pet-slot' }); // v1.8：寵物（圖卡右下角，點它換衣服）
      const card = h('button', { class: 'princess-card', 'aria-label': '欣賞套裝或打開衣櫥', onClick: () => PG.Sets.previewWorn() },
        h('span', { class: 'corner tl', 'aria-hidden': 'true' }),
        h('span', { class: 'corner tr', 'aria-hidden': 'true' }),
        h('span', { class: 'corner bl', 'aria-hidden': 'true' }),
        h('span', { class: 'corner br', 'aria-hidden': 'true' }),
        h('div', { class: 'card-inner' }, art, badges, ribbon));
      // 寵物不放在按鈕裡（避免巢狀互動元素）：卡片與寵物並排放在同一個外框，寵物用絕對定位蓋在卡片右下角
      const cardWrap = h('div', { class: 'card-wrap' }, card, petSlot);

      const name = h('span', { class: 'hud-name-text' });
      const gold = h('b', { class: 'hud-gold-num' });
      const bars = {};
      const statEls = STATS.map((s) => {
        const val = h('b', { class: 'stat-val' });
        const fill = h('i', { class: 'stat-fill' });
        bars[s.id] = { val, fill };
        return h('div', { class: 'stat stat-' + s.id, dataset: { stat: s.id } },
          h('div', { class: 'stat-label' }, h('span', null, h('span', { class: 'stat-ico' }), ` ${s.name}`), val),
          h('div', { class: 'stat-bar' }, fill));
      });
      const fold = h('button', { class: 'hud-fold', 'data-action': 'fold', onClick: State.toggleCompact });
      const panel = h('div', { class: 'hud-panel' },
        h('div', { class: 'hud-name' }, h('span', { class: 'hud-crown' }), name),
        h('div', { class: 'hud-gold', 'aria-label': '金幣' }, h('span', { class: 'coin' }), gold, fold),
        h('div', { class: 'stats' }, statEls));

      container.appendChild(cardWrap);
      container.appendChild(panel);
      els = { fold, card, art, ribbon, badges, name, gold, bars, container, petSlot };
      lastHeroKey = '';
      lastPetSig = null;
      HUD.paintIcons();

      PG.bus.on('change', () => HUD.update());
      PG.bus.on('assets', () => { HUD.paintIcons(); HUD.update(true); });
    },

    /** 靜態圖示（花角、皇冠、金幣、四條狀態的圖示）；manifest 載入後會再畫一次 */
    paintIcons() {
      if (!els) return;
      const UI = PG.UI;
      const fill = (el, node) => { clear(el).appendChild(node); };
      const corners = [['tl', '✿', 'ui_corner_a'], ['tr', '❀', 'ui_corner_b'], ['bl', '❀', 'ui_corner_b'], ['br', '✿', 'ui_corner_a']];
      corners.forEach(([pos, ch, id]) => fill(els.card.querySelector('.corner.' + pos), UI.uiIcon(ch, 26, id)));
      fill(els.container.querySelector('.hud-crown'), UI.uiIcon('👑', 24));
      fill(els.container.querySelector('.coin'), UI.uiIcon('🪙', 26));
      STATS.forEach((s) => fill(els.container.querySelector(`.stat-${s.id} .stat-ico`), UI.uiIcon(s.icon, 18, s.ui)));
    },

    update(forceArt) {
      if (!els || !State.has()) return;
      const s = State.get();
      els.container.classList.toggle('compact', s.compact);
      els.fold.textContent = s.compact ? '展開' : '收合';
      els.fold.setAttribute('aria-expanded', String(!s.compact));
      els.fold.setAttribute('aria-label', els.fold.textContent + '公主圖卡');
      els.name.textContent = State.princessName();
      els.gold.textContent = String(s.gold);
      if (prevGold != null && prevGold !== s.gold) HUD.pulse('gold');
      prevGold = s.gold;
      const st = State.stats();
      STATS.forEach((x) => {
        const v = st[x.id];
        els.bars[x.id].val.textContent = String(v);
        els.bars[x.id].fill.style.width = Math.max(3, v) + '%';
      });
      // 圖卡：只有圖或顏色改變時才重建，避免閃爍
      const look = State.heroineLook();
      const w = s.clothes.worn;
      const rl = resolveLook(look);
      const key = (rl.url || 'none') + '|' + rl.filter + '|' + (w.set || '') + '|' +
        [w.crown, w.necklace, w.earrings, w.bracelet].join(',') + '|' + (PG.Assets.manifest ? 1 : 0);
      if (forceArt || key !== lastHeroKey) {
        lastHeroKey = key;
        clear(els.art).appendChild(heroineArt());
      }
      els.ribbon.textContent = look.label || look.item.name;
      clear(els.badges).appendChild(accessoryBadges());
      HUD.paintPet(forceArt);
    },

    /** 圖卡右下角的寵物：物種／穿著／manifest 改變才重畫；點它開換衣服畫面（不會打開衣櫥） */
    paintPet(force) {
      if (!els || !State.has() || !PG.Pets) return;
      const p = State.get().pet;
      const sig = (p.species || '') + '|' + (p.wornClothes || '') + '|' + (PG.Assets.manifest ? 1 : 0);
      if (!force && sig === lastPetSig) return;
      lastPetSig = sig;
      clear(els.petSlot);
      if (!p.species) return;
      els.petSlot.appendChild(h('div', {
        class: 'pet-hud', role: 'button', tabindex: '0', 'aria-label': '小寵物，點一下幫牠換衣服',
        'data-testid': 'pet-hud', dataset: { species: p.species, worn: p.wornClothes || '' },
        onClick: (e) => { e.stopPropagation(); e.preventDefault(); PG.Pets.openDress(); },
        onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); PG.Pets.openDress(); } },
      }, PG.Pets.petArt(p.species, p.wornClothes)));
    },

    /** 數值變化時的小動畫（例如金幣增加） */
    pulse(what) {
      if (!els) return;
      const el = what === 'gold' ? els.gold.parentNode : (els.bars[what] && els.bars[what].fill.parentNode.parentNode);
      if (!el) return;
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    },
  };
})(window);
