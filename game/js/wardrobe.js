/* =========================================================
 * wardrobe.js — 換裝衣櫥（mode 'closet'）＆ 服裝店（mode 'shop'）
 * 7 類 × 6 款式 × 5 顏色。先試穿（預覽圖卡），再購買／穿上。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;

  const Wardrobe = PG.Wardrobe = {
    open(mode, catId) { return open(mode || 'closet', catId); },
    openShop(catId) { return open('shop', catId); },
  };

  function open(mode, catId) {
    if (!State.has()) return null;
    const shop = mode === 'shop';
    const SETS_CAT = { id: 'sets', name: '套裝', icon: '🎁', slot: null, styles: [] }; // 第一個分頁：已擁有的套裝
    let cat = catId === 'sets' ? SETS_CAT : (D.categoryById[catId] || D.CLOTHING.categories[0]);
    const tryWorn = Object.assign({}, State.get().clothes.worn);
    let selected = null; // item id

    const gold = h('span', { class: 'gold-chip' });
    const sh = UI.sheet({ title: shop ? '👗 服裝店' : '🪞 換裝衣櫥', cls: 'wardrobe-sheet ' + mode, headExtra: gold });
    const preview = h('div', { class: 'wd-preview' });
    const tabs = h('div', { class: 'tabs' });
    const list = h('div', { class: 'wd-list' });
    const bar = h('div', { class: 'wd-bar' });
    UI.append(sh.body, [preview, tabs, list, bar]);

    function renderPreview() {
      clear(preview);
      const card = PG.Sets.zoomButton('wd-card', () => PG.HUD.heroineArt(tryWorn, 'wd-art'), State.heroineLook(tryWorn).label);
      const info = h('div', { class: 'wd-info' });
      const st = State.stats();
      const wornItems = State.wornItems(tryWorn);
      const charm = D.CONFIG.baseCharm + wornItems.reduce((a, i) => a + i.charm, 0) + (tryWorn.set ? D.SETS_CONFIG.charm : 0);
      UI.append(info, [
        h('div', { class: 'wd-line' }, UI.uiIcon('💖', 20), ` 魅力 ${Math.min(100, charm)}`, charm !== st.charm ? h('small', { class: charm > st.charm ? 'up' : 'down' }, ` (${charm > st.charm ? '+' : ''}${charm - st.charm})`) : null),
        h('div', { class: 'wd-line' }, UI.uiIcon('👗', 20, 'ui_stat_wardrobe'), ` 衣櫥 ${st.wardrobe}%（${State.get().clothes.owned.length}/${D.CLOTHING.items.length}）`),
        h('div', { class: 'wd-worn' }, wornItems.map((it) => h('span', { class: 'acc-badge', title: it.name, style: { '--sw': it.hex } }, UI.itemIcon(it)))),
      ]);
      preview.appendChild(card);
      preview.appendChild(info);
    }

    function renderTabs() {
      clear(tabs);
      [SETS_CAT].concat(D.CLOTHING.categories).forEach((c) => tabs.appendChild(h('button', {
        class: 'tab' + (c.id === cat.id ? ' active' : ''), dataset: { cat: c.id }, 'data-action': 'wd-tab-' + c.id,
        onClick: () => { cat = c; selected = null; renderTabs(); renderList(); renderBar(); },
      }, c.id === 'sets' ? UI.setuiIcon('gift_box', '🎁', 20) : UI.uiIcon(c.icon, 20, 'ui_tab_' + c.id), ' ' + c.name)));
    }

    /** 套裝分頁：已擁有的套裝縮圖，點一下穿上、再點一下脫下 */
    function renderSets() {
      const owned = D.SETS.filter((x) => State.setOwned(x.id));
      if (!owned.length) {
        list.appendChild(h('div', { class: 'empty' }, UI.setuiIcon('gift_box', '🎁', 56), h('p', null, '答對王子或公主的 3 道題目就送節慶套裝！一般套裝可在神秘抽獎取得。'),
          h('button', { class: 'btn btn-primary', 'data-action': 'wd-go-draw', onClick: () => { sh.close(); PG.Sets.openDraw(); } }, UI.label('🎁 去抽獎'))));
        return;
      }
      const grid = h('div', { class: 'wd-sets' });
      owned.forEach((def) => {
        const wornNow = State.get().clothes.worn.set === def.id;
        const n = State.setPiecesWorn(def.id);
        grid.appendChild(h('button', {
          class: 'wd-set' + (wornNow ? ' worn' : ''), dataset: { set: def.id }, 'data-action': 'wd-set-' + def.id, 'aria-pressed': wornNow ? 'true' : 'false',
          onClick: () => {
            if (wornNow) { State.wearSet(null); UI.toast('已脫下套裝'); } else { State.wearSet(def.id); UI.toast('穿上了「' + def.name + '」！'); }
            afterChange();
          },
        },
        h('div', { class: 'wd-set-img' }, UI.assetBox(PG.Assets.setCard(def.id), { emoji: def.emoji, colors: def.colors })),
        h('b', null, def.name),
        h('small', null, `已搭配 ${n}/4`),
        wornNow ? h('span', { class: 'wd-set-on' }, UI.uiIcon('✅', 16)) : null));
      });
      list.appendChild(grid);
    }

    function renderList() {
      clear(list);
      list.scrollTop = 0;
      if (cat.id === 'sets') { renderSets(); return; }
      let shown = 0;
      cat.styles.forEach((style, s) => {
        const items = D.CLOTHING_ITEMS_BY_CAT[cat.id].filter((i) => i.style === s)
          .filter((i) => shop || State.owns(i.id));
        if (!items.length) return;
        shown++;
        list.appendChild(h('div', { class: 'style-row' },
          h('div', { class: 'style-name' }, UI.itemIcon({ cat: cat.id, style: s, icon: style.icon, filter: 'none' }, 'style-ico'), h('b', null, style.name)),
          h('div', { class: 'swatches' }, items.map((it) => {
            const owned = State.owns(it.id);
            const cls = ['swatch'];
            if (owned) cls.push('owned');
            if (tryWorn[it.slot] === it.id) cls.push('tried');
            // 穿著套裝時，套裝蓋過裙子／褲子：日常洋裝不顯示 ✓（✓ 只出現在「套裝」分頁的套裝上）
            if (State.get().clothes.worn[it.slot] === it.id && !(it.slot === 'bottom' && State.get().clothes.worn.set)) cls.push('worn');
            if (selected === it.id) cls.push('selected');
            return h('button', {
              class: cls.join(' '), dataset: { item: it.id }, 'aria-label': it.name, title: it.name,
              style: { '--sw': it.hex },
              onClick: () => { selected = it.id; tryWorn[it.slot] = it.id; if (it.slot === 'bottom') tryWorn.set = null; renderPreview(); renderList(); renderBar(); },
            }, UI.itemIcon(it, 'sw-icon'), owned ? null : h('span', { class: 'sw-price' }, UI.uiIcon('🪙', 11), it.price));
          }))));
      });
      if (!shown) {
        list.appendChild(h('div', { class: 'empty' }, h('div', { class: 'empty-emoji' }, UI.uiIcon('🧺', 56)),
          h('p', null, `還沒有${cat.name}`),
          h('button', { class: 'btn btn-primary', onClick: () => { sh.close(); open('shop', cat.id); } }, UI.label('👗 去服裝店'))));
      }
    }

    function renderBar() {
      clear(bar);
      if (cat.id === 'sets') {
        UI.append(bar, [h('span', { class: 'wd-hint' }, UI.uiIcon('👆', 20), ' 點套裝穿上，再點一下脫下；首飾可以自己搭配！')]);
        return;
      }
      const it = selected ? D.clothingById[selected] : null;
      const slot = D.CLOTHING.slots.find((x) => x.id === cat.slot);
      const wornNow = (cat.slot === 'bottom' && State.get().clothes.worn.set) ? null : State.get().clothes.worn[cat.slot];
      if (!it) {
        UI.append(bar, [h('span', { class: 'wd-hint' }, UI.uiIcon('👆', 20), ' 點顏色就能試穿！')]);
      } else {
        const owned = State.owns(it.id);
        UI.append(bar, [
          h('span', { class: 'wd-sel' }, h('b', null, it.name), h('small', null, UI.uiIcon('💖', 14), ` +${it.charm}`)),
          owned
            ? h('button', {
              class: 'btn btn-primary', 'data-action': 'wear', disabled: wornNow === it.id ? true : null,
              onClick: () => { State.wear(it.id); UI.toast(`👗 穿上${it.name}`); afterChange(); },
            }, wornNow === it.id ? '穿著中' : UI.label('✅ 穿上'))
            : h('button', {
              class: 'btn btn-buy' + (State.get().gold >= it.price ? '' : ' poor'), 'data-action': 'buy-wear',
              onClick: () => {
                const r = State.buyClothing(it.id);
                if (!r.ok) { UI.toast('金幣不夠喔～'); return; }
                State.wear(it.id);
                UI.toast(`🎉 買了${it.name}，穿上囉！`);
                afterChange();
              },
            }, UI.uiIcon('🪙', 20), ` ${it.price} 買下`),
        ]);
      }
      if (slot && !slot.required && (tryWorn[cat.slot] || wornNow)) {
        bar.appendChild(h('button', {
          class: 'btn btn-soft', 'data-action': 'takeoff',
          onClick: () => { State.takeOff(cat.slot); tryWorn[cat.slot] = null; selected = null; afterChange(); },
        }, '脫下'));
      }
    }

    function afterChange() {
      Object.assign(tryWorn, State.get().clothes.worn);
      renderPreview(); renderList(); renderBar(); updGold();
    }
    function updGold() { clear(gold); UI.append(gold, [UI.uiIcon('🪙', 18), ` ${State.get().gold}`]); }

    updGold(); renderTabs(); renderPreview(); renderList(); renderBar();
    const off = PG.bus.on('change', () => { if (sh.closed) { off(); return; } updGold(); });
    return sh;
  }

  // 依類別索引（避免每次 filter 210 件）
  D.CLOTHING_ITEMS_BY_CAT = {};
  D.CLOTHING.items.forEach((i) => { (D.CLOTHING_ITEMS_BY_CAT[i.cat] = D.CLOTHING_ITEMS_BY_CAT[i.cat] || []).push(i); });
})(window);
