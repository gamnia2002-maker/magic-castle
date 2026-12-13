/* =========================================================
 * shop.js — 家具商店、收納箱
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;

  function goldChip() {
    const el = h('span', { class: 'gold-chip' });
    const upd = () => { if (State.has()) { clear(el); UI.append(el, [UI.uiIcon('🪙', 18), ` ${State.get().gold}`]); } };
    upd();
    const off = PG.bus.on('change', () => { if (!el.isConnected) { off(); return; } upd(); });
    return el;
  }

  const Shop = PG.Shop = {
    openShop(tab, focusId) {
      if (!State.has()) return null;
      const roomType = D.roomById[State.get().room].type;
      let cur = tab || (roomType === 'hall' ? 'all' : 'here');
      const sh = UI.sheet({ title: '🛒 家具店', titleIcon: 'ui_nav_shop', cls: 'shop-sheet', headExtra: goldChip() });
      const tabs = h('div', { class: 'tabs' });
      const grid = h('div', { class: 'item-grid' });
      UI.append(sh.body, [tabs, grid]);

      const tabDefs = [{ id: 'here', label: '適合這間', ico: () => UI.uiIcon('⭐', 20) }, { id: 'all', label: '全部' }]
        .concat(Object.keys(D.ROOM_TYPES).map((k) => ({
          id: k, label: D.ROOM_TYPES[k].name, ico: () => UI.uiIcon(D.ROOM_TYPES[k].emoji, 20, D.UI_ICON.rooms[k]),
        })));

      function list() {
        const sold = D.FURNITURE.filter((f) => f.shop !== false); // 獎勵裝飾（shop:false）不在商店販售
        if (cur === 'all') return sold;
        const type = cur === 'here' ? roomType : cur;
        return sold.filter((f) => f.rooms.indexOf(type) >= 0);
      }
      function renderTabs() {
        clear(tabs);
        tabDefs.forEach((t) => tabs.appendChild(h('button', {
          class: 'tab' + (t.id === cur ? ' active' : ''), dataset: { tab: t.id },
          onClick: () => { cur = t.id; renderTabs(); renderGrid(); },
        }, t.ico ? [t.ico(), ' ' + t.label] : t.label)));
      }
      function renderGrid() {
        clear(grid);
        grid.scrollTop = 0;
        const items = list();
        if (focusId) items.sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId));
        items.forEach((f) => {
          const n = State.ownedCount(f.id);
          const afford = n > 0 || State.get().gold >= f.price;
          const suits = f.rooms.indexOf(roomType) >= 0;
          const stored = suits && State.storage().find(x => x.fid === f.id);
          grid.appendChild(h('div', { class: 'item-card' + (focusId === f.id ? ' requested' : ''), dataset: { fid: f.id } },
            suits ? h('span', { class: 'item-star', title: '適合現在的房間' }, UI.uiIcon('⭐', 16)) : null,
            h('div', { class: 'item-emoji' }, UI.furniIcon(f, 'item-icon')),
            h('div', { class: 'item-name' }, f.name),
            h('small', { class: 'item-own' }, n ? [UI.uiIcon('✅', 13), ' 已擁有'] : ' '),
            stored ? h('button', { class: 'btn btn-primary btn-buy', 'data-action': 'buy-place',
              onClick: () => { if (!sh.closed) { sh.close(); PG.Castle.placeFromStorage(stored.uid); } } }, '擺進房間')
              : h('button', {
              class: 'btn btn-buy' + (afford ? '' : ' poor'), 'data-action': 'buy', disabled: n ? true : null,
              onClick: () => {
                const r = State.buyFurniture(f.id);
                if (r.ok) { UI.toast(`🎁 買了${f.name}！放進收納箱了`); renderGrid(); } else UI.toast('金幣不夠喔～去幫妖精做任務吧！');
              },
            }, n ? '已買' : [UI.uiIcon('🪙', 18), ` ${f.price}`])));
        });
      }
      renderTabs(); renderGrid();
      return sh;
    },

    openStorage(focusId) {
      if (!State.has()) return null;
      const sh = UI.sheet({ title: '📦 收納箱', titleIcon: 'ui_nav_storage', cls: 'storage-sheet', headExtra: null });
      const body = sh.body;
      function render() {
        clear(body);
        const groups = State.storageGroups();
        const roomId = State.get().room;
        const room = D.roomById[roomId];
        UI.append(body, h('p', { class: 'sheet-tip' }, `點一下家具，就會擺進「${room.name}」`));
        if (!groups.length) {
          UI.append(body, h('div', { class: 'empty' }, h('div', { class: 'empty-emoji' }, UI.uiIcon('📭', 56)), h('p', null, '收納箱是空的'),
            h('button', { class: 'btn btn-primary', onClick: () => { sh.close(); Shop.openShop(); } }, UI.label('🛒 去家具店'))));
          return;
        }
        const grid = h('div', { class: 'item-grid' });
        if (focusId) groups.sort((a, b) => Number(b.fid === focusId) - Number(a.fid === focusId));
        groups.forEach((g) => {
          grid.appendChild(h('button', {
            class: 'item-card pick' + (focusId === g.fid ? ' requested' : ''), dataset: { fid: g.fid, uid: String(g.uids[0]) }, 'data-action': 'place',
            onClick: () => { sh.close(); PG.Castle.placeFromStorage(g.uids[0]); },
          },
          State.suits(g.fid, roomId) ? h('span', { class: 'item-star' }, UI.uiIcon('⭐', 16)) : null,
          h('div', { class: 'item-emoji' }, UI.furniIcon(g.item, 'item-icon')),
          h('div', { class: 'item-name' }, g.item.name),
          h('small', { class: 'item-own' }, `× ${g.uids.length}`)));
        });
        body.appendChild(grid);
      }
      render();
      return sh;
    },
  };
})(window);
