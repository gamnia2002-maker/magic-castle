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
    stamp: C.version,   // 一般遊玩沿用同一版的圖片快取
    loading: null,
    lastError: null,

    manifestUrl() {
      let override = null;
      try { override = new URLSearchParams(root.location.search).get('manifest'); } catch (e) { /* ignore */ }
      return override || '../assets/manifest.json';
    },

    /** 每次進入標題／主畫面都會呼叫；永遠不會 reject */
    load(force = false) {
      if (this.manifest && !force) return Promise.resolve(this.manifest);
      if (this.loading) return this.loading;
      const url = new URL(this.manifestUrl(), root.location.href);
      url.searchParams.set('t', String(Date.now()));
      const done = (m, err) => {
        this.manifest = m;
        this.lastError = err || null;
        if (force) this.stamp = Date.now();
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

    /**
     * 寵物圖（v1.8）：look = 'base' 或衣服 id。manifest.pets 有列就用列出的路徑（扁平 "pom_base" 或巢狀 pets.pom.base 都接受），
     * 沒列就用規格的固定路徑 pets/<物種>_<look>.png；載入失敗由呼叫端退回本體圖／emoji。
     */
    pet(sp, look) {
      if (!this.baseUrl) return null;
      const key = `${sp}_${look}`;
      const p = this.manifest && this.manifest.pets;
      let path = null;
      if (p) {
        if (typeof p[key] === 'string') path = p[key];
        else if (isObj(p[sp]) && typeof p[sp][look] === 'string') path = p[sp][look];
      }
      return this.resolve(path || `pets/${key}.png`);
    },
    /** 來訪公主全身大立繪（v1.8b，768x1024，腳在底邊）：manifest.visitorsFull 有列就用，否則 visitors/<id>_full.png；失敗時呼叫端退回縮圖 */
    visitorFull(id) {
      if (!this.baseUrl) return null;
      const p = this.manifest && this.manifest.visitorsFull;
      const path = p && typeof p[id] === 'string' ? p[id] : `visitors/${id}_full.png`;
      return this.resolve(path);
    },
    /** 來訪公主圖（縮圖，512x512 頭到上半身）：visitors/visitor_N.png */
    visitor(id) {
      if (!this.baseUrl) return null;
      const p = this.manifest && this.manifest.visitors;
      const path = p && typeof p[id] === 'string' ? p[id] : `visitors/${id}.png`;
      return this.resolve(path);
    },

    /* Round 4 圖片（都回傳 url 或 null；null → 呼叫端用 emoji／placeholder） */
    royal(kind) { return this.resolve(this.manifest && this.manifest.royal[kind]); },
    setCard(id) { const p = this.manifest && this.manifest.sets.cards[id]; return p && this.baseUrl ? this.resolve(p) : null; },
    setSil(id) { const p = this.manifest && this.manifest.sets.silhouettes[id]; return p && this.baseUrl ? this.resolve(p) : null; },
    ballBg() { const p = this.manifest && this.manifest.sets.ball_bg; return p && this.baseUrl ? this.resolve(p) : null; },
    setui(id) { const p = this.manifest && this.manifest.setui[id]; return p && this.baseUrl ? this.resolve(p) : null; },
    keepsake(id) { const p = this.manifest && this.manifest.keepsake[id]; return p && this.baseUrl ? this.resolve(p) : null; },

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
    m.pets = isObj(json.pets) ? json.pets : {};
    m.visitors = isObj(json.visitors) ? json.visitors : {};
    m.visitorsFull = isObj(json.visitorsFull) ? json.visitorsFull : {};
    m.sets = { cards: {}, silhouettes: {}, ball_bg: null };
    if (isObj(json.sets)) {
      ['cards', 'silhouettes'].forEach((k) => {
        if (isObj(json.sets[k])) Object.keys(json.sets[k]).forEach((id) => { const v = str(json.sets[k][id]); if (v) m.sets[k][id] = v; });
      });
      m.sets.ball_bg = str(json.sets.ball_bg);
    }
    ['icons', 'jewelry', 'jewelry_worn', 'ui', 'setui', 'keepsake', 'royal'].forEach((k) => {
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
  // 比對讀入時的完整字串，避免兩次存檔落在同一毫秒、或手機時間改變。
  let baseline = null;
  let dirty = false;
  let saveIssue = null;

  function freshSets() {
    return {
      owned: [], tickets: 0, completions: 0, pityMisses: 0, draws: 0,
      keepsakes: {}, seriesClaimed: Object.keys(D.SERIES).reduce((m, k) => { m[k] = false; return m; }, {}),
      ballsAttended: 0, ballBest: 0, ballStars: {}, ballLast: null,
    };
  }

  function freshPet() { return { species: null, clothes: [], wornClothes: null, mysteryOwned: [], adoptOffered: false, adoptedAt: 0 }; }
  function freshVisitor() { return { pending: null, cooldownUntil: 0, wins: 0, losses: 0, played: 0 }; }

  /** 寵物資料：未知物種 → null；衣服 id 只留已知的並去重；穿著的必須是擁有的，否則 null */
  function sanitizePet(r) {
    const out = freshPet();
    if (!isObj(r)) return out;
    if (D.petSpeciesById[r.species]) out.species = r.species;
    const ids = (arr, table) => (Array.isArray(arr) ? Array.from(new Set(arr.filter((x) => typeof x === 'string' && table[x]))) : []);
    out.clothes = ids(r.clothes, D.petClothById);
    out.mysteryOwned = ids(r.mysteryOwned, D.petMysteryById);
    if (typeof r.wornClothes === 'string' && (out.clothes.indexOf(r.wornClothes) >= 0 || out.mysteryOwned.indexOf(r.wornClothes) >= 0)) out.wornClothes = r.wornClothes;
    out.adoptOffered = !!r.adoptOffered;
    out.adoptedAt = Math.max(0, num(r.adoptedAt, 0));
    return out;
  }

  // 每個存檔分開記錄題目、已試過的答案與領獎進度。
  function sanitizeRoyal(raw) {
    const r = isObj(raw) ? raw : {};
    const kinds = ['math', 'nature'];
    const out = {
      nextAt: Math.max(0, num(r.nextAt, 0)), last: kinds.includes(r.last) ? r.last : '',
      correct: Math.max(0, Math.floor(num(r.correct, 0))), pending: null,
      seen: { math: [], nature: [] },
    };
    if (!PG.RoyalBank) return out;
    for (const kind of kinds) {
      const valid = n => Number.isInteger(n) && n >= 0 && n < PG.RoyalBank[kind].length;
      if (r.seen && Array.isArray(r.seen[kind])) out.seen[kind] = [...new Set(r.seen[kind].filter(valid))];
      const p = r.pending;
      if (p && p.kind === kind && valid(p.index) && Array.isArray(p.order) &&
          p.order.length === 3 && [0, 1, 2].every(n => p.order.includes(n))) {
        out.pending = { kind, index: p.index, order: p.order.slice(), expires: Math.max(0, num(p.expires, 0)),
          tried: [1, 2].filter(n => Array.isArray(p.tried) && p.tried.includes(n)) };
      }
    }
    return out;
  }

  const pickOne = list => list[Math.floor(Math.random() * list.length)];
  const royalSet = () => D.QUIZ_SETS.find(s => !State.setOwned(s.id))?.id;

  /** 來訪公主資料：pending 必須是已知的 visitor id；數字欄位非負整數 */
  function sanitizeVisitor(r) {
    const out = freshVisitor();
    if (!isObj(r)) return out;
    if (isObj(r.pending) && D.visitorById[r.pending.id]) {
      out.pending = { id: r.pending.id, room: D.roomById[r.pending.room] ? r.pending.room : null, at: Math.max(0, num(r.pending.at, 0)) };
    }
    out.cooldownUntil = Math.max(0, num(r.cooldownUntil, 0));
    ['wins', 'losses', 'played'].forEach((k) => { out[k] = Math.max(0, Math.floor(num(r[k], 0))); });
    return out;
  }

  function fresh(name) {
    return {
      version: 2,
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
      letters: [],
      compact: false,
      tasks: {},              // taskId -> { done, plays, at }
      fetch: null,            // 取物送物進行中（第 2 階段使用）
      clothes: { owned: C.startClothes.slice(), worn: Object.assign({}, C.startWorn, { set: null }) },
      sets: freshSets(),
      english: { recent: [], played: 0, correctTotal: 0, goldTotal: 0 }, // Round 5：英語小測驗統計與最近出過的題目
      englishDaily: { date: '', earned: 0 },  // 英語小測驗每日金幣上限（台北日期；跨日自動歸零）
      pet: freshPet(),                         // v1.8：寵物
      royal: sanitizeRoyal(),
      visitor: freshVisitor(),                 // v1.8：來訪公主（第二階段使用）
      cooldown: {},           // Round 5：小遊戲冷卻 { "task:<id>" | "eng:<roomId>": { plays, lockUntil(epoch ms) } }
      wizard: { done: {}, lastAt: 0 },
      createdAt: Date.now(),
      savedAt: 0,
    };
  }

  function cleanName(n) {
    if (typeof n !== 'string') return '';
    return n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, C.nameMaxLength);
  }

  /** 套裝／抽獎／舞會資料：缺少或壞掉的欄位一律補預設；舊存檔（沒有 sets）依已完成任務數遷移 */
  function sanitizeSets(r, s) {
    const SC = D.SETS_CONFIG;
    const base = freshSets();
    if (!isObj(r)) {
      const done = Object.keys(s.tasks).filter((k) => s.tasks[k].done).length;
      base.completions = done;
      base.tickets = Math.floor(done / SC.ticketEvery);
      return base;
    }
    const int = (v) => Math.max(0, Math.floor(num(v, 0)));
    if (Array.isArray(r.owned)) base.owned = Array.from(new Set(r.owned.filter((id) => D.setById[id])));
    base.tickets = int(r.tickets);
    base.completions = int(r.completions);
    base.pityMisses = clamp(int(r.pityMisses), 0, SC.pity - 1);
    base.draws = int(r.draws);
    if (isObj(r.keepsakes)) {
      Object.keys(r.keepsakes).forEach((k) => { const n = int(r.keepsakes[k]); if (D.keepsakeById[k] && n > 0) base.keepsakes[k] = n; });
    }
    if (isObj(r.seriesClaimed)) Object.keys(base.seriesClaimed).forEach((k) => { base.seriesClaimed[k] = !!r.seriesClaimed[k]; });
    base.ballsAttended = int(r.ballsAttended);
    base.ballBest = clamp(int(r.ballBest), 0, 100);
    if (isObj(r.ballStars)) Object.keys(r.ballStars).forEach((k) => { if (D.setById[k] && r.ballStars[k]) base.ballStars[k] = true; });
    base.ballLast = isObj(r.ballLast) ? r.ballLast : null;
    return base;
  }

  /** 英語小測驗資料：缺漏或壞掉 → 預設 */
  function sanitizeEnglish(r) {
    const out = { recent: [], played: 0, correctTotal: 0, goldTotal: 0 };
    if (!isObj(r)) return out;
    if (Array.isArray(r.recent)) out.recent = r.recent.filter((x) => typeof x === 'string').slice(-15);
    ['played', 'correctTotal', 'goldTotal'].forEach((k) => { out[k] = Math.max(0, Math.floor(num(r[k], 0))); });
    return out;
  }

  /** 英語每日金幣：日期必須是 YYYY-MM-DD，earned 必須是有限數字，否則回預設 */
  function sanitizeEnglishDaily(r) {
    const out = { date: '', earned: 0 };
    if (!isObj(r)) return out;
    if (typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) out.date = r.date;
    out.earned = Math.max(0, Math.floor(num(r.earned, 0)));
    return out;
  }

  /** 冷卻資料：只保留格式正確的 key；舊存檔沒有 cooldown → 空物件 */
  function sanitizeCooldown(r) {
    const out = {};
    if (!isObj(r)) return out;
    Object.keys(r).forEach((k) => {
      if (!/^(task|eng):/.test(k) || !isObj(r[k])) return;
      out[k] = { plays: clamp(Math.floor(num(r[k].plays, 0)), 0, 99), lockUntil: Math.max(0, num(r[k].lockUntil, 0)) };
    });
    return out;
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
    s.compact = raw.compact === true;
    if (Array.isArray(raw.letters)) s.letters = D.PLAY_ROOMS.map(r => r.id).filter(id => raw.letters.includes(id));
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
    if (isObj(raw.fetch) && D.taskById[raw.fetch.taskId]?.type === 'fetch') {
      const task = D.taskById[raw.fetch.taskId];
      s.fetch = { taskId: task.id, stage: task.params.findIn && raw.fetch.stage === 'find' ? 'find' : 'deliver' };
    }
    s.sets = sanitizeSets(raw.sets, s);
    s.cooldown = sanitizeCooldown(raw.cooldown);
    s.english = sanitizeEnglish(raw.english);
    s.englishDaily = sanitizeEnglishDaily(raw.englishDaily);
    s.pet = sanitizePet(raw.pet);
    s.royal = sanitizeRoyal(raw.royal);
    s.visitor = sanitizeVisitor(raw.visitor);

    // 套裝不能賣掉。只從能證明曾擁有的紀錄補回，不重發金幣或系列獎品。
    const earned = new Set(s.sets.owned);
    Object.keys(s.sets.ballStars).forEach(id => earned.add(id));
    for (const series of Object.values(D.SERIES)) {
      if (s.sets.seriesClaimed[series.id]) series.sets.forEach(id => earned.add(id));
    }
    // v1.10 開始每三題依序取得前四套。三套新衣上線前的答題數不能當作新衣證明。
    D.SERIES.F.sets.slice(0, Math.floor(s.royal.correct / 3)).forEach(id => earned.add(id));
    for (const id of [raw.clothes?.worn?.set, s.sets.ballLast?.set]) {
      if (typeof id === 'string' && Object.hasOwn(D.setById, id)) earned.add(id);
    }
    s.sets.owned = Array.from(earned);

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
      if (typeof worn.set === 'string' && s.sets.owned.indexOf(worn.set) >= 0) s.clothes.worn.set = worn.set;
    }
    // 擁有的套裝一定要有它的 4 件配套首飾
    s.sets.owned.forEach((id) => D.setById[id].pieces.forEach((p) => {
      if (D.clothingById[p] && s.clothes.owned.indexOf(p) < 0) s.clothes.owned.push(p);
    }));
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

  // 每個分頁各自固定使用開啟時的存檔，避免另一個分頁切換公主後寫錯位置。
  const slots = [1, 2, 3];
  const lastSlot = C.saveKey + '.active';
  let slot = 1;
  try {
    const remembered = Number(storage().getItem(lastSlot));
    if (slots.includes(remembered)) slot = remembered;
  } catch (_) { /* 無法存檔時保留試玩功能 */ }
  const keyFor = n => n === 1 ? C.saveKey : C.saveKey + '.' + n;

  const collectionKey = n => keyFor(n) + '.collection';

  // 舊版分頁仍可能回寫整份舊存檔。額外保留同一格、同一次開局的已解鎖清單。
  function rememberCollection(st, s) {
    if (!s.sets.owned.length) return;
    try {
      const data = JSON.stringify({ createdAt: s.createdAt, name: s.name, owned: s.sets.owned });
      if (st.getItem(collectionKey(slot)) !== data) st.setItem(collectionKey(slot), data);
    } catch (_) { /* 額外清單不能影響主存檔 */ }
  }

  function readSlot(n) {
    try {
      const st = storage();
      const raw = st && st.getItem(keyFor(n));
      const parsed = raw && JSON.parse(raw);
      if (!isObj(parsed)) return null;
      try {
        const record = JSON.parse(st.getItem(collectionKey(n)));
        if (record && record.createdAt === parsed.createdAt && record.name === parsed.name &&
            Array.isArray(record.owned) && isObj(parsed.sets)) {
          const owned = Array.isArray(parsed.sets.owned) ? parsed.sets.owned : [];
          parsed.sets.owned = owned.concat(record.owned.filter(id => typeof id === 'string' && Object.hasOwn(D.setById, id)));
        }
      } catch (_) { /* 清單損壞仍讀取主存檔 */ }
      return { raw, data: sanitize(parsed) };
    } catch (_) { return null; }
  }

  function failSave(reason) {
    saveIssue = reason;
    bus.emit('save-error', reason);
    return false;
  }

  function cancelPending() {
    clearTimeout(saveTimer);
    saveTimer = null;
    dirty = false;
    saveIssue = null;
  }

  const State = PG.State = {
    slot, slots,
    switchSlot(n) {
      if (!slots.includes(n)) return false;
      if (dirty && !State.save()) return false;
      try { storage().setItem(lastSlot, String(n)); return true; }
      catch (_) { return false; }
    },
    restoreEmpty(n, data) {
      if (!slots.includes(n) || !isObj(data) || data.version !== 2 || !cleanName(data.name)
          || !Array.isArray(data.furniture) || !isObj(data.clothes) || !isObj(data.tasks)
          || !Number.isFinite(data.gold) || !D.ROOMS.some(r => r.id === data.room)) return false;
      try {
        const st = storage();
        if (st.getItem(keyFor(n)) !== null) return false;
        st.setItem(keyFor(n), JSON.stringify(sanitize(data)));
        return true;
      } catch (_) { return false; }
    },
    toggleCompact() { state.compact = !state.compact; changed('compact'); },
    claimLetter(roomId) {
      const entry = PG.Letters.entries.find(e => e.room === roomId);
      if (!entry || PG.Letters.status(entry) !== 'ready') return null;
      state.letters.push(roomId);
      const got = applyReward({ gold: PG.Letters.reward });
      changed('letter');
      return got;
    },
    get() { return state; },
    has() { return !!state; },

    /** 新遊戲（不會自動存檔，呼叫端決定何時 save） */
    newGame(name, restart = false) {
      cancelPending();
      // 只有設定中明確選擇重新開始，才允許取代目前已讀入的那一份。
      if (!restart) baseline = null;
      const previous = state;
      state = fresh(name);
      if (previous && state.createdAt === previous.createdAt) state.createdAt++;
      dirty = true;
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
    hasSave(n = slot) {
      const st = storage();
      try { return !!(st && st.getItem(keyFor(n))); } catch (e) { return false; }
    },
    peekSave(n = slot) { return readSlot(n)?.data || null; },
    load() {
      const entry = readSlot(slot);
      if (!entry) return false;
      cancelPending();
      state = entry.data;
      baseline = entry.raw;
      rememberCollection(storage(), state);
      bus.emit('change', 'load');
      return true;
    },
    saveIssue() { return saveIssue; },
    checkCurrent() {
      if (!state) return true;
      try {
        const st = storage();
        if (!st) return failSave('storage');
        if (st.getItem(keyFor(slot)) !== baseline) return failSave('conflict');
        return true;
      } catch (_) { return failSave('storage'); }
    },
    save() {
      clearTimeout(saveTimer); saveTimer = null;
      if (!state) return false;
      dirty = true;
      try {
        const st = storage();
        const savedAt = Date.now();
        const raw = JSON.stringify({ ...state, savedAt });
        if (!State.checkCurrent()) return false;
        st.setItem(keyFor(slot), raw);
        baseline = raw;
        state.savedAt = savedAt;
        dirty = false;
        saveIssue = null;
        rememberCollection(st, state);
        bus.emit('saved');
        return true;
      } catch (_) { return failSave('storage'); }
    },
    scheduleSave() {
      dirty = true;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(State.save, 400);
    },
    flush() { if (dirty) State.save(); },
    clearSave() {
      cancelPending();
      baseline = null;
      const st = storage();
      try {
        st.removeItem(keyFor(slot));
        st.removeItem(collectionKey(slot));
      } catch (_) { /* ignore */ }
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
      if (s.clothes.worn.set && D.setById[s.clothes.worn.set]) charm += D.SETS_CONFIG.charm; // 穿套裝 +20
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
      return !!(item && room && item.shop !== false && item.rooms.indexOf(room.type) >= 0); // 獎勵裝飾不算「專屬 6 件」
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
      const hadPet = !!state.pet.species;
      state.roomsDone[roomId] = Date.now();
      const reward = applyReward(room.reward);
      let grand = null;
      if (!state.allDone && State.roomsDoneCount() >= D.PLAY_ROOMS.length) {
        state.allDone = true;
        grand = applyReward(C.grandReward);
      }
      const res = { room, reward, grand };
      if (!hadPet) { state.pet.adoptOffered = true; res.adopt = true; }   // 第一次完成房間：邀請領養寵物
      else res.petGift = State.petGiftRoom();                              // 已有寵物：送一件日常衣服（全收集了就給金幣）
      changed('room-complete');
      return res;
    },

    /* ----- v1.8：寵物 ----- */
    pet() { return state.pet; },
    /** 領養（永久，不能再領）。sp 可為 'random'。已經有寵物 → 回傳現有物種，不改動 */
    petAdopt(sp) {
      if (state.pet.species) return state.pet.species;
      let id = sp;
      if (id === 'random' || !D.petSpeciesById[id]) id = D.PET_SPECIES[Math.floor(Math.random() * D.PET_SPECIES.length)].id;
      state.pet.species = id;
      state.pet.adoptOffered = false;
      state.pet.adoptedAt = Date.now();
      changed('pet');
      State.save();
      return id;
    },
    /** 完成房間的寵物禮物：還沒有的日常衣服隨機一件（可指定 id）；6 件都有了 → 30 金幣。回傳 { kind:'clothes', id } 或 { kind:'gold', gold } */
    petGiftRoom(forceId) {
      const owned = state.pet.clothes;
      let id = null;
      if (forceId && D.petClothById[forceId] && owned.indexOf(forceId) < 0) id = forceId;
      else {
        const pool = D.PET_CLOTHES.filter((c) => owned.indexOf(c.id) < 0);
        if (pool.length) id = pool[Math.floor(Math.random() * pool.length)].id;
      }
      if (id) { owned.push(id); changed('pet'); return { kind: 'clothes', id }; }
      const gold = D.PET_CONFIG.roomGiftGoldWhenFull;
      state.gold += gold;
      changed('pet');
      return { kind: 'gold', gold };
    },
    /** 贏撲克牌的神秘禮服：還沒有的隨機一套（可指定 id）；5 套都有了 → 50 金幣。回傳 { kind:'mystery', id } 或 { kind:'gold', gold } */
    petGrantMystery(forceId) {
      const owned = state.pet.mysteryOwned;
      let id = null;
      if (forceId && D.petMysteryById[forceId] && owned.indexOf(forceId) < 0) id = forceId;
      else {
        const pool = D.PET_MYSTERY.filter((c) => owned.indexOf(c.id) < 0);
        if (pool.length) id = pool[Math.floor(Math.random() * pool.length)].id;
      }
      if (id) { owned.push(id); changed('pet'); State.save(); return { kind: 'mystery', id }; }
      const gold = D.PET_CONFIG.pokerGoldWhenFull;
      state.gold += gold;
      changed('pet');
      State.save();
      return { kind: 'gold', gold };
    },
    petOwnsLook(id) { return state.pet.clothes.indexOf(id) >= 0 || state.pet.mysteryOwned.indexOf(id) >= 0; },
    /** 幫寵物穿衣服（id）或脫掉（null）；一次只穿一件，必須已擁有 */
    petDress(id) {
      if (id == null) state.pet.wornClothes = null;
      else if (State.petOwnsLook(id)) state.pet.wornClothes = id;
      else return false;
      changed('pet');
      State.save();
      return true;
    },
    /** 測試用：整包寫入（經過 sanitize）並存檔 */
    setPet(obj) { state.pet = sanitizePet(obj); changed('pet'); State.save(); return state.pet; },
    /* 皇家小學堂。第一次 12～25 秒，之後每次隔 90～180 秒。 */
    royalVisit() {
      const r = state.royal;
      if (r.pending) {
        // 尚未點開的邀請停留 75 秒，開過的題目則保留到作答。
        if (!r.pending.expires || State.now() < r.pending.expires) return r.pending;
        State.royalAnswer(r.pending, null);
        return null;
      }
      if (!r.nextAt) {
        r.nextAt = State.now() + 12000 + Math.floor(Math.random() * 13001);
        State.scheduleSave();
      }
      if (State.now() < r.nextAt) return null;
      const kind = r.last ? (r.last === 'math' ? 'nature' : 'math') : pickOne(['math', 'nature']);
      const all = PG.RoyalBank[kind].map((_, i) => i);
      const seen = r.seen[kind];
      const previous = seen[seen.length - 1];
      if (seen.length === all.length) seen.length = 0;
      const index = pickOne(all.filter(i => !seen.includes(i) && i !== previous));
      seen.push(index);
      const order = [0, 1, 2];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      r.last = kind;
      r.pending = { kind, index, order, tried: [], expires: State.now() + 75000 };
      State.save();
      return r.pending;
    },
    royalOpen(q) {
      if (!q || !state || state.royal.pending !== q) return false;
      q.expires = 0;
      State.save();
      return true;
    },
    royalProgress() {
      const id = royalSet();
      const correct = state.royal.correct;
      return { correct, next: id && D.setById[id], remaining: 3 - correct % 3 };
    },
    // choice 為題庫內的選項編號，null 表示直接看解答。舊視窗不能重複領獎。
    royalAnswer(question, choice) {
      if (!state || !question || state.royal.pending !== question || !State.checkCurrent()) return null;
      const r = state.royal;
      if (choice !== null && (!question.order.includes(choice) || question.tried.includes(choice))) return null;
      if (choice !== null && choice !== 0) {
        question.expires = 0;
        question.tried.push(choice);
        State.save();
        return { retry: true };
      }
      r.pending = null;
      r.nextAt = State.now() + 90000 + Math.floor(Math.random() * 90001);
      const result = { correct: choice === 0 };
      if (result.correct) {
        r.correct++;
        const keepsakes = state.sets.keepsakes;
        const fresh = D.KEEPSAKES.filter(k => !keepsakes[k.id]);
        const gift = result.gift = pickOne(fresh.length ? fresh : D.KEEPSAKES);
        keepsakes[gift.id] = (keepsakes[gift.id] || 0) + 1;
        state.gold += 10;
        const id = royalSet();
        if (id && r.correct % 3 === 0 && State.ownSet(id)) result.set = D.setById[id];
      }
      changed('royal');
      State.save();
      return result;
    },

    /* ----- v1.8：來訪公主（時間一律用 State.now()，所以 advanceTime 有效、重新載入也算）----- */
    visitor() { return state.visitor; },
    /** 讓一位公主來訪（id 省略 = 隨機）。不檢查機率／冷卻（呼叫端自己檢查）。回傳 pending */
    visitorSpawn(id, room) {
      const def = D.visitorById[id] || D.VISITORS[Math.floor(Math.random() * D.VISITORS.length)];
      state.visitor.pending = { id: def.id, room: D.roomById[room] ? room : state.room, at: State.now() };
      changed('visitor');
      State.save();
      return state.visitor.pending;
    },
    /** 婉拒或中途離開：她離開，開始 visitCooldownMs 的休息（沒有獎勵、沒有懲罰） */
    visitorClear() {
      state.visitor.pending = null;
      state.visitor.cooldownUntil = State.now() + D.PET_CONFIG.visitCooldownMs;
      changed('visitor');
      State.save();
    },
    /** 一場撲克牌結束：記錄勝負、她離開、開始冷卻 */
    visitorFinish(win) {
      state.visitor.played += 1;
      if (win) state.visitor.wins += 1; else state.visitor.losses += 1;
      State.visitorClear();
    },
    /** 測試用：整包寫入（經過 sanitize）並存檔 */
    setVisitor(obj) { state.visitor = sanitizeVisitor(obj); changed('visitor'); State.save(); return state.visitor; },

    /** 需要顯示領養視窗嗎（第一次完成房間後、或舊存檔已經完成房間卻還沒領養） */
    petNeedsAdopt() { return !state.pet.species && (state.pet.adoptOffered || State.roomsDoneCount() >= 1); },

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
      const comp = State.addCompletion(1); // 每完成一次任務（含重玩）+1；每 3 次 1 張抽獎券
      changed('task');
      return { task: t, first, reward, ticketsGained: comp.tickets };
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
      if (it.slot === 'bottom') state.clothes.worn.set = null; // 選了裙子／褲子 → 脫下套裝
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
      const setDef = worn.set && D.setById[worn.set];
      return {
        item: main,
        candidates: [style.heroine, `${cat.id}${n}`, `${cat.id}_${n}`, `${cat.id}-${n}`, `style${style.mainIndex + 1}`],
        isDefault: !!style.isDefault,
        mainIndex: style.mainIndex,
        filter: main.filter,
        // 穿套裝：畫面改用 sets.cards[id]（不套顏色濾鏡，首飾位置表用 key "set"）；找不到圖時 hud 會退回上面的洋裝圖卡
        setId: setDef ? setDef.id : null,
        label: setDef ? setDef.name : undefined,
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

    /* ============ Round 4：套裝／抽獎／舞會（資料在 state.sets，規則見 docs/SPEC_R4_SETS.md）============ */
    setsState() { return state.sets; },
    tickets() { return state.sets.tickets; },
    setOwned(id) { return state.sets.owned.indexOf(id) >= 0; },
    drawComplete() { return D.DRAW_SETS.every(x => State.setOwned(x.id)); },
    allSetsOwned() { return D.SETS.every((x) => State.setOwned(x.id)); },
    /** 完成任務計數：每次 +1（含重玩）；每 ticketEvery 次給 1 張券。不自行 changed()（由呼叫端決定）；有新券時發 bus 'ticket' */
    addCompletion(n) {
      const SC = D.SETS_CONFIG;
      let tickets = 0;
      for (let i = 0; i < (n || 1); i++) {
        state.sets.completions += 1;
        if (state.sets.completions % SC.ticketEvery === 0) { state.sets.tickets += 1; tickets += 1; }
      }
      if (tickets) bus.emit('ticket', { n: tickets, tickets: state.sets.tickets });
      return { tickets, completions: state.sets.completions };
    },
    giveTickets(n) { state.sets.tickets = Math.max(0, state.sets.tickets + Math.floor(num(n, 0))); changed('tickets'); return state.sets.tickets; },
    setTickets(n) { state.sets.tickets = Math.max(0, Math.floor(num(n, 0))); changed('tickets'); return state.sets.tickets; },
    /** 取得套裝（同時送 4 件配套首飾）；已擁有 → false */
    ownSet(id) {
      const def = D.setById[id];
      if (!def || State.setOwned(id)) return false;
      state.sets.owned.push(id);
      def.pieces.forEach((p) => { if (D.clothingById[p] && state.clothes.owned.indexOf(p) < 0) state.clothes.owned.push(p); });
      changed('set');
      return true;
    },
    /** 穿上／脫下套裝（id=null 脫下）。必須已擁有 */
    wearSet(id) {
      if (id == null) { state.clothes.worn.set = null; changed('wear'); return true; }
      if (!D.setById[id] || !State.setOwned(id)) return false;
      state.clothes.worn.set = id;
      changed('wear');
      return true;
    },
    /** 一鍵穿上該套裝的 4 件配套首飾 */
    wearSetPieces(id) {
      const def = D.setById[id];
      if (!def) return 0;
      let n = 0;
      def.pieces.forEach((p) => { const it = D.clothingById[p]; if (it && State.owns(p)) { state.clothes.worn[it.slot] = p; n++; } });
      changed('wear');
      return n;
    },
    /** 目前穿著中、屬於該套裝的配套首飾件數 */
    setPiecesWorn(id, worn) {
      const def = D.setById[id];
      worn = worn || state.clothes.worn;
      if (!def) return 0;
      return def.pieces.filter((p) => { const it = D.clothingById[p]; return it && worn[it.slot] === p; }).length;
    },
    pityLeft() { return D.SETS_CONFIG.pity - state.sets.pityMisses; },
    ticketNeed() { const e = D.SETS_CONFIG.ticketEvery; return e - (state.sets.completions % e); },
    /** 抽之前的檢查（順序固定）：全收集 → 沒券 → 金幣不夠 → ok */
    canDraw() {
      const SC = D.SETS_CONFIG;
      if (State.drawComplete()) return { ok: false, reason: 'all' };
      if (state.sets.tickets < 1) return { ok: false, reason: 'tickets', need: State.ticketNeed() };
      if (state.gold < SC.drawCost) return { ok: false, reason: 'gold', short: SC.drawCost - state.gold };
      return { ok: true };
    },
    /** 測試用：預先指定接下來幾次抽獎的結果（'set' | 'miss'），每抽一次消耗一個 */
    forceDraw(list) { forceQueue = Array.isArray(list) ? list.filter((x) => x === 'set' || x === 'miss') : []; },
    resetDraw() { forceQueue = []; state.sets.pityMisses = 0; state.sets.draws = 0; changed('draw'); },
    /** 抽一次。回傳 { ok:false, reason… } 或 { ok:true, kind:'set'|'consolation', set?, keepsake?, gold? }（v1.8：沒有保底） */
    doDraw() {
      const SC = D.SETS_CONFIG;
      const chk = State.canDraw();
      if (!chk.ok) return chk;
      if (!State.checkCurrent()) return { ok: false, reason: 'storage' };
      state.sets.tickets -= 1;
      state.gold -= SC.drawCost;
      state.sets.draws += 1;
      const forced = forceQueue.shift();
      let isSet;
      if (forced === 'set') isSet = true;
      else if (forced === 'miss') isSet = false;
      else isSet = Math.random() < SC.setChance; // v1.8 起不再有保底：每次都是 setChance 的機率
      let res;
      if (isSet) {
        const pool = D.DRAW_SETS.filter((x) => !State.setOwned(x.id));
        const pick = pool[Math.floor(Math.random() * pool.length)];
        state.sets.pityMisses = 0;
        State.ownSet(pick.id);
        res = { ok: true, kind: 'set', set: pick };
      } else {
        state.sets.pityMisses = Math.min(state.sets.pityMisses + 1, SC.pity - 1);
        const kp = D.KEEPSAKES[Math.floor(Math.random() * D.KEEPSAKES.length)];
        state.sets.keepsakes[kp.id] = (state.sets.keepsakes[kp.id] || 0) + 1;
        state.gold += SC.consolationGold;
        res = { ok: true, kind: 'consolation', keepsake: kp, gold: SC.consolationGold };
      }
      changed('draw');
      State.save();
      return res;
    },
    /* ----- 系列收藏獎勵 ----- */
    seriesProgress(key) {
      const se = D.SERIES[key];
      if (!se) return { have: 0, total: 0, complete: false, claimed: false };
      const have = se.sets.filter((id) => State.setOwned(id)).length;
      return { have, total: se.sets.length, complete: have === se.sets.length, claimed: !!state.sets.seriesClaimed[key] };
    },
    /** 領取系列獎勵：把裝飾加進家具收納箱（只能領一次，需集滿） */
    claimSeries(key) {
      const se = D.SERIES[key];
      if (!se) return { ok: false, reason: 'unknown' };
      const p = State.seriesProgress(key);
      if (p.claimed) return { ok: false, reason: 'claimed' };
      if (!p.complete) return { ok: false, reason: 'incomplete' };
      state.sets.seriesClaimed[key] = true;
      const f = { uid: state.nextUid++, fid: se.deco, room: null, x: 50, y: 70, flip: false };
      state.furniture.push(f);
      changed('series');
      State.save();
      return { ok: true, furniture: f, deco: se.deco };
    },
    /* ----- 舞會邀請函（第 3 次呼叫使用）----- */
    invites() { return Math.max(0, 1 + Math.floor(state.sets.completions / D.SETS_CONFIG.inviteEvery) - state.sets.ballsAttended); },
    inviteNeed() { const e = D.SETS_CONFIG.inviteEvery; return e - (state.sets.completions % e); },
    /** 測試用：加任務完成次數（走一般的券／邀請函邏輯） */
    giveCompletions(n) { const r = State.addCompletion(n); changed('completions'); return r; },

    /* ----- Round 5：小遊戲冷卻（時間一律用 State.now()，lockUntil 存絕對時間所以重新載入也算）----- */
    now() { return Date.now() + timeOffset; },
    /** 測試用：把時鐘往前撥 ms 毫秒（不存檔），並立刻觸發一次計時更新 */
    advanceTime(ms) { timeOffset += num(ms, 0); bus.emit('tick'); return State.now(); },
    cooldownCfg(key) {
      const en = D.ENGLISH_CONFIG;
      if (en && String(key).indexOf('eng:') === 0) return { plays: en.plays, lockMs: en.lockMs };
      return { plays: D.COOLDOWN_CONFIG.plays, lockMs: D.COOLDOWN_CONFIG.lockMs };
    },
    /** 取得（並整理）某個 key 的紀錄：鎖定到期 → 重置；lockUntil 超過 lockMs（時鐘被改）→ 夾回 lockMs */
    cooldownRec(key) {
      const rec = state.cooldown[key];
      if (!rec) return { plays: 0, lockUntil: 0 };
      const cfg = State.cooldownCfg(key);
      const now = State.now();
      if (rec.lockUntil && now >= rec.lockUntil) { delete state.cooldown[key]; return { plays: 0, lockUntil: 0 }; }
      if (rec.plays >= cfg.plays && !rec.lockUntil) rec.lockUntil = now + cfg.lockMs;
      if (rec.lockUntil && rec.lockUntil - now > cfg.lockMs) rec.lockUntil = now + cfg.lockMs;
      return rec;
    },
    cooldownLeft(key) { const r = State.cooldownRec(key); return r.lockUntil ? Math.max(0, r.lockUntil - State.now()) : 0; },
    cooldownPlaysLeft(key) { return Math.max(0, State.cooldownCfg(key).plays - State.cooldownRec(key).plays); },
    /** 算 1 次遊玩；滿 plays 次就鎖定 lockMs。立刻存檔（重新載入躲不掉）。回傳 { plays, locked, lockUntil, left } */
    countPlay(key) {
      const cfg = State.cooldownCfg(key);
      State.cooldownRec(key); // 先整理過期的
      const rec = state.cooldown[key] || (state.cooldown[key] = { plays: 0, lockUntil: 0 });
      rec.plays = Math.min(cfg.plays, rec.plays + 1);
      if (rec.plays >= cfg.plays) rec.lockUntil = State.now() + cfg.lockMs;
      changed('cooldown');
      State.save();
      return { plays: rec.plays, locked: rec.lockUntil > 0, lockUntil: rec.lockUntil, left: cfg.plays - rec.plays };
    },
    /** 測試用：直接寫入某個 key 的紀錄 */
    setCooldown(key, rec) {
      rec = rec || {};
      state.cooldown[key] = { plays: clamp(Math.floor(num(rec.plays, 0)), 0, 99), lockUntil: Math.max(0, num(rec.lockUntil, 0)) };
      changed('cooldown');
      return state.cooldown[key];
    },

    /* ----- 英語小測驗每日金幣上限（台北時間 UTC+8 的日曆日）----- */
    taipeiDate() { return new Date(State.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); },
    /** { cap, earned, left, date }；先檢查跨日：存的日期不是今天（台北）就歸零 */
    englishDailyInfo() {
      const cap = D.ENGLISH_CONFIG.dailyGoldCap;
      const today = State.taipeiDate();
      if (!isObj(state.englishDaily)) state.englishDaily = { date: '', earned: 0 };
      if (state.englishDaily.date !== today) state.englishDaily = { date: today, earned: 0 };
      const earned = clamp(Math.floor(num(state.englishDaily.earned, 0)), 0, cap);
      state.englishDaily.earned = earned;
      return { cap, earned, left: cap - earned, date: today };
    },
    /** 記錄今天已領的英語金幣（不超過上限），回傳實際記下的數量 */
    englishDailyAdd(n) {
      const info = State.englishDailyInfo();
      const add = clamp(Math.floor(num(n, 0)), 0, info.left);
      state.englishDaily.earned = info.earned + add;
      return add;
    },
    /** 測試用：直接寫入原始欄位（date 省略 = 今天的台北日期）並存檔 */
    setEnglishDaily(v) {
      v = isObj(v) ? v : {};
      state.englishDaily = { date: typeof v.date === 'string' ? v.date : State.taipeiDate(), earned: Math.max(0, Math.floor(num(v.earned, 0))) };
      changed('english');
      State.save();
      return state.englishDaily;
    },

    /* ----- 舞會時間 ----- */
    /** 測試用：強制所有評審的個人加減分（0 / 3 / -3…）；null = 回到隨機 */
    setBallJitter(n) { ballJitterForce = (n == null || isNaN(Number(n))) ? null : Number(n); return ballJitterForce; },
    /**
     * 舞會基本分（純函式，不改狀態）。worn 省略 = 目前穿著。回傳 { score, parts:[{id,label,pts}], matches, hasSet }
     * 30 底分；穿套裝 +25（沒套裝但裙子是舞會禮服款 +10）；套裝的配套首飾每件 +9；
     * 其他首飾每件 +3（沒套裝）／+2（有套裝）；整套 4 件都配 +9；上限 100。
     */
    ballScore(worn) {
      const B = D.SETS_CONFIG.ball;
      worn = worn || state.clothes.worn;
      const parts = [{ id: 'base', label: '基本分', pts: B.base }];
      let score = B.base;
      const setDef = worn.set && D.setById[worn.set];
      if (setDef) {
        score += B.setBonus; parts.push({ id: 'set', label: '穿套裝', pts: B.setBonus });
      } else {
        const bottom = D.clothingById[worn.bottom];
        const cat = bottom && D.categoryById[bottom.cat];
        const st = cat && cat.styles[bottom.style];
        if (st && st.heroine === 'ballgown') { score += B.ballgownBonus; parts.push({ id: 'ballgown', label: '舞會禮服', pts: B.ballgownBonus }); }
      }
      let matches = 0;
      ['crown', 'necklace', 'earrings', 'bracelet'].forEach((slot) => {
        const id = worn[slot];
        if (!D.clothingById[id]) return;
        if (setDef && setDef.pieces.indexOf(id) >= 0) { matches++; score += B.matchBonus; parts.push({ id: slot, label: '配套首飾', pts: B.matchBonus }); }
        else { const pts = setDef ? B.otherWithSet : B.otherNoSet; score += pts; parts.push({ id: slot, label: '首飾', pts }); }
      });
      if (setDef && matches === 4) { score += B.fullBonus; parts.push({ id: 'full', label: '整套配齊', pts: B.fullBonus }); }
      return { score: Math.min(B.cap, score), parts, matches, hasSet: !!setDef };
    },
    /**
     * 參加舞會：消耗 1 張邀請函（ballsAttended+1）、隨機 3 位不同妖精當評審、發獎勵、存檔。
     * 沒有邀請函 → { ok:false, reason:'invites', need }
     */
    attendBall() {
      const B = D.SETS_CONFIG.ball;
      if (State.invites() < 1) return { ok: false, reason: 'invites', need: State.inviteNeed() };
      const base = State.ballScore();
      const worn = state.clothes.worn;
      const pool = D.FAIRIES.slice().sort(() => Math.random() - 0.5).slice(0, B.judges);
      const tierOf = (s) => (s < 50 ? 'low' : s < 80 ? 'mid' : 'high');
      const judges = pool.map((f) => {
        const jitter = ballJitterForce != null ? ballJitterForce : B.jitter[Math.floor(Math.random() * B.jitter.length)];
        const score = clamp(base.score + jitter, 0, 100);
        const list = B.comments[tierOf(score)];
        return { fairy: f.id, name: f.name, score, comment: list[Math.floor(Math.random() * list.length)] };
      });
      const final = Math.round(judges.reduce((a, j) => a + j.score, 0) / judges.length);
      const stars = clamp(Math.ceil(final / 20), 1, 5);
      state.sets.ballsAttended += 1;
      const got = applyReward({ gold: Math.round(final * B.goldMult), magic: final >= B.magicAt ? B.magic : 0 });
      const rewards = { gold: got.gold, magic: got.magic, keepsake: null, ticket: 0, star: null };
      if (final >= B.keepsakeAt) {
        const kp = D.KEEPSAKES[Math.floor(Math.random() * D.KEEPSAKES.length)];
        state.sets.keepsakes[kp.id] = (state.sets.keepsakes[kp.id] || 0) + 1;
        rewards.keepsake = kp.id;
      }
      if (final >= B.starAt && worn.set && D.setById[worn.set] && !state.sets.ballStars[worn.set]) {
        state.sets.ballStars[worn.set] = true;
        state.sets.tickets += 1;
        rewards.star = worn.set;
        rewards.ticket = 1;
      }
      state.sets.ballBest = Math.max(state.sets.ballBest, final);
      state.sets.ballLast = { score: final, stars, set: worn.set || null, judges, rewards, at: Date.now() };
      changed('ball');
      State.save();
      return { ok: true, score: final, stars, base: base.score, parts: base.parts, judges, rewards, set: worn.set || null };
    },
  };
  let ballJitterForce = null;
  let timeOffset = 0; // 測試用時間偏移（不存檔）
  let forceQueue = [];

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
    const checkActive = () => {
      if (state && PG.currentScreen !== 'title') State.checkCurrent();
    };
    root.addEventListener('storage', event => {
      if (event.key === keyFor(slot) || event.key === null) checkActive();
    });
    root.addEventListener('pageshow', checkActive);
    root.addEventListener('pagehide', () => State.flush());
    if (root.document) {
      root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') State.flush();
        else checkActive(); });
    }
  }

  PG.util = { clamp, isObj, num, cleanName, sanitize, fresh };
})(typeof window !== 'undefined' ? window : globalThis);
