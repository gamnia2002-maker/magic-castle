/* =========================================================
 * castle.js — 下半部場景：3 層樓 9 房間導覽、房間背景、妖精、
 *             家具擺放／拖曳（Pointer Events）／收納、房間完成判定
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const State = PG.State;
  const UI = PG.UI;
  const { h, clear } = UI;
  const clamp = PG.util.clamp;

  const LIMIT = { xMin: 4, xMax: 96, yMin: 18, yMax: 97 };

  /** 遠近感：越靠後（y 越小）越小，最前面 = 1 倍 */
  function depth(y) { return 0.6 + 0.4 * clamp((y - LIMIT.yMin) / (LIMIT.yMax - LIMIT.yMin), 0, 1); }

  let sceneEl = null;
  let stageEl = null;
  let furniLayer = null;
  let fairyLayer = null;
  let bannerEl = null;
  let navLeft = null;
  let navRight = null;
  let upBtn = null;
  let downBtn = null;
  let dropzone = null;
  let actionBar = null;
  let hintEl = null;

  let renderedRoom = null;
  let pendingDir = null;
  let selectedUid = null;
  let justPlaced = null;
  let drag = null;
  let checking = false;

  /* ---------------- 導覽 ---------------- */
  function roomAt(floor, col) {
    return D.ROOMS.find((r) => r.floor === floor && r.col === col) || null;
  }
  function firstOnFloor(floor) {
    return D.ROOMS.filter((r) => r.floor === floor).sort((a, b) => a.col - b.col)[0] || null;
  }
  /** 該樓層中 col 不超過 col 的最右邊那間（樓層房間數不同時用） */
  function nearestOnFloor(floor, col) {
    const list = D.ROOMS.filter((r) => r.floor === floor).sort((a, b) => a.col - b.col);
    let best = list[0] || null;
    list.forEach((r) => { if (r.col <= col) best = r; });
    return best;
  }
  /**
   * 左右：同樓層相鄰。樓梯：1F 只有大廳走廊可以上樓（去 2F 第一間）；
   * 2F 任一間可下樓回大廳、上 3F；3F 下樓回 2F。
   */
  function neighbors(roomId) {
    const r = D.roomById[roomId];
    const maxFloor = D.FLOORS.length;
    let up = null, down = null;
    if (r.floor === 1) up = r.hub ? firstOnFloor(2) : null;
    else if (r.floor < maxFloor) up = nearestOnFloor(r.floor + 1, r.col);
    if (r.floor === 2) down = firstOnFloor(1); // 大廳
    else if (r.floor > 2) down = nearestOnFloor(r.floor - 1, r.col);
    return { left: roomAt(r.floor, r.col - 1), right: roomAt(r.floor, r.col + 1), up, down };
  }
  function floorShort(floor) {
    const f = D.FLOORS.find((x) => x.floor === floor);
    return f ? f.short : floor + 'F';
  }

  function goto(roomId, dir) {
    if (!D.roomById[roomId] || !State.has()) return false;
    if (drag) cancelDrag();
    selectedUid = null;
    pendingDir = dir || 'fade';
    if (!State.setRoom(roomId)) { pendingDir = null; return false; }
    // State.setRoom 會觸發 change → refresh() → renderStage()
    PG.bus.emit('room-enter', roomId);
    return true;
  }
  function go(which) {
    const n = neighbors(State.get().room)[which];
    if (n) goto(n.id, which);
  }

  /* ---------------- 建立場景骨架 ---------------- */
  function mount(el) {
    sceneEl = el;
    clear(el);
    stageEl = h('div', { class: 'stage' });

    bannerEl = h('button', { class: 'room-banner', 'aria-label': '打開城堡地圖', onClick: openMap });
    navLeft = h('button', { class: 'nav-btn nav-left', onClick: () => go('left') });
    navRight = h('button', { class: 'nav-btn nav-right', onClick: () => go('right') });
    upBtn = h('button', { class: 'stair-btn stair-up', onClick: () => go('up') });
    downBtn = h('button', { class: 'stair-btn stair-down', onClick: () => go('down') });
    const ui = h('div', { class: 'scene-ui' },
      bannerEl, navLeft, navRight,
      h('div', { class: 'stairs' }, upBtn, downBtn));

    hintEl = h('div', { class: 'scene-hint', 'aria-live': 'polite' });
    dropzone = h('div', { class: 'dropzone', 'aria-hidden': 'true' },
      h('span', { class: 'dz-icon' }, UI.uiIcon('📦', 28)), h('span', null, '拖到這裡收納'));
    actionBar = h('div', { class: 'item-actions' });

    el.appendChild(stageEl);
    el.appendChild(hintEl);
    el.appendChild(ui);
    el.appendChild(dropzone);
    el.appendChild(actionBar);

    // 點背景取消選取
    el.addEventListener('pointerdown', (e) => {
      if (drag || !selectedUid) return;
      if (e.target.closest('.furni, .item-actions, .fairy, button')) return;
      deselect();
    });

    PG.bus.on('change', () => { if (PG.currentScreen === 'main') refresh(); });
    PG.bus.on('assets', () => { if (State.has()) renderStage(); });
  }

  /* ---------------- 繪製 ---------------- */
  function renderStage() {
    if (!sceneEl || !State.has()) return;
    if (drag) cancelDrag();
    const room = D.roomById[State.get().room];
    const dir = pendingDir;
    pendingDir = null;
    const stage = h('div', { class: 'stage' + (dir ? ' enter-' + dir : ''), dataset: { room: room.id } });
    const bg = UI.assetBox(PG.Assets.room(room.id),
      { emoji: room.emoji, label: `（${room.name}的圖待補）`, colors: room.colors }, 'scene-bg');
    furniLayer = h('div', { class: 'furni-layer' });
    fairyLayer = h('div', { class: 'fairy-layer' });
    stage.appendChild(bg);
    stage.appendChild(furniLayer);
    stage.appendChild(fairyLayer);
    sceneEl.replaceChild(stage, stageEl);
    stageEl = stage;
    renderedRoom = room.id;
    renderFairies();
    renderFurniture();
    renderUI();
    renderActions();
    clear(dropzone.firstChild).appendChild(UI.uiIcon('📦', 28)); // manifest 載入後換成插畫
    PG.bus.emit('stage', { layer: fairyLayer, roomId: room.id });
  }

  function refresh() {
    if (!sceneEl || !State.has()) return;
    if (State.get().room !== renderedRoom) { renderStage(); return; }
    if (drag) return; // 拖曳中不重建
    renderFurniture();
    updateFairyAlerts();
    renderUI();
    renderActions();
    PG.bus.emit('stage', { layer: fairyLayer, roomId: renderedRoom });
  }

  function renderFurniture() {
    const lit = renderedRoom === 'garden' && State.roomFurniture(renderedRoom).some(f => f.fid === 'g_lantern');
    const swarm = stageEl.querySelector('.fireflies');
    if (swarm && !lit) swarm.remove();
    if (!swarm && lit) {
      const lights = Array.from({ length: 16 }, (_, i) => h('i', { style: {
        left: (6 + (i * 37) % 88) + '%', top: (29 + (i * 19) % 49) + '%',
        animationDelay: (-i * .81) + 's', animationDuration: (4 + i % 5) + 's',
      } }));
      stageEl.appendChild(h('div', { class: 'fireflies', 'aria-hidden': 'true' }, lights));
    }
    clear(furniLayer);
    State.roomFurniture(renderedRoom)
      .slice().sort((a, b) => a.y - b.y)
      .forEach((f) => furniLayer.appendChild(furniEl(f)));
    justPlaced = null;
  }

  function furniEl(f) {
    const item = D.furnitureById[f.fid];
    const cls = ['furni'];
    if (f.flip) cls.push('flip');
    if (f.uid === selectedUid) cls.push('selected');
    if (f.uid === justPlaced) cls.push('pop');
    if (State.suits(f.fid, renderedRoom)) cls.push('suits');
    const el = h('div', {
      class: cls.join(' '),
      role: 'button',
      'aria-label': item.name,
      dataset: { uid: String(f.uid), fid: f.fid },
      style: { left: f.x + '%', top: f.y + '%', zIndex: String(100 + Math.round(f.y * 10)), '--s': item.size || 1, '--d': depth(f.y).toFixed(3) },
    }, UI.furniIcon(item, 'furni-emoji'));
    el.style.setProperty('--sc', String(item.scale || 1));
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSelect(f.uid); } });
    el.tabIndex = 0;
    return el;
  }

  function renderFairies() {
    clear(fairyLayer);
    (D.fairiesByRoom[renderedRoom] || []).forEach((f) => {
      const el = h('button', {
        class: 'fairy',
        dataset: { fairy: f.id },
        'aria-label': `${f.name}（${f.title}）`,
        style: { left: f.spot.x + '%', top: f.spot.y + '%' },
        onClick: () => PG.Tasks.openFairy(f.id),
      },
      UI.assetBox(PG.Assets.fairy(f.id), { emoji: f.emoji, colors: f.colors }, 'fairy-img'),
      h('span', { class: 'fairy-name' }, f.name),
      h('span', { class: 'fairy-alert', 'aria-hidden': 'true' }, UI.uiIcon('!', 26, 'ui_alert')));
      fairyLayer.appendChild(el);
    });
    updateFairyAlerts();
  }
  function updateFairyAlerts() {
    if (!fairyLayer) return;
    fairyLayer.querySelectorAll('.fairy').forEach((el) => {
      el.classList.toggle('has-task', State.fairyHasNewTask(el.dataset.fairy));
    });
  }

  function renderUI() {
    const room = D.roomById[renderedRoom];
    const p = State.roomProgress(room.id);
    clear(bannerEl);
    UI.append(bannerEl, [
      h('span', { class: 'rb-floor' }, floorShort(room.floor)),
      h('span', { class: 'rb-name' }, room.name),
      p.hub ? null : p.done
        ? h('span', { class: 'rb-done' }, UI.uiIcon('✅', 16), ' 布置完成')
        : h('span', { class: 'rb-prog', title: '已擺放的專屬家具' },
          h('span', { class: p.match >= p.needMatch ? 'ok' : '' }, UI.uiIcon('🪑', 16), ` ${p.match}/${p.needMatch}`)),
      h('span', { class: 'rb-map', 'aria-hidden': 'true' }, UI.uiIcon('🗺️', 20)),
    ]);
    bannerEl.classList.toggle('done', p.done);

    const n = neighbors(room.id);
    setNav(navLeft, n.left, '◀');
    setNav(navRight, n.right, '▶');
    setStair(upBtn, n.up, '⬆', '上樓');
    setStair(downBtn, n.down, '⬇', '下樓');

    // 提示文字
    let hint = '';
    if (p.hub) {
      hint = State.tasksDoneCount() === 0 ? '點鈴鈴接任務，或打開「來信」看看小花的願望。' : '點房間名稱，就可以打開城堡地圖！';
    } else if (!p.done && p.match === 0) {
      hint = State.storage().length ? '📦 打開「收納箱」，把家具擺進這個房間吧！' : '🛒 到「家具店」買家具，把房間布置得漂漂亮亮！';
    } else if (!p.done && p.match < p.needMatch) {
      hint = `⭐ 還差 ${p.needMatch - p.match} 件「${room.name}」的家具就完成囉！`;
    }
    if (room.id === 'garden' && State.taskStatus('t01') === 'done' && !State.ownedCount('g_lantern')) {
      hint = '小花想點亮花園燈，打開「來信」看看吧！';
    }
    showHint(selectedUid || State.get().fetch ? '' : hint);
  }
  // 提示氣泡：同一則提示每次遊戲只出現一次，約 4 秒後自動消失
  const hintSeen = {};
  let hintCur = '';
  let hintTimer = null;
  function showHint(hint) {
    if (hint === hintCur) return;
    hintCur = hint;
    clearTimeout(hintTimer);
    if (!hint || hintSeen[hint]) { hintEl.classList.remove('show'); return; }
    hintSeen[hint] = true;
    hintEl.textContent = hint;
    hintEl.classList.add('show');
    hintTimer = setTimeout(() => hintEl.classList.remove('show'), 4000);
  }
  function setNav(btn, target, arrow) {
    clear(btn);
    btn.hidden = !target;
    if (!target) return;
    btn.setAttribute('aria-label', '去' + target.name);
    UI.append(btn, [h('span', { class: 'nav-arrow' }, UI.uiIcon(arrow, 24)), h('small', null, target.name)]);
  }
  function setStair(btn, target, arrow, word) {
    clear(btn);
    btn.hidden = !target;
    if (!target) return;
    btn.setAttribute('aria-label', `${word}到${floorShort(target.floor)}（${target.name}）`);
    UI.append(btn, [h('span', { class: 'stair-arrow' }, UI.uiIcon(arrow, 22)), h('small', null, `${word} ${floorShort(target.floor)}`)]);
  }

  /* ---------------- 選取 / 動作列 ---------------- */
  function toggleSelect(uid) {
    selectedUid = selectedUid === uid ? null : uid;
    markSelected();
    renderActions();
  }
  function select(uid) {
    selectedUid = uid;
    markSelected();
    renderActions();
  }
  function deselect() {
    if (selectedUid == null) return;
    selectedUid = null;
    markSelected();
    renderActions();
  }
  function markSelected() {
    if (!furniLayer) return;
    furniLayer.querySelectorAll('.furni').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.uid) === selectedUid);
    });
  }
  function renderActions() {
    clear(actionBar);
    const f = selectedUid != null ? State.furniture(selectedUid) : null;
    if (!f || f.room !== renderedRoom) {
      selectedUid = null;
      actionBar.classList.remove('show');
      return;
    }
    const item = D.furnitureById[f.fid];
    UI.append(actionBar, [
      h('span', { class: 'ia-name' }, UI.furniIcon(item, 'ia-emoji'),
        h('span', null, item.name), State.suits(f.fid, renderedRoom) ? h('small', { class: 'ia-star' }, UI.uiIcon('⭐', 14)) : null),
      h('button', { class: 'btn btn-soft ia-btn', onClick: () => State.flipFurniture(f.uid) }, UI.label('↔️ 翻轉')),
      h('button', { class: 'btn btn-primary ia-btn', 'data-action': 'store', onClick: () => store(f.uid) }, UI.label('📦 收納')),
      h('button', { class: 'icon-btn', 'aria-label': '取消選取', onClick: deselect }, UI.uiIcon('✕', 18)),
    ]);
    actionBar.classList.add('show');
  }

  /* ---------------- 拖曳（Pointer Events，滑鼠與觸控共用） ---------------- */
  function onDown(e) {
    if (drag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.currentTarget;
    const uid = Number(el.dataset.uid);
    const f = State.furniture(uid);
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
    drag = {
      uid, el, id: e.pointerId,
      sx: e.clientX, sy: e.clientY,
      ox: f.x, oy: f.y, x: f.x, y: f.y,
      rect: stageEl.getBoundingClientRect(),
      moved: false, over: false,
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('lostpointercapture', onLost);
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.moved = true;
      sceneEl.classList.add('is-dragging');
      drag.el.classList.add('dragging');
      dropzone.classList.add('show');
      if (selectedUid != null) { selectedUid = null; markSelected(); renderActions(); }
    }
    drag.x = clamp(drag.ox + dx / drag.rect.width * 100, LIMIT.xMin, LIMIT.xMax);
    drag.y = clamp(drag.oy + dy / drag.rect.height * 100, LIMIT.yMin, LIMIT.yMax);
    drag.el.style.left = drag.x + '%';
    drag.el.style.top = drag.y + '%';
    drag.el.style.setProperty('--d', depth(drag.y).toFixed(3));
    const over = overDropzone(e.clientX, e.clientY);
    if (over !== drag.over) {
      drag.over = over;
      dropzone.classList.toggle('hot', over);
      drag.el.classList.toggle('to-store', over);
    }
  }
  function onUp(e) { if (drag && e.pointerId === drag.id) endDrag(true); }
  function onCancel(e) { if (drag && e.pointerId === drag.id) endDrag(false); }
  function onLost(e) { if (drag && e.pointerId === drag.id) endDrag(drag.moved); }
  function cancelDrag() { if (drag) endDrag(false); }

  function endDrag(commit) {
    const d = drag;
    drag = null;
    d.el.removeEventListener('pointermove', onMove);
    d.el.removeEventListener('pointerup', onUp);
    d.el.removeEventListener('pointercancel', onCancel);
    d.el.removeEventListener('lostpointercapture', onLost);
    sceneEl.classList.remove('is-dragging');
    dropzone.classList.remove('show', 'hot');
    d.el.classList.remove('dragging', 'to-store');
    if (!d.moved) {
      if (commit) toggleSelect(d.uid);
      return;
    }
    if (!commit) { renderFurniture(); return; }
    if (d.over) store(d.uid);
    else State.moveFurniture(d.uid, d.x, d.y); // change → refresh
  }
  function overDropzone(x, y) {
    const r = dropzone.getBoundingClientRect();
    return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 12 && y <= r.bottom + 40;
  }

  /* ---------------- 家具操作 ---------------- */
  function store(uid) {
    const f = State.furniture(uid);
    if (!f) return;
    const item = D.furnitureById[f.fid];
    if (selectedUid === uid) selectedUid = null;
    State.storeFurniture(uid);
    UI.toast(`📦 ${item.name} 收進收納箱了`);
  }

  // 家具的座標在底邊中心，碰撞檢查用實際像素，並預留工具列與妖精浮動空間。
  function freeSpot(roomId, item) {
    const rect = stageEl.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    if (!w || !h) return { x: 25, y: 76 };
    function footprint(it, x, y) {
      const size = Math.max(44, w * .24 * (it.scale || 1) * depth(y));
      const cx = x * w / 100, bottom = y * h / 100;
      return { l: cx - size / 2, r: cx + size / 2, t: bottom - size, b: bottom };
    }
    const blocks = State.roomFurniture(roomId).map(f => footprint(D.furnitureById[f.fid], f.x, f.y));
    const fixed = [];
    sceneEl.querySelectorAll('.fairy,.wizard-sprite,.fetch-item,.scene-ui button,.visitor-btn').forEach(el => {
      const b = el.getBoundingClientRect();
      if (!b.width) return;
      // 忽略進房時整個舞台的平移動畫。
      const origin = stageEl.contains(el) ? rect : sceneEl.getBoundingClientRect();
      fixed.push({ l: b.left - origin.left, r: b.right - origin.left, t: b.top - origin.top - 7, b: b.bottom - origin.top + 7 });
    });
    const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r + 6) - Math.max(a.l, b.l - 6)) *
      Math.max(0, Math.min(a.b, b.b + 6) - Math.max(a.t, b.t - 6));
    let best, penalty = Infinity;
    for (let y = 40; y <= 94; y += 2) {
      for (let x = 8; x <= 92; x += 3) {
        const box = footprint(item, x, y);
        if (box.l < 4 || box.r > w - 4 || box.t < 4) continue;
        let score = Math.abs(y - 76) + Math.abs(x - 32) * .15;
        score += Math.max(0, box.b - h + 72) * 60;
        for (const area of fixed) score += overlap(box, area) * 12;
        for (const area of blocks) score += overlap(box, area);
        if (score < penalty) { penalty = score; best = { x, y }; }
      }
    }
    return best || { x: 25, y: 76 };
  }

  /** 從收納箱把家具放進目前房間 */
  function placeFromStorage(uid, x, y) {
    const f = State.furniture(uid);
    if (!f) return false;
    const roomId = State.get().room;
    if (D.roomById[roomId].hub) { UI.toast('🏰 大廳走廊不能擺家具，去別的房間吧！'); return false; }
    const pos = (x == null || y == null) ? freeSpot(roomId, D.furnitureById[f.fid]) : { x, y };
    UI.dismissToast();
    justPlaced = uid;
    selectedUid = uid;
    State.placeFurniture(uid, roomId, pos.x, pos.y);
    checkRoom(roomId);
    return true;
  }

  /** 房間完成判定 → 獎勵彈窗；全部完成 → 結局 */
  async function checkRoom(roomId) {
    if (checking) return;
    const res = State.completeRoom(roomId);
    if (!res) return;
    checking = true;
    try {
      State.save();
      deselect();
      if (sceneEl) sceneEl.classList.add('room-celebrate');
      setTimeout(() => sceneEl && sceneEl.classList.remove('room-celebrate'), 1600);
      await UI.celebrate({
        emoji: '🏆',
        title: `${res.room.name} 布置完成！`,
        text: (() => {
          const fa = (D.fairiesByRoom[roomId] || [])[0];
          return fa ? `${fa.name}：「房間變得好漂亮！這是送給妳的特別禮物～」` : '房間變得好漂亮！';
        })(),
        got: res.reward,
        button: '太棒了！',
      });
      if (PG.Pets) await PG.Pets.afterRoom(res); // 第一次完成房間 → 領養寵物；之後 → 寵物收到新衣服
      if (res.grand && PG.Ending) await PG.Ending.play(res.grand);
    } finally {
      checking = false;
    }
  }

  /* ---------------- 城堡地圖 ---------------- */
  function openMap() {
    const s = UI.sheet({ title: '🗺️ 城堡地圖', cls: 'map-sheet' });
    const grid = h('div', { class: 'map-grid' });
    const cur = State.get().room;
    D.FLOORS.slice().reverse().forEach((fl) => {
      const row = h('div', { class: 'map-floor' }, h('div', { class: 'map-floor-label' }, fl.short));
      D.ROOMS.filter((r) => r.floor === fl.floor).sort((a, b) => a.col - b.col).forEach((r) => {
        const p = State.roomProgress(r.id);
        const alert = (D.fairiesByRoom[r.id] || []).some((f) => State.fairyHasNewTask(f.id));
        row.appendChild(h('button', {
          class: 'map-room' + (r.id === cur ? ' here' : '') + (p.done ? ' done' : ''),
          dataset: { room: r.id },
          onClick: () => { s.close(); goto(r.id, 'fade'); },
        },
        h('span', { class: 'mr-emoji' }, UI.roomIcon(r, 30)),
        h('span', { class: 'mr-name' }, r.name),
        h('span', { class: 'mr-stat' }, p.hub ? '走廊' : p.done ? [UI.uiIcon('✅', 13), ' 完成'] : [UI.uiIcon('🪑', 13), ` ${p.match}/${p.needMatch}`]),
        alert ? h('span', { class: 'mr-alert', title: '有妖精的新任務' }, UI.uiIcon('!', 20, 'ui_alert')) : null,
        r.id === cur ? h('span', { class: 'mr-here' }, UI.uiIcon('📍', 16)) : null));
      });
      grid.appendChild(row);
    });
    UI.append(s.body, [
      grid,
      h('p', { class: 'map-legend' }, UI.uiIcon('📍', 14), ' 妳在這裡　', UI.uiIcon('✅', 14), ` 布置完成（${State.roomsDoneCount()}/${D.PLAY_ROOMS.length}）　`, UI.uiIcon('❗', 14), ' 妖精有新任務'),
    ]);
  }

  PG.Castle = {
    mount, refresh, renderStage, goto, go, neighbors, openMap,
    placeFromStorage, store, select, deselect, checkRoom,
    get roomId() { return renderedRoom; },
    get selected() { return selectedUid; },
    get dragging() { return !!drag; },
  };
})(window);
