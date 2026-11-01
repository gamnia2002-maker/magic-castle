/* =========================================================
 * minigames.js — 小遊戲實作（註冊到 PG.Minigames）
 *   catch 接星星 / bubbles 戳泡泡 / memory 記憶翻牌 / sequence 調配藥水
 *   （fetch 取物送物是「世界內」任務，由 tasks.js 處理）
 * 全部使用 Pointer Events，root 容器 touch-action:none。
 * ========================================================= */
(function (root) {
  'use strict';
  const PG = root.PG;
  const { h, clear } = PG.UI;
  const clamp = PG.util.clamp;
  const raf = (fn) => root.requestAnimationFrame(fn);
  /** 提示文字：開頭的 emoji 換成插畫圖示（文字內容仍含 emoji） */
  const say = (el, s) => { clear(el); PG.UI.append(el, PG.UI.lead(s, 0)); };

  /** 失敗時的面板：再試一次 / 放棄 */
  function retryPanel(host, api, msg, onRetry) {
    const p = h('div', { class: 'mg-result' },
      h('div', { class: 'mg-result-emoji' }, PG.UI.uiIcon('😢', 72)),
      h('p', null, msg),
      h('div', { class: 'mg-stub-buttons' },
        h('button', { class: 'btn btn-primary', 'data-action': 'retry', onClick: () => { p.remove(); onRetry(); } }, PG.UI.label('🔁 再試一次')),
        h('button', { class: 'btn btn-soft', onClick: () => api.lose({ reason: 'quit' }) }, '下次再玩')));
    host.appendChild(p);
  }
  function winFlash(host, api, text) {
    host.appendChild(h('div', { class: 'mg-result win' },
      h('div', { class: 'mg-result-emoji' }, PG.UI.uiIcon('🎉', 72)), h('p', null, text || '成功了！')));
    setTimeout(() => api.win(), 700);
  }

  /* ---------- 接星星 ---------- */
  PG.Minigames.register('catch', {
    mount(host, p, api) {
      const target = p.target || 12;
      const total = p.time || 40;
      const speed = p.speed || 1;
      host.classList.add('mg-play');
      const field = h('div', { class: 'mg-field catch-field' });
      const basket = h('div', { class: 'catch-basket' }, PG.UI.icon('🧺', 56));
      field.appendChild(basket);
      host.appendChild(field);
      let alive = true, items, caught, left, last, spawnAt, bx;
      let rafId = 0;

      function reset() {
        field.querySelectorAll('.catch-item').forEach((e) => e.remove());
        items = []; caught = 0; left = total; last = 0; spawnAt = 0;
        bx = field.clientWidth / 2 || 150;
        basket.style.left = bx + 'px';
        status();
        alive = true;
        rafId = raf(tick);
      }
      function status() { api.setStatus(`${p.item} ${caught} / ${target}　⏱ ${Math.ceil(left)}`); }
      function moveTo(e) {
        const r = field.getBoundingClientRect();
        bx = clamp(e.clientX - r.left, 30, r.width - 30);
        basket.style.left = bx + 'px';
      }
      field.addEventListener('pointerdown', (e) => { try { field.setPointerCapture(e.pointerId); } catch (x) { /* */ } moveTo(e); });
      field.addEventListener('pointermove', moveTo);
      function onKey(e) {
        if (e.key === 'ArrowLeft') { bx = clamp(bx - 30, 30, field.clientWidth - 30); basket.style.left = bx + 'px'; }
        if (e.key === 'ArrowRight') { bx = clamp(bx + 30, 30, field.clientWidth - 30); basket.style.left = bx + 'px'; }
      }
      root.addEventListener('keydown', onKey);

      function tick(t) {
        if (!alive) return;
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
        last = t;
        left -= dt;
        spawnAt -= dt;
        const W = field.clientWidth, H = field.clientHeight;
        if (spawnAt <= 0) {
          spawnAt = (0.75 + Math.random() * 0.4) / speed;
          const el = h('div', { class: 'catch-item' }, PG.UI.icon(p.item, 40));
          const x = 24 + Math.random() * (W - 48);
          el.style.left = x + 'px';
          field.appendChild(el);
          items.push({ el, x, y: -30, v: (150 + Math.random() * 60) * speed });
        }
        const by = H - 54;
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          it.y += it.v * dt;
          it.el.style.transform = `translate(-50%, ${it.y}px)`;
          if (it.y > by - 12 && it.y < by + 30 && Math.abs(it.x - bx) < 46) {
            it.el.remove(); items.splice(i, 1); caught++; status();
            basket.classList.remove('bump'); void basket.offsetWidth; basket.classList.add('bump');
            if (caught >= target) { alive = false; winFlash(host, api, `接到 ${target} 個了！`); return; }
          } else if (it.y > H + 20) { it.el.remove(); items.splice(i, 1); }
        }
        status();
        if (left <= 0) {
          alive = false;
          retryPanel(host, api, '時間到了～再接一次吧！', reset);
          return;
        }
        rafId = raf(tick);
      }
      setTimeout(reset, 30);
      return () => { alive = false; root.cancelAnimationFrame(rafId); root.removeEventListener('keydown', onKey); };
    },
  });

  /* ---------- 戳泡泡 ---------- */
  PG.Minigames.register('bubbles', {
    mount(host, p, api) {
      const target = p.target || 15;
      const total = p.time || 30;
      host.classList.add('mg-play');
      const field = h('div', { class: 'mg-field bubble-field' });
      host.appendChild(field);
      let alive = true, items, popped, left, last, spawnAt, rafId = 0;
      function reset() {
        field.querySelectorAll('.bubble').forEach((e) => e.remove());
        items = []; popped = 0; left = total; last = 0; spawnAt = 0; alive = true;
        status();
        rafId = raf(tick);
      }
      function status() { api.setStatus(`${p.item} ${popped} / ${target}　⏱ ${Math.ceil(left)}`); }
      function tick(t) {
        if (!alive) return;
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
        last = t; left -= dt; spawnAt -= dt;
        const W = field.clientWidth, H = field.clientHeight;
        if (spawnAt <= 0) {
          spawnAt = 0.45 + Math.random() * 0.35;
          const size = 54 + Math.random() * 20;
          const el = h('button', { class: 'bubble', 'aria-label': '泡泡' }, p.item);
          el.style.width = el.style.height = size + 'px';
          el.style.fontSize = size * 0.6 + 'px';
          const it = { el, x: size / 2 + Math.random() * (W - size), y: H + size, v: 70 + Math.random() * 60, size, sway: Math.random() * 6 };
          el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (!alive || it.dead) return;
            it.dead = true; popped++; status();
            el.classList.add('pop');
            setTimeout(() => el.remove(), 180);
            if (popped >= target) { alive = false; winFlash(host, api, `戳破 ${target} 個了！`); }
          });
          field.appendChild(el);
          items.push(it);
        }
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          if (it.dead) { items.splice(i, 1); continue; }
          it.y -= it.v * dt;
          const sx = Math.sin(t / 500 + it.sway) * 10;
          it.el.style.transform = `translate(${it.x + sx - it.size / 2}px, ${it.y - it.size / 2}px)`;
          if (it.y < -it.size) { it.el.remove(); items.splice(i, 1); }
        }
        status();
        if (left <= 0) { alive = false; retryPanel(host, api, '時間到了～再來一次！', reset); return; }
        rafId = raf(tick);
      }
      setTimeout(reset, 30);
      return () => { alive = false; root.cancelAnimationFrame(rafId); };
    },
  });

  /* ---------- 記憶翻牌 ---------- */
  PG.Minigames.register('memory', {
    mount(host, p, api) {
      const symbols = (p.symbols || ['⭐', '🌙', '💎']).slice(0, p.pairs || 6);
      host.classList.add('mg-play');
      const grid = h('div', { class: 'memory-grid', dataset: { cards: String(symbols.length * 2) } });
      host.appendChild(grid);
      let first = null, lock = false, matched = 0, moves = 0;
      const deck = symbols.concat(symbols).map((s, i) => ({ s, i })).sort(() => Math.random() - 0.5);
      function status() { api.setStatus(`配對 ${matched} / ${symbols.length}　步數 ${moves}`); }
      deck.forEach((c) => {
        const el = h('button', { class: 'mcard', dataset: { sym: c.s }, 'aria-label': '卡片' },
          h('span', { class: 'mcard-in' },
            h('span', { class: 'mcard-back' }, '❔'),
            h('span', { class: 'mcard-front' }, PG.UI.icon(c.s, 40))));
        c.el = el;
        el.addEventListener('click', () => {
          if (lock || el.classList.contains('open') || el.classList.contains('done')) return;
          el.classList.add('open');
          if (!first) { first = c; return; }
          moves++;
          const a = first; first = null;
          if (a.s === c.s) {
            a.el.classList.add('done'); el.classList.add('done'); matched++; status();
            if (matched >= symbols.length) winFlash(host, api, `全部配對成功！`);
          } else {
            lock = true; status();
            setTimeout(() => { a.el.classList.remove('open'); el.classList.remove('open'); lock = false; }, 700);
          }
        });
        grid.appendChild(el);
      });
      status();
      return null;
    },
  });

  /* ---------- 調配藥水（順序按鈕） ---------- */
  PG.Minigames.register('sequence', {
    mount(host, p, api) {
      const btns = p.buttons || ['🔴', '🟡', '🔵', '🟢'];
      const rounds = p.rounds || 3;
      const start = p.start || 3;
      host.classList.add('mg-play');
      const pot = h('div', { class: 'potion-pot' });
      const setPot = (e) => { clear(pot); pot.appendChild(PG.UI.icon(e, 82)); }; // textContent 仍是 emoji
      setPot('🍲');
      const msg = h('div', { class: 'potion-msg' }, '');
      const pad = h('div', { class: 'potion-pad', dataset: { n: String(btns.length) } });
      host.appendChild(msg); host.appendChild(pot); host.appendChild(pad);
      const els = btns.map((b, i) => {
        const el = h('button', { class: 'potion-btn', 'aria-label': '材料 ' + (i + 1), dataset: { i: String(i) } }, PG.UI.icon(b, 54)); // 圖片約 1.1em ≈ 59px
        el.addEventListener('click', () => press(i));
        pad.appendChild(el);
        return el;
      });
      let round = 0, seq = [], pos = 0, accepting = false, dead = false;
      const timers = [];
      const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };

      function flash(i, ms) {
        els[i].classList.add('lit');
        setPot(btns[i]);
        later(() => { els[i].classList.remove('lit'); }, ms || 380);
      }
      function newRound() {
        seq = [];
        for (let k = 0; k < start + round; k++) seq.push(Math.floor(Math.random() * btns.length));
        play();
      }
      function play() {
        accepting = false; pos = 0;
        pad.classList.add('locked');
        say(msg, '👀 看好魔法鍋裡的材料順序…');
        api.setStatus(`第 ${round + 1} / ${rounds} 鍋`);
        seq.forEach((v, k) => later(() => flash(v, 420), 800 + k * 700));
        later(() => {
          accepting = true; pad.classList.remove('locked'); setPot('🍲');
          say(msg, '👆 換妳了！照順序按材料');
        }, 800 + seq.length * 700);
      }
      function press(i) {
        if (!accepting || dead) return;
        flash(i, 200);
        if (i === seq[pos]) {
          pos++;
          if (pos >= seq.length) {
            accepting = false;
            round++;
            if (round >= rounds) { setPot('🧪'); winFlash(host, api, '藥水調配成功！'); return; }
            say(msg, '✅ 做對了！下一鍋～');
            later(newRound, 900);
          }
        } else {
          accepting = false;
          pad.classList.add('shake');
          say(msg, '❌ 順序不對，再看一次！');
          later(() => { pad.classList.remove('shake'); play(); }, 900);
        }
      }
      later(newRound, 300);
      return () => { dead = true; timers.forEach(clearTimeout); };
    },
  });

  const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  /* ---------- 調配魔法藥水：看配方，選出正確的材料 ---------- */
  PG.Minigames.register('potion', {
    mount(host, p, api) {
      const recipe = p.recipe || [];
      const all = shuffle(recipe.concat(p.decoys || []));
      const need = new Set(recipe.map((r) => r.emoji));
      host.classList.add('mg-play', 'pick-play');
      const card = h('div', { class: 'recipe-card' },
        h('div', { class: 'recipe-title' }, PG.UI.uiIcon('📜', 22), ' ', p.potion ? [PG.UI.icon(p.potion.emoji, 24), ' ' + p.potion.name] : '魔法藥水', ' 的配方'),
        h('div', { class: 'recipe-list' }, recipe.map((r) => h('span', { class: 'recipe-item' }, PG.UI.icon(r.emoji, 24), ` ${r.name}`))));
      const msg = h('div', { class: 'potion-msg' }, `從下面選出 ${recipe.length} 種正確的材料`);
      const grid = h('div', { class: 'pick-grid' });
      const chosen = new Set();
      const go = h('button', { class: 'btn btn-primary btn-big', 'data-action': 'brew' }, PG.UI.label('🧪 開始調配'));
      function refreshBtn() { go.disabled = chosen.size !== recipe.length; api.setStatus(`已選 ${chosen.size} / ${recipe.length}`); }
      all.forEach((m) => {
        const b = h('button', { class: 'pick-btn', dataset: { emoji: m.emoji }, 'aria-pressed': 'false' },
          h('span', { class: 'pick-emoji' }, PG.UI.icon(m.emoji, 38)), h('small', null, m.name));
        b.addEventListener('click', () => {
          if (chosen.has(m.emoji)) { chosen.delete(m.emoji); b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }
          else if (chosen.size < recipe.length) { chosen.add(m.emoji); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
          refreshBtn();
        });
        grid.appendChild(b);
      });
      go.addEventListener('click', () => {
        const right = [...chosen].filter((e) => need.has(e)).length;
        if (right === recipe.length) { winFlash(host, api, '藥水調配成功！'); return; }
        grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake');
        say(msg, `❌ 只有 ${right} 種是對的，再看看配方！`);
        chosen.clear();
        grid.querySelectorAll('.pick-btn').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
        refreshBtn();
      });
      UI_append(host, [card, msg, grid, h('div', { class: 'pick-actions' }, go)]);
      refreshBtn();
      return null;
    },
  });

  /* ---------- 魔法小實驗：把兩樣東西混合 ---------- */
  PG.Minigames.register('mix', {
    mount(host, p, api) {
      const goals = p.goals || [];
      const recipes = p.recipes || [];
      host.classList.add('mg-play', 'pick-play');
      let gi = 0;
      let slots = [null, null];
      const goalBox = h('div', { class: 'mix-goal' });
      const msg = h('div', { class: 'potion-msg' }, '');
      const slotEls = [0, 1].map((i) => {
        const el = h('button', { class: 'mix-slot', 'aria-label': '混合欄位 ' + (i + 1), dataset: { slot: String(i) } }, '＋');
        el.addEventListener('click', () => { slots[i] = null; draw(); });
        return el;
      });
      const result = h('div', { class: 'mix-result' });
      // 顯示用：emoji 有圖就換成圖，文字內容仍是 emoji
      const put = (el, s, size) => { clear(el); el.appendChild(PG.UI.icon(s, size || 36)); };
      put(result, '❓');
      const row = h('div', { class: 'mix-row' }, slotEls[0], h('span', { class: 'mix-op' }, '＋'), slotEls[1], h('span', { class: 'mix-op' }, '＝'), result);
      const pool = h('div', { class: 'pick-grid' });
      const go = h('button', { class: 'btn btn-primary btn-big', 'data-action': 'mix' }, PG.UI.label('⚗️ 混合！'));

      (p.items || []).forEach((it) => {
        const b = h('button', { class: 'pick-btn', dataset: { emoji: it.emoji } }, h('span', { class: 'pick-emoji' }, PG.UI.icon(it.emoji, 38)), h('small', null, it.name));
        b.addEventListener('click', () => {
          const i = slots[0] == null ? 0 : slots[1] == null ? 1 : -1;
          if (i < 0) { msg.textContent = '兩個欄位滿了，點欄位可以拿掉一個'; return; }
          slots[i] = it.emoji; draw();
        });
        pool.appendChild(b);
      });
      function draw() {
        slotEls.forEach((el, i) => { put(el, slots[i] || '＋'); el.classList.toggle('filled', !!slots[i]); });
        go.disabled = !(slots[0] && slots[1]);
      }
      function showGoal() {
        const g = goals[gi];
        clear(goalBox);
        goalBox.appendChild(h('div', null, PG.UI.uiIcon('🎯', 20), ` 第 ${gi + 1} / ${goals.length} 題：混出 `, h('b', null, PG.UI.icon(g.emoji, 26), ` ${g.name}`)));
        goalBox.appendChild(h('small', null, PG.UI.uiIcon('💡', 16), ` ${g.hint}`));
        api.setStatus(`第 ${gi + 1} / ${goals.length} 題`);
        slots = [null, null]; put(result, '❓'); msg.textContent = '點下面的材料放進欄位'; draw();
      }
      go.addEventListener('click', () => {
        const [a, b] = slots;
        const r = recipes.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
        if (!r) { put(result, '💨'); msg.textContent = '什麼都沒發生⋯⋯換個組合試試！'; return; }
        put(result, r.result.emoji);
        if (r.result.emoji === goals[gi].emoji) {
          say(msg, `✨ 變成 ${r.result.name} 了！`);
          gi++;
          if (gi >= goals.length) { setTimeout(() => winFlash(host, api, '實驗成功！'), 600); }
          else setTimeout(showGoal, 1000);
        } else {
          msg.textContent = `變成 ${r.result.emoji} ${r.result.name}～不是想要的，再試試！`;
        }
      });
      UI_append(host, [goalBox, row, msg, pool, h('div', { class: 'pick-actions' }, go)]);
      showGoal();
      return null;
    },
  });
  function UI_append(host, list) { PG.UI.append(host, list); }
})(window);
