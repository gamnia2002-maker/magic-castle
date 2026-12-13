/* 妖精來信。條件即時比對任務和布置，讓既有的公主也能讀到回信。 */
(function (PG) {
  'use strict';
  const { DATA: D, State, UI } = PG;
  const { h, clear } = UI;
  const reward = 35;
  const entries = [
    ['garden', 't01', 'g_lantern', '花園的第一盞燈',
      '信封裡有一顆小小的光。請把鈴鈴的信送給我，再點亮花園燈，讓它找到回家的路。', '原來是迷路的螢火蟲！妳點起燈，整座花園就亮起一顆顆會飛的小星星。'],
    ['kitchen', 't03', 'k_pot', '鍋子裡的咕嚕聲',
      '今天想煮一鍋番茄湯。幫我找顆紅番茄，再把吊鍋掛好，晚餐就有著落了。', '湯才剛冒泡，門外就排了九位拿著碗的妖精。妳的那一碗，我藏在暖爐旁了！'],
    ['dining', 't07', 'd_candle', '多出來的茶杯',
      '餐具總是少一半，能幫我配成對嗎？再擺上燭台，看看是誰來蹭晚餐。', '燭光下，一隻小田鼠正拿茶杯當浴缸。噓，等牠泡完，我會把杯子洗乾淨。'],
    ['lab', 't09', 'l_book', '害羞的咒語',
      '咒語書上的字一看到我就躲起來。請調一瓶愛心藥水，再把書放回實驗室。', '字一個個爬出來，排成了「謝謝妳」。我第一次知道，原來書也會臉紅。'],
    ['library', 't11', 'b_globe', '書頁裡的航線',
      '有本書把結局弄丟了。請找回那本書，再轉轉圖書室的地球儀，找找最後一頁。', '紙船從海面滑到我們腳邊。攤平一看，最後一句竟是「明天，換妳當船長」。'],
    ['music', 't13', 'm_stand', '離家出走的音符',
      '一陣風把樂譜吹散了。請接住音符，替它們在音樂室擺一座樂譜架。', '最後一個音符回來時，還帶著一聲鳥鳴。我把它留在曲子裡，當作春天的簽名。'],
    ['ballroom', 't16', 'p_shoes', '午夜的舞鞋',
      '一雙舞鞋想在舞會前練習。請幫忙送舞鞋，再準備一座舞鞋架，讓它們跳累了能休息。', '舞鞋向妳行了個禮，接著踮起腳尖，自己跳完了一支華爾滋。'],
    ['princess', 't17', 'r_rug', '小熊的降落傘',
      '小熊昨晚從雲朵上掉下來了。幫我找找牠，再鋪好粉紅地毯，下回就不怕摔疼了。', '小熊趴在地毯上睡著了。聽，牠打呼的聲音，和雲朵飄過窗前一模一樣。'],
    ['closet', 't19', 'c_jewel', '一寸彩虹',
      '我把彩虹剪成了緞帶，卻被風吹跑了。請找回緞帶，在衣帽間放一個首飾盒收藏它。', '打開盒子時，七種顏色都跑到妳的裙襬上了。今天的彩虹，會跟著妳走呢！'],
  ].map(([room, task, fid, title, request, reply]) => ({ room, task, fid, title, request, reply }));
  function status(e) {
    if (State.get().letters.includes(e.room)) return 'read';
    if (State.taskStatus(e.task) !== 'done') return 'task';
    const f = State.get().furniture.find(x => x.fid === e.fid);
    return !f ? 'buy' : !f.room ? 'place' : f.room !== e.room ? 'move' : 'ready';
  }
  function update() {
    const dock = UI.$('[data-action="letters"]');
    if (!dock || !State.has()) return;
    let dot = dock.querySelector('.dock-badge');
    if (!dot) { dot = h('span', { class: 'dock-badge' }); dock.appendChild(dot); }
    dot.hidden = !entries.some(e => status(e) === 'ready');
    dock.setAttribute('aria-label', dot.hidden ? '妖精來信' : '妖精來信，有回禮可以領取');
  }
  function open() {
    UI.dismissToast();
    const sh = UI.sheet({ title: '妖精來信', cls: 'letters' });
    const count = h('span', { class: 'letter-count' });
    sh.head.insertBefore(count, sh.head.lastChild);
    const tabbar = h('div', { class: 'postmarks' });
    const page = h('div', { class: 'paper' });
    UI.append(sh.body, [tabbar, page]);
    function draw(e) {
      const room = D.roomById[e.room];
      const fairy = D.fairiesByRoom[e.room][0];
      const item = D.furnitureById[e.fid];
      const task = D.taskById[e.task];
      const giver = D.fairyById[task.fairy];
      const st = status(e);
      const read = st === 'read';
      count.textContent = '已收集 ' + State.get().letters.length + ' / ' + entries.length;
      clear(tabbar);
      entries.forEach(t => {
        const r = D.roomById[t.room];
        const btn = h('button', { class: 'postmark ' + status(t), 'aria-label': r.name,
          'aria-pressed': String(e === t), 'data-letter': t.room, onClick: () => draw(t) }, UI.roomIcon(r, 28));
        tabbar.appendChild(btn);
        if (e === t) requestAnimationFrame(() => {
          tabbar.scrollLeft = btn.offsetLeft - (tabbar.clientWidth - btn.offsetWidth) / 2;
        });
      });
      sh.body.scrollTop = 0;
      clear(page);
      const go = (id, then) => {
        sh.close();
        if (State.get().room !== id) PG.Castle.goto(id, 'fade');
        if (then) then();
      };
      const action = (label, fn) => h('button', { class: 'btn btn-primary letter-action', 'data-step': st, onClick: fn }, label);
      let cta;
      if (st === 'task') {
        if (State.get().fetch?.taskId === e.task) cta = action('跟著任務提示前進', sh.close);
        else cta = action('去找' + giver.name + '接任務', () => go(giver.room, () => PG.Tasks.openFairy(giver.id)));
      } else if (st === 'buy') {
        cta = State.get().gold >= item.price
          ? action('去家具店看看・' + item.price + ' 金幣', () => go(e.room, () => PG.Shop.openShop(e.room, e.fid)))
          : action('找' + fairy.name + '賺金幣', () => go(e.room, () => PG.Tasks.openFairy(fairy.id)));
      } else if (st === 'place') cta = action('打開收納箱', () => go(e.room, () => PG.Shop.openStorage(e.fid)));
      else if (st === 'move') {
        const f = State.get().furniture.find(x => x.fid === e.fid);
        cta = action('先去' + D.roomById[f.room].name + '收納' + item.name, () => go(f.room, () => PG.Castle.select(f.uid)));
      } else if (st === 'ready') cta = action('拆開回信・領取 ' + reward + ' 金幣', () => {
        if (!State.claimLetter(e.room)) return;
        const saved = State.save();
        draw(e);
        if (!saved) UI.toast('未能存檔，請到設定再試一次。');
      });
      else {
        const next = entries.find(t => status(t) === 'ready') || entries.find(t => status(t) !== 'read');
        cta = next ? action('讀下一封信', () => draw(next)) : action('收好九封回信', sh.close);
      }
      const row = (ok, art, text) => h('div', { class: 'letter-goal' + (ok ? ' met' : '') },
        art, h('span', null, text), h('b', null, ok ? '✓' : '○'));
      const placed = State.roomFurniture(e.room).some(f => f.fid === item.id);
      UI.append(page, [
        h('div', { class: 'letter-view' },
          UI.assetBox(PG.Assets.room(e.room), { emoji: room.emoji, colors: room.colors }, 'letter-bg'),
          h('span', null, room.name + '・' + fairy.name),
          UI.assetBox(PG.Assets.fairy(fairy.id), { emoji: fairy.emoji, colors: fairy.colors }, 'stamp')),
        h('h3', null, e.title), h('p', null, read ? e.reply : e.request),
        read ? h('div', { class: 'letter-sign' }, '給' + State.princessName() + '，' + fairy.name + ' 敬上')
          : [row(st !== 'task', UI.taskIcon(task.type, 24), task.title),
             row(placed, UI.furniIcon(item), '在' + room.name + '擺上' + item.name)],
        cta,
        h('small', null, read ? '已收到 ' + reward + ' 枚金幣' : '完成兩個心願，可以收到回信和 ' + reward + ' 枚金幣。'),
      ]);
    }
    draw(entries.find(e => status(e) === 'ready') ||
      entries.find(e => e.room === State.get().room) || entries.find(e => status(e) !== 'read') || entries[0]);
  }
  PG.Letters = { entries, reward, status, update, open, icon: () => UI.icon('💌', 26) };
  PG.bus.on('change', update);
})(window.PG);
