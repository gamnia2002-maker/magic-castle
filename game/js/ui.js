/* =========================================================
 * ui.js — 共用畫面工具：建立元素、彈窗、底部抽屜、提示、圖片＋placeholder
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const D = PG.DATA;
  const doc = root.document;

  /** h('div', {class:'x', onClick: fn, style:{...}}, child, 'text', [children]) */
  function h(tag, attrs) {
    const el = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') {
          Object.keys(v).forEach((p) => {
            if (v[p] == null) return;
            if (p.slice(0, 2) === '--') el.style.setProperty(p, String(v[p]));
            else el.style[p] = v[p];
          });
        }
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v; // 只用於程式內固定字串
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      });
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach((x) => append(el, x)); return; }
    el.appendChild(c instanceof root.Node ? c : doc.createTextNode(String(c)));
  }
  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); return el; }
  const $ = (sel, rootEl) => (rootEl || doc).querySelector(sel);

  /* ---------------- 圖片 + placeholder ----------------
   * 先顯示柔和漸層 + emoji + 標籤；圖片載入成功才蓋上去；失敗就維持 placeholder。
   */
  function assetBox(url, ph, extraClass) {
    ph = ph || {};
    const colors = ph.colors || ['#fde4ef', '#e6dcfb'];
    const phEl = h('div', { class: 'ph', style: { background: `linear-gradient(160deg, ${colors[0]}, ${colors[1]})` } },
      ph.emoji ? h('span', { class: 'ph-emoji', text: ph.emoji }) : null);
    const box = h('div', { class: 'asset ' + (extraClass || '') }, phEl);
    // 「（…圖待補）」文字只在圖片缺檔／載入失敗時才建立，圖片存在時完全不會出現在 DOM
    const addLabel = () => {
      if (ph.label && !phEl.querySelector('.ph-label')) phEl.appendChild(h('span', { class: 'ph-label', text: ph.label }));
    };
    if (url) addImg(box, url, ph.imgClass, null, addLabel);
    else addLabel();
    return box;
  }
  /** 家具圖示：先放 emoji，有圖片網址時載入成功才換成圖片，失敗就維持 emoji */
  function furniIcon(item, cls) {
    const wrap = h('span', { class: (cls || '') + ' ficon' }, h('span', { class: 'fe' }, item.emoji));
    const url = PG.Assets.furniture(item.id);
    if (url) {
      const img = new root.Image();
      img.className = 'fi';
      img.alt = '';
      img.draggable = false;
      img.onload = () => { wrap.classList.add('has-img'); };
      img.onerror = () => { img.remove(); };
      img.src = url;
      wrap.appendChild(img);
    }
    return wrap;
  }
  /**
   * 小圖示：emoji 或 icon id → 有圖用 <img>，沒有（或載入失敗）就是 emoji。
   * 邏輯識別仍是 emoji：.ico 的文字內容永遠是 emoji（有圖時以視覺隱藏文字保留），data-ico 也記錄。
   */
  function icon(key, size) {
    const wrap = h('span', { class: 'ico', dataset: { ico: key } }, h('span', { class: 'ico-t' }, key));
    if (size) wrap.style.fontSize = size + 'px';
    const url = PG.Assets.icon(PG.Assets.iconId(key));
    if (url) {
      const img = new root.Image();
      img.className = 'ico-i';
      img.alt = '';
      img.draggable = false;
      img.onload = () => { wrap.classList.add('has-img'); };
      img.onerror = () => { img.remove(); };
      img.src = url;
      wrap.appendChild(img);
    }
    return wrap;
  }
  /**
   * UI 圖示（Round 3）：emoji → manifest.ui 的插畫（id 來自 DATA.UI_ICON，或用 idOverride 指定）。
   * 找不到 ui 圖時退而求其次用 manifest.icons（例如 ⭐ star），再不行就是 emoji。
   * emoji 文字永遠留在 DOM（有圖時視覺隱藏），textContent 不變；圖片載入失敗會退回 emoji。
   */
  function uiIcon(emoji, size, idOverride) {
    const wrap = h('span', { class: 'uii', dataset: { ui: idOverride || '' } }, h('span', { class: 'uii-t' }, emoji));
    if (size) wrap.style.fontSize = size + 'px';
    let url = PG.Assets.ui(idOverride || D.UI_ICON.emoji[emoji]);
    if (!url) url = PG.Assets.icon(PG.Assets.iconId(emoji));
    if (url) {
      const img = new root.Image();
      img.className = 'ui-icon';
      img.alt = '';
      img.draggable = false;
      img.loading = 'eager';
      img.decoding = 'async';
      img.onload = () => { wrap.classList.add('has-img'); };
      img.onerror = () => { img.remove(); wrap.classList.remove('has-img'); };
      img.src = url;
      wrap.appendChild(img);
    }
    return wrap;
  }
  /** 字串開頭若是「emoji＋空白」且有對應圖，就換成圖示（"🪞 換裝衣櫥" → [圖示, " 換裝衣櫥"]）；否則原字串 */
  function lead(str, size, idOverride) {
    const m = typeof str === 'string' && str.match(/^(\S+)\s+([\s\S]*)$/);
    if (m && (idOverride || D.UI_ICON.emoji[m[1]] || PG.Assets.iconId(m[1]))) return [uiIcon(m[1], size, idOverride), ' ' + m[2]];
    return str;
  }
  /** Round 4 圖示（assets/setui、assets/keepsake）：kind 'setui' | 'keepsake'；沒有圖或失敗 → emoji */
  function setuiIcon(id, emoji, size, kind) {
    const wrap = h('span', { class: 'uii', dataset: { ui: id } }, h('span', { class: 'uii-t' }, emoji));
    if (size) wrap.style.fontSize = size + 'px';
    const url = kind === 'keepsake' ? PG.Assets.keepsake(id) : PG.Assets.setui(id);
    if (url) {
      const img = new root.Image();
      img.className = 'ui-icon';
      img.alt = '';
      img.draggable = false;
      img.onload = () => { wrap.classList.add('has-img'); };
      img.onerror = () => { img.remove(); wrap.classList.remove('has-img'); };
      img.src = url;
      wrap.appendChild(img);
    }
    return wrap;
  }
  /** 按鈕／列的文字標籤：開頭的 emoji 換成圖示，外層包 span.lbl（在 column 版型的按鈕中也維持同一行） */
  function label(str, size, idOverride) { return h('span', { class: 'lbl' }, lead(str, size, idOverride)); }
  function roomIcon(room, size) { return uiIcon(room.emoji, size, D.UI_ICON.rooms[room.id]); }
  function taskIcon(type, size) { const t = D.TASK_TYPES[type]; return uiIcon(t ? t.icon : '🎲', size, D.UI_ICON.tasks[type]); }
  function fairyIcon(f, size) { return uiIcon(f.emoji, size, D.UI_ICON.fairies[f.id]); }

  /** 衣物圖示：首飾（皇冠/項鍊/耳環/手環）用首飾圖＋顏色款式的 hue-rotate；其他（紗衣、裙、褲）維持 emoji */
  function itemIcon(it, cls) {
    const wrap = h('span', { class: (cls || '') + ' jicon' }, h('span', { class: 'je' }, it.icon));
    // 首飾 → 首飾圖；裙／褲／紗衣 → ui_style_<類別>_<款式序> 淡色線稿（再用顏色款式的 hue-rotate 染色）
    const url = PG.Assets.jewelry(it.cat, it.style) || PG.Assets.ui(`ui_style_${it.cat}_${it.style}`);
    if (url) {
      const img = new root.Image();
      img.className = 'ji';
      img.alt = '';
      img.draggable = false;
      if (it.filter && it.filter !== 'none') img.style.filter = it.filter;
      img.onload = () => { wrap.classList.add('has-img'); };
      img.onerror = () => { img.remove(); };
      img.src = url;
      wrap.appendChild(img);
    }
    return wrap;
  }
  function addImg(box, url, cls, filter, onFail) {
    const img = new root.Image();
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.className = 'asset-img ' + (cls || '');
    if (filter) img.style.filter = filter;
    img.onload = () => box.classList.add('loaded');
    img.onerror = () => { img.remove(); box.classList.add('failed'); if (onFail) onFail(); };
    img.src = url;
    box.appendChild(img);
    return img;
  }

  /* ---------------- 彈窗 ---------------- */
  let overlayRoot = null;
  const stack = [];
  function layer() {
    if (!overlayRoot) overlayRoot = $('#overlays');
    return overlayRoot;
  }

  /**
   * modal({ title, body (Node|string), buttons:[{label, cls, onClick, keepOpen}], dismissible, cls, onClose })
   * 回傳 { el, close }
   */
  function modal(opts) {
    dismissToast();
    opts = opts || {};
    const dismissible = opts.dismissible !== false;
    let closed = false;
    const card = h('div', { class: 'modal-card ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true' });
    const backdrop = h('div', { class: 'overlay modal-overlay' }, card);
    if (opts.title) card.appendChild(h('h2', { class: 'modal-title' }, lead(opts.title, 0, opts.titleIcon)));
    if (dismissible) {
      card.appendChild(h('button', { class: 'icon-btn modal-x', 'aria-label': '關閉', onClick: () => close() }, uiIcon('✕', 18)));
    }
    const body = h('div', { class: 'modal-body' });
    append(body, typeof opts.body === 'string' ? h('p', { text: opts.body }) : opts.body);
    card.appendChild(body);
    if (opts.buttons && opts.buttons.length) {
      const row = h('div', { class: 'modal-buttons' });
      opts.buttons.forEach((b) => {
        row.appendChild(h('button', {
          class: 'btn ' + (b.cls || ''),
          'data-action': b.action || null,
          onClick: () => {
            if (b.onClick) b.onClick();
            if (!b.keepOpen) close();
          },
        }, b.label));
      });
      card.appendChild(row);
    }
    if (dismissible) backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    function close() {
      if (closed) return;
      closed = true;
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 160);
      if (opts.onClose) opts.onClose();
    }
    const handle = { el: card, body, close, dismissible, get closed() { return closed; } };
    stack.push(handle);
    layer().appendChild(backdrop);
    return handle;
  }

  /** 底部抽屜（商店、收納箱、地圖、設定） */
  function sheet(opts) {
    dismissToast();
    opts = opts || {};
    let closed = false;
    const head = h('div', { class: 'sheet-head' },
      h('h2', { class: 'sheet-title' }, lead(opts.title || '', 0, opts.titleIcon)),
      opts.headExtra || null,
      h('button', { class: 'icon-btn', 'aria-label': '關閉', 'data-action': 'sheet-close', onClick: () => close() }, uiIcon('✕', 18)));
    const body = h('div', { class: 'sheet-body' });
    const card = h('div', { class: 'sheet-card ' + (opts.cls || ''), role: 'dialog' },
      h('div', { class: 'sheet-grip' }), head, body);
    const backdrop = h('div', { class: 'overlay sheet-overlay' }, card);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    function close() {
      if (closed) return;
      closed = true;
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 180);
      if (opts.onClose) opts.onClose();
    }
    const handle = { el: card, body, head, close, dismissible: true, get closed() { return closed; } };
    stack.push(handle);
    layer().appendChild(backdrop);
    return handle;
  }

  function closeAll() {
    // 先中止進行中的小遊戲（跑 cleanup、以失敗結束），再關掉所有彈窗/抽屜/慶祝視窗
    if (PG.Minigames && PG.Minigames.isActive()) PG.Minigames.abort();
    stack.slice().forEach((m) => m.close());
  }
  function topOverlay() { return stack[stack.length - 1] || null; }

  // 桌機 Esc 關閉最上層
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = topOverlay();
    if (top && top.dismissible) top.close();
  });

  function confirm(text, okLabel, cancelLabel) {
    return new Promise((resolve) => {
      let answered = false;
      modal({
        title: '確定嗎？',
        body: text,
        cls: 'confirm',
        onClose: () => { if (!answered) resolve(false); },
        buttons: [
          { label: cancelLabel || '先不要', cls: 'btn-soft', onClick: () => { answered = true; resolve(false); } },
          { label: okLabel || '確定', cls: 'btn-primary', onClick: () => { answered = true; resolve(true); } },
        ],
      });
    });
  }

  /* ---------------- 提示 ---------------- */
  let toastTimer = null;
  function dismissToast() {
    clearTimeout(toastTimer);
    const el = $('#toast');
    if (el) el.classList.remove('show');
  }
  function toast(text, ms, pos) {
    let el = $('#toast');
    if (!el) { el = h('div', { id: 'toast', class: 'toast', role: 'status' }); doc.body.appendChild(el); }
    el.textContent = text;
    // pos === 'top'：放在場景上方（房名標籤下面），避免蓋住場景下方的東西（例如巫師）
    const sc = pos === 'top' ? $('#scene') : null;
    el.classList.toggle('top', !!sc);
    el.style.top = sc ? Math.round(sc.getBoundingClientRect().top + 54) + 'px' : '';
    el.style.bottom = sc ? 'auto' : '';
    el.classList.remove('show');
    void el.offsetWidth; // 重新觸發動畫
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 1800);
  }

  /* ---------------- 獎勵 / 慶祝 ---------------- */
  function rewardChips(got) {
    if (!got) return null;
    const chips = [];
    if (got.gold) chips.push(h('span', { class: 'chip chip-gold' }, uiIcon('🪙'), ` +${got.gold}`));
    if (got.magic) chips.push(h('span', { class: 'chip chip-magic' }, uiIcon('✨'), ` 魔法 +${got.magic}`));
    (got.clothing || []).forEach((id) => {
      const it = D.clothingById[id];
      if (it) chips.push(h('span', { class: 'chip chip-cloth', style: { '--sw': it.hex } }, itemIcon(it), ` ${it.name}`));
    });
    return chips.length ? h('div', { class: 'reward-chips' }, chips) : null;
  }

  function confetti(container, n) {
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    const bits = ['🌸', '⭐', '✨', '💖', '🎀', '💫'];
    // 有 manifest 圖示就用圖片（sparkle/star/petal/heart/ribbon、ui_dizzy），否則維持 emoji
    const imgIds = { '🌸': 'petal', '⭐': 'star', '✨': 'sparkle', '💖': 'heart', '🎀': 'ribbon' };
    for (let i = 0; i < (n || 18); i++) {
      const e = bits[i % bits.length];
      const size = 14 + Math.random() * 14;
      const url = e === '💫' ? PG.Assets.ui('ui_dizzy') : PG.Assets.icon(imgIds[e]);
      const bit = h('span', {
        style: {
          left: Math.random() * 100 + '%',
          animationDelay: (Math.random() * 0.8).toFixed(2) + 's',
          animationDuration: (1.6 + Math.random() * 1.2).toFixed(2) + 's',
          fontSize: size.toFixed(0) + 'px',
        },
      }, e);
      if (url) {
        const img = new root.Image();
        img.draggable = false;
        img.style.width = (size * 1.4).toFixed(0) + 'px';
        img.style.height = 'auto';
        img.onload = () => { bit.textContent = ''; bit.appendChild(img); };
        img.src = url;
      }
      box.appendChild(bit);
    }
    container.appendChild(box);
    setTimeout(() => box.remove(), 3500);
  }

  /** celebrate({ emoji, title, text, got, button }) → Promise（關閉時 resolve） */
  function celebrate(opts) {
    return new Promise((resolve) => {
      const body = h('div', { class: 'celebrate' },
        h('div', { class: 'celebrate-emoji' }, uiIcon(opts.emoji || '🎉', 64)),
        opts.text ? h('p', { class: 'celebrate-text', text: opts.text }) : null,
        rewardChips(opts.got));
      const m = modal({
        title: opts.title || '太棒了！',
        body,
        cls: 'celebrate-modal',
        onClose: resolve,
        buttons: [{ label: opts.button || '好開心！', cls: 'btn-primary' }],
      });
      confetti(m.el);
    });
  }

  /* ---------------- 畫面切換 ---------------- */
  function showScreen(name) {
    doc.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    PG.currentScreen = name;
    PG.bus.emit('screen', name);
  }

  /** 純文字中的 {name} 代換 */
  function fill(text) { return String(text).replace(/\{name\}/g, PG.State.has() ? PG.State.princessName() : '公主'); }

  PG.UI = { h, append, clear, $, assetBox, addImg, furniIcon, icon, itemIcon, uiIcon, setuiIcon, lead, label, roomIcon, taskIcon, fairyIcon, modal, sheet, closeAll, topOverlay, confirm, toast, dismissToast, celebrate, confetti, rewardChips, showScreen, fill };
})(window);
