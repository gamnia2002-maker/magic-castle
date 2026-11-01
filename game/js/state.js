/* =========================================================
 * state.js — 遊戲狀態、存讀檔、遊戲規則、美術 manifest 載入
 * 不直接操作畫面；畫面透過 PG.bus 監聽事件：
 *   'change'  (reason)   狀態改變
 *   'assets'  (manifest) manifest 載入完成（成功或失敗都會發）
 *   'saved'   ()         寫入 localStorage 完成
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG = root.PG || {};
  const D = PG.DATA;
  const C = D.CONFIG;

  /* ---------------- 事件 ---------------- */
  const handlers = {};
  const bus = PG.bus = {
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return () => bus.off(evt, fn); },
    off(evt, fn) { const a = handlers[evt]; if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
    emit(evt, data) {
      (handlers[evt] || []).slice().forEach((fn) => {
        try { fn(data); } catch (err) { console.error('[bus]', evt, err); }
      });
    },
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

  /* ---------------- 美術資產 manifest ---------------- */
  const Assets = PG.Assets = {
    manifest: null,      // 正規化後的 manifest，或 null（不存在／壞掉）
    baseUrl: null,       // manifest 所在資料夾（路徑相對於它）
    stamp: Date.now(),   // 圖片 cache-busting
    loading: null,
    lastError: null,

    manifestUrl() {
      let override = null;
      try { override = new URLSearchParams(root.location.search).get('manifest'); } catch (e) { /* ignore */ }
      return override || '../assets/manifest.json';
    },

    /** 每次進入標題／主畫面都會呼叫；永遠不會 reject */
    load() {
      if (this.loading) return this.loading;
      const url = new URL(this.manifestUrl(), root.location.href);
      url.searchParams.set('t', String(Date.now()));
      const done = (m, err) => {
        this.manifest = m;
        this.lastError = err || null;
        this.stamp = Date.now();
        this.loading = null;
        bus.emit('assets', m);
        return m;
      };
      if (typeof root.fetch !== 'function') return Promise.resolve(done(null, 'no fetch'));
      this.loading = root.fetch(url.href, { cache: 'no-store' })
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then((json) => {
          this.baseUrl = new URL('.', url.href).href;
          return done(normalizeManifest(json));
        })
        .catch((err) => {
          console.info('[assets] 找不到可用的 manifest，先用 placeholder 顯示：', String(err && err.message || err));
          return done(null, String(err && err.message || err));
        });
      return this.loading;
    },

    resolve(path) {
      if (!path || !this.baseUrl) return null;
      try {
        const u = new URL(path, this.baseUrl);
        u.searchParams.set('v', String(this.stamp));
        return u.href;
      } catch (e) { return null; }
    },

    /**
     * 家具圖片網址或 null（null = 用 emoji）。只在「家具有明確 img 欄位」或
     * 「manifest.furniture 有列出該 id」時才回傳網址，避免對不存在的檔案發出請求（404）。
     * manifest.furniture[id] = "furniture/xxx.png"，或 true（= CONFIG.furnitureImageDir + id + ".png"）。
     * 路徑一律相對於 manifest 所在資料夾（assets/）。
     */
    furniture(id) {
      const item = D.furnitureById[id];
      if (!item || !this.baseUrl) return null;
      let p = item.img || null;
      const mf = this.manifest && this.manifest.furniture;
      if (!p && mf && mf[id]) p = mf[id] === true ? C.furnitureImageDir + id + '.png' : mf[id];
      return p ? this.resolve(p) : null;
    },

    /** emoji 或 icon id → manifest.icons 的 id（沒有對應 → null） */
    iconId(key) {
      const icons = this.manifest && this.manifest.icons;
      if (!icons) return null;
      const id = D.ICON_MAP[key] || key;
      return icons[id] ? id : null;
    },
    icon(id) { return id && this.baseUrl && this.manifest.icons[id] ? this.resolve(this.manifest.icons[id]) : null; },
    /** 首飾圖：category ∈ crown/necklace/earrings/bracelet，style 0–5 */
    jewelry(cat, style) {
      const j = this.manifest && this.manifest.jewelry;
      const p = j && j[`${cat}_${style}`];
      return p && this.baseUrl ? this.resolve(p) : null;
    },

    /** UI 插畫圖示（manifest.ui：id → assets/ui/<id>.png）；沒有 → null（呼叫端退回 emoji） */
    ui(id) {
      const u = id && this.manifest && this.manifest.ui;
      return u && u[id] && this.baseUrl ? this.resolve(u[id]) : null;
    },
    /** 畫在公主圖卡上的首飾（緊裁切 PNG）。耳環用 side 'l' / 'r'。沒有 → null（什麼都不畫） */
    jewelryWorn(cat, style, side) {
      const j = this.manifest && this.manifest.jewelry_worn;
      const p = j && j[side ? `${cat}_${style}_${side}` : `${cat}_${style}`];
      return p && this.baseUrl ? this.resolve(p) : null;
    },

    title() { return this.manifest ? this.resolve(this.manifest.title) : null; },
    wizard() { return this.manifest ? this.resolve(this.manifest.wizard) : null; },
    /** 9 間房對應 manifest.rooms[0..8]；大廳走廊用 manifest.hall（沒有就試 rooms/hall.jpg，404 → placeholder） */
    room(roomId) {
      if (!this.manifest) return null;
      // 大廳只在 manifest 明確列出 hall 時才請求圖片；否則回傳 null → 純 CSS placeholder（避免 404）
      if (roomId === 'hall') return this.manifest.hall ? this.resolve(this.manifest.hall) : null;
      const i = D.PLAY_ROOMS.findIndex((r) => r.id === roomId);
      return i >= 0 ? this.resolve(this.manifest.rooms[i]) : null;
    },
    fairy(fairyId) {
      const i = D.FAIRIES.findIndex((f) => f.id === fairyId);
      return this.manifest && i >= 0 ? this.resolve(this.manifest.fairies[i]) : null;
    },

    /**
     * 公主插畫：依序嘗試
     *  1. 款式指定的 styleId（以及 skirt1 / skirt_1 / style1 等常見命名）
     *  2. 若為預設款式：default / base / normal
     *  3. 依款式順序對應 manifest 中其他的 key（讓不同款式至少換得到不同圖）
     *  4. default / base / normal → 第一張
     */
    heroine(styleInfo, out) {
      const h = this.manifest && this.manifest.heroine;
      if (!h) return null;
      const keys = Object.keys(h);
      if (!keys.length) return null;
      // out（選用）會收到實際選到的 heroine key，給首飾位置表用
      const pick = (k) => { if (out) out.key = k; return h[k] ? this.resolve(h[k]) : null; };
      const defaults = ['default', 'base', 'normal'];
      const cands = (styleInfo && styleInfo.candidates) || [];
      for (const k of cands) { if (h[k]) return pick(k); }
      if (styleInfo && styleInfo.isDefault) {
        for (const k of defaults) { if (h[k]) return pick(k); }
      }
      const others = keys.filter((k) => defaults.indexOf(k.toLowerCase()) < 0);
      if (styleInfo && typeof styleInfo.mainIndex === 'number' && others.length) {
        return pick(others[styleInfo.mainIndex % others.length]);
      }
      for (const k of defaults) { if (h[k]) return pick(k); }
      return pick(keys[0]);
    },
  };

  function normalizeManifest(json) {
    if (!isObj(json)) return null;
    const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const m = {
      heroine: {}, rooms: [], fairies: [], wizard: str(json.wizard), title: str(json.title),
      hall: str(json.hall) || (isObj(json.extra) && str(json.extra.hall)) || (isObj(json.roomsExtra) && str(json.roomsExtra.hall)) || null,
    };
    if (isObj(json.heroine)) {
      Object.keys(json.heroine).forEach((k) => { const v = str(json.heroine[k]); if (v) m.heroine[k] = v; });
    } else if (str(json.heroine)) {
      m.heroine.default = str(json.heroine);
    }
    m.furniture = {};
    if (isObj(json.furniture)) {
      Object.keys(json.furniture).forEach((k) => {
        const v = json.furniture[k];
        if (v === true) m.furniture[k] = true;
        else if (str(v)) m.furniture[k] = str(v);
      });
    }
    ['icons', 'jewelry', 'jewelry_worn', 'ui'].forEach((k) => {
      m[k] = {};
      if (isObj(json[k])) Object.keys(json[k]).forEach((id) => { const v = str(json[k][id]); if (v) m[k][id] = v; });
    });
    if (Array.isArray(json.rooms)) m.rooms = json.rooms.map(str);
    if (Array.isArray(json.fairies)) m.fairies = json.fairies.map(str);
    return m;
  }

  /* ---------------- 狀態 ---------------- */
  let state = null;
  let saveTimer = null;

  function fresh(name) {
    return {
      version: 1,
      name: cleanName(name) || C.defaultName,
      gold: C.startGold,
      magic: 0,
      room: D.ROOMS[0].id,
      introDone: false,
      furniture: [],          // { uid, fid, room: 房間id|null(收納箱), x, y (百分比), flip }
      nextUid: 1,
      roomsDone: {},          // roomId -> 完成時間
      allDone: false,         // 9 間全部完成大獎是否已發放
      endingSeen: false,
      tasks: {},              // taskId -> { done, plays, at }
      fetch: null,            // 取物送物進行中（第 2 階段使用）
      clothes: { owned: C.startClothes.slice(), worn: Object.assign({}, C.startWorn) },
      wizard: { done: {}, lastAt: 0 },
      createdAt: Date.now(),
      savedAt: 0,
    };
  }

  function cleanName(n) {
    if (typeof n !== 'string') return '';
    return n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, C.nameMaxLength);
  }

  /** 讀入的存檔一律經過檢查，壞掉或舊版欄位不會讓遊戲壞掉 */
  function sanitize(raw) {
    const s = fresh(raw && raw.name);
    if (!isObj(raw)) return s;
    s.gold = Math.max(0, Math.floor(num(raw.gold, s.gold)));
    s.magic = clamp(Math.floor(num(raw.magic, 0)), 0, 100);
    if (D.roomById[raw.room]) s.room = raw.room;
    s.introDone = !!raw.introDone;
    s.allDone = !!raw.allDone;
    s.endingSeen = !!raw.endingSeen;
    s.createdAt = num(raw.createdAt, s.createdAt);
    s.savedAt = num(raw.savedAt, 0);

    const seen = {};
    let maxUid = 0;
    if (Array.isArray(raw.furniture)) {
      raw.furniture.forEach((f) => {
        if (!isObj(f) || !D.furnitureById[f.fid]) return;
        let uid = Math.floor(num(f.uid, 0));
        if (uid <= 0 || seen[uid]) return;
        seen[uid] = true;
        maxUid = Math.max(maxUid, uid);
        s.furniture.push({
          uid, fid: f.fid,
          room: D.roomById[f.room] && !D.roomById[f.room].hub ? f.room : null,
          x: clamp(num(f.x, 50), 0, 100),
          y: clamp(num(f.y, 70), 0, 100),
          flip: !!f.flip,
        });
      });
    }
    s.nextUid = Math.max(maxUid + 1, Math.floor(num(raw.nextUid, 1)));

    if (isObj(raw.roomsDone)) {
      Object.keys(raw.roomsDone).forEach((k) => { if (D.roomById[k] && !D.roomById[k].hub) s.roomsDone[k] = num(raw.roomsDone[k], Date.now()); });
    }
    if (isObj(raw.tasks)) {
      Object.keys(raw.tasks).forEach((k) => {
        const t = raw.tasks[k];
        if (D.taskById[k] && isObj(t)) s.tasks[k] = { done: !!t.done, plays: Math.floor(num(t.plays, 0)), at: num(t.at, 0) };
      });
    }
    if (isObj(raw.fetch) && D.taskById[raw.fetch.taskId]) s.fetch = Object.assign({}, raw.fetch);

    if (isObj(raw.clothes)) {
      const owned = Array.isArray(raw.clothes.owned) ? raw.clothes.owned.filter((id) => D.clothingById[id]) : [];
      s.clothes.owned = Array.from(new Set(C.startClothes.concat(owned)));
      const worn = isObj(raw.clothes.worn) ? raw.clothes.worn : {};
      D.CLOTHING.slots.forEach((slot) => {
        const id = worn[slot.id];
        const item = D.clothingById[id];
        if (item && item.slot === slot.id && s.clothes.owned.indexOf(id) >= 0) s.clothes.worn[slot.id] = id;
        else if (id === null && !slot.required) s.clothes.worn[slot.id] = null;
      });
    }
    if (isObj(raw.wizard)) {
      if (isObj(raw.wizard.done)) {
        Object.keys(raw.wizard.done).forEach((k) => { if (D.WIZARD.events.some((e) => e.id === k)) s.wizard.done[k] = raw.wizard.done[k]; });
      }
      s.wizard.lastAt = num(raw.wizard.lastAt, 0);
    }
    return s;
  }

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  const State = PG.State = {
    get() { return state; },
    has() { return !!state; },

    /** 新遊戲（不會自動存檔，呼叫端決定何時 save） */
    newGame(name) {
      state = fresh(name);
      changed('new');
      return state;
    },

    /** 取代整個狀態或合併部分欄位（除錯用），都會經過 sanitize */
    replace(next) {
      state = sanitize(next);
      changed('replace');
      return state;
    },
    patch(partial) {
      const merged = Object.assign({}, JSON.parse(JSON.stringify(state || fresh())), partial || {});
      return State.replace(merged);
    },

    /* ----- 存檔 ----- */
    hasSave() {
      const st = storage();
      try { return !!(st && st.getItem(C.saveKey)); } catch (e) { return false; }
    },
    peekSave() {
      const st = storage();
      try {
        const raw = st && st.getItem(C.saveKey);
        return raw ? sanitize(JSON.parse(raw)) : null;
      } catch (e) { return null; }
    },
    load() {
      const s = State.peekSave();
      if (!s) return false;
      state = s;
      changed('load');
      return true;
    },
    save() {
      clearTimeout(saveTimer); saveTimer = null;
      if (!state) return false;
      const st = storage();
      if (!st) return false;
      try {
        state.savedAt = Date.now();
        st.setItem(C.saveKey, JSON.stringify(state));
        bus.emit('saved');
        return true;
      } catch (e) {
        console.warn('[save] 存檔失敗', e);
        return false;
      }
    },
    scheduleSave() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(State.save, 400);
    },
    flush() { if (saveTimer) State.save(); },
    clearSave() {
      clearTimeout(saveTimer); saveTimer = null;
      const st = storage();
      try { if (st) st.removeItem(C.saveKey); } catch (e) { /* ignore */ }
    },
    /** 重新開始：清除存檔並建立新狀態 */
    reset(name) {
      State.clearSave();
      state = fresh(name);
      changed('reset');
      return state;
    },

    /* ----- 基本 ----- */
    setName(name) { const n = cleanName(name); if (n) { state.name = n; changed('name'); } return state.name; },
    princessName(s) {
      const n = (s || state || {}).name || C.defaultName;
      return /公主$/.test(n) ? n : n + '公主';
    },
    setIntroDone() { state.introDone = true; changed('intro'); },
    setRoom(roomId) {
      if (!D.roomById[roomId] || state.room === roomId) return false;
      state.room = roomId;
      changed('room');
      return true;
    },
    addGold(n) {
      state.gold = Math.max(0, Math.floor(state.gold + num(n, 0)));
      changed('gold');
      return state.gold;
    },
    spendGold(n) {
      if (state.gold < n) return false;
      state.gold -= n;
      changed('gold');
      return true;
    },
    addMagic(n) { state.magic = clamp(state.magic + num(n, 0), 0, 100); changed('magic'); return state.magic; },

    /* ----- 四條狀態 ----- */
    stats(s) {
      s = s || state;
      let charm = C.baseCharm;
      Object.keys(s.clothes.worn).forEach((slot) => {
        const it = D.clothingById[s.clothes.worn[slot]];
        if (it) charm += it.charm;
      });
      const placed = s.furniture.filter((f) => f.room && State.suits(f.fid, f.room)).length;
      const done = Object.keys(s.roomsDone).length;
      const decor = done * 6 + Math.min(placed, 54) / 54 * 46;
      return {
        charm: clamp(Math.round(charm), 0, 100),
        decor: clamp(Math.round(decor), 0, 100),
        magic: clamp(Math.round(s.magic), 0, 100),
        wardrobe: clamp(Math.round(s.clothes.owned.length / D.CLOTHING.items.length * 100), 0, 100),
      };
    },

    /* ----- 家具 ----- */
    furniture(uid) { return state.furniture.find((f) => f.uid === uid) || null; },
    roomFurniture(roomId) { return state.furniture.filter((f) => f.room === roomId); },
    storage() { return state.furniture.filter((f) => !f.room); },
    /** 收納箱內依家具種類分組：[{ fid, item, uids:[...] }] */
    storageGroups() {
      const map = {};
      const order = [];
      State.storage().forEach((f) => {
        if (!map[f.fid]) { map[f.fid] = { fid: f.fid, item: D.furnitureById[f.fid], uids: [] }; order.push(f.fid); }
        map[f.fid].uids.push(f.uid);
      });
      return order.map((k) => map[k]);
    },
    ownedCount(fid) { return state.furniture.filter((f) => f.fid === fid).length; },
    buyFurniture(fid) {
      const item = D.furnitureById[fid];
      if (!item) return { ok: false, reason: 'unknown' };
      if (State.ownedCount(fid) > 0) return { ok: false, reason: 'owned' };
      if (state.gold < item.price) return { ok: false, reason: 'gold' };
      state.gold -= item.price;
      const f = { uid: state.nextUid++, fid, room: null, x: 50, y: 70, flip: false };
      state.furniture.push(f);
      changed('buy');
      return { ok: true, furniture: f };
    },
    placeFurniture(uid, roomId, x, y) {
      const f = State.furniture(uid);
      if (!f || !D.roomById[roomId] || D.roomById[roomId].hub) return null; // 大廳不能擺家具
      f.room = roomId;
      f.x = clamp(num(x, 50), 0, 100);
      f.y = clamp(num(y, 70), 0, 100);
      changed('place');
      return f;
    },
    moveFurniture(uid, x, y) {
      const f = State.furniture(uid);
      if (!f) return null;
      f.x = clamp(num(x, f.x), 0, 100);
      f.y = clamp(num(y, f.y), 0, 100);
      changed('move');
      return f;
    },
    storeFurniture(uid) {
      const f = State.furniture(uid);
      if (!f) return null;
      f.room = null;
      changed('store');
      return f;
    },
    flipFurniture(uid) {
      const f = State.furniture(uid);
      if (!f) return null;
      f.flip = !f.flip;
      changed('flip');
      return f;
    },

    /* ----- 房間完成 ----- */
    suits(fid, roomId) {
      const item = D.furnitureById[fid];
      const room = D.roomById[roomId];
      return !!(item && room && item.rooms.indexOf(room.type) >= 0);
    },
    roomProgress(roomId) {
      const room = D.roomById[roomId];
      if (!room || room.hub) return { total: 0, match: 0, needTotal: 0, needMatch: 0, ready: false, done: false, hub: true };
      const items = State.roomFurniture(roomId);
      // 該房 6 件專屬家具各擺一件才算（不重複計算）
      const match = new Set(items.filter((f) => State.suits(f.fid, roomId)).map((f) => f.fid)).size;
      const ready = match >= room.need.match;
      return { total: items.length, match, needTotal: room.need.total, needMatch: room.need.match, ready, done: !!state.roomsDone[roomId] };
    },
    roomsDoneCount() { return Object.keys(state.roomsDone).length; },
    /**
     * 若房間達成條件且尚未完成 → 標記完成並發獎勵。
     * 回傳 { room, reward, grand } 或 null。force=true 時不檢查條件（除錯用）。
     */
    completeRoom(roomId, force) {
      const room = D.roomById[roomId];
      if (!room || room.hub || state.roomsDone[roomId]) return null;
      if (!force && !State.roomProgress(roomId).ready) return null;
      state.roomsDone[roomId] = Date.now();
      const reward = applyReward(room.reward);
      let grand = null;
      if (!state.allDone && State.roomsDoneCount() >= D.PLAY_ROOMS.length) {
        state.allDone = true;
        grand = applyReward(C.grandReward);
      }
      changed('room-complete');
      return { room, reward, grand };
    },

    /* ----- 任務 ----- */
    taskStatus(taskId) {
      const t = D.taskById[taskId];
      if (!t) return 'unknown';
      if (state.tasks[taskId] && state.tasks[taskId].done) return 'done';
      if (t.requires && !(state.tasks[t.requires] && state.tasks[t.requires].done)) return 'locked';
      return 'available';
    },
    tasksDoneCount() { return Object.keys(state.tasks).filter((k) => state.tasks[k].done).length; },
    /** 妖精是否有可以接的新任務（頭上顯示「!」） */
    fairyHasNewTask(fairyId) {
      return (D.tasksByFairy[fairyId] || []).some((t) => State.taskStatus(t.id) === 'available');
    },
    /** 完成任務並發獎勵；第一次給任務獎勵，之後再玩給 replayGold */
    completeTask(taskId) {
      const t = D.taskById[taskId];
      if (!t) return null;
      const rec = state.tasks[taskId] || { done: false, plays: 0, at: 0 };
      const first = !rec.done;
      rec.done = true;
      rec.plays += 1;
      rec.at = Date.now();
      state.tasks[taskId] = rec;
      if (state.fetch && state.fetch.taskId === taskId) state.fetch = null;
      const reward = applyReward(first ? { gold: t.reward, magic: C.taskMagic } : { gold: C.replayGold });
      changed('task');
      return { task: t, first, reward };
    },

    /* ----- 衣物 ----- */
    owns(itemId) { return state.clothes.owned.indexOf(itemId) >= 0; },
    giveClothing(itemId) {
      if (!D.clothingById[itemId] || State.owns(itemId)) return false;
      state.clothes.owned.push(itemId);
      changed('clothing');
      return true;
    },
    buyClothing(itemId) {
      const it = D.clothingById[itemId];
      if (!it) return { ok: false, reason: 'unknown' };
      if (State.owns(itemId)) return { ok: false, reason: 'owned' };
      if (state.gold < it.price) return { ok: false, reason: 'gold' };
      state.gold -= it.price;
      state.clothes.owned.push(itemId);
      changed('clothing');
      return { ok: true };
    },
    wear(itemId) {
      const it = D.clothingById[itemId];
      if (!it || !State.owns(itemId)) return false;
      state.clothes.worn[it.slot] = itemId;
      changed('wear');
      return true;
    },
    takeOff(slotId) {
      const slot = D.CLOTHING.slots.find((s) => s.id === slotId);
      if (!slot || slot.required) return false;
      state.clothes.worn[slotId] = null;
      changed('wear');
      return true;
    },
    wornItems(worn) {
      worn = worn || state.clothes.worn;
      return D.CLOTHING.slots.map((s) => D.clothingById[worn[s.id]]).filter(Boolean);
    },
    /** 給畫面用：主服裝 → heroine 插畫的查詢資訊與顏色濾鏡（worn 可傳入試穿用的組合） */
    heroineLook(worn) {
      const auto = !worn; // 沒指定試穿組合 = 主畫面圖卡
      worn = worn || state.clothes.worn;
      const bottom = D.clothingById[worn.bottom] || D.clothingById[C.startWorn.bottom];
      // 穿著紗衣時改用紗衣（veil）圖卡
      const main = D.clothingById[worn.gauze] || bottom;
      const cat = D.categoryById[main.cat];
      const style = cat.styles[main.style];
      const n = main.style + 1;
      if (auto && state.room === C.sleepRoom) {
        // 在公主的房間自動穿睡衣（只換圖卡，不改穿著）
        return { item: main, label: '睡衣', candidates: ['sleepwear'], isDefault: false, mainIndex: 0, filter: bottom.filter };
      }
      return {
        item: main,
        candidates: [style.heroine, `${cat.id}${n}`, `${cat.id}_${n}`, `${cat.id}-${n}`, `style${style.mainIndex + 1}`],
        isDefault: !!style.isDefault,
        mainIndex: style.mainIndex,
        filter: main.filter,
      };
    },

    /* ----- 巫師（第 3 階段使用） ----- */
    wizardPending() {
      const done = state.wizard.done;
      const t = State.tasksDoneCount();
      const r = State.roomsDoneCount();
      return D.WIZARD.events.find((e) => !done[e.id] &&
        (e.when.tasksDone == null || t >= e.when.tasksDone) &&
        (e.when.roomsDone == null || r >= e.when.roomsDone)) || null;
    },
    wizardDone(eventId, rewardIt) {
      const e = D.WIZARD.events.find((x) => x.id === eventId);
      if (!e || state.wizard.done[eventId]) return null;
      state.wizard.done[eventId] = Date.now();
      const reward = rewardIt === false ? null : applyReward(e.reward);
      changed('wizard');
      return { event: e, reward };
    },

    applyReward(r) { const out = applyReward(r); changed('reward'); return out; },
  };

  /** 發獎勵（不觸發 changed，由呼叫端觸發）。回傳實際獲得的內容 */
  function applyReward(r) {
    const got = { gold: 0, magic: 0, clothing: [] };
    if (!r) return got;
    if (r.gold) { state.gold += r.gold; got.gold = r.gold; }
    if (r.magic) {
      const before = state.magic;
      state.magic = clamp(state.magic + r.magic, 0, 100);
      got.magic = state.magic - before;
    }
    const cl = r.clothing ? [].concat(r.clothing) : [];
    cl.forEach((id) => {
      if (D.clothingById[id] && state.clothes.owned.indexOf(id) < 0) {
        state.clothes.owned.push(id);
        got.clothing.push(id);
      }
    });
    return got;
  }

  function changed(reason) {
    if (state && reason !== 'new' && reason !== 'reset') State.scheduleSave();
    bus.emit('change', reason);
  }

  // 離開頁面前把排程中的存檔寫掉
  if (root.addEventListener) {
    root.addEventListener('pagehide', () => State.flush());
    if (root.document) {
      root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') State.flush(); });
    }
  }

  PG.util = { clamp, isObj, num, cleanName, sanitize, fresh };
})(typeof window !== 'undefined' ? window : globalThis);
