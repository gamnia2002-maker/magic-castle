/* 標題畫面的三個公主存檔。備份只還原至空格。 */
(function (PG) {
  'use strict';
  const { State, UI, DATA } = PG;
  const { h } = UI;

  function download(n, save) {
    const data = JSON.stringify({ game: 'myMagicCastle', save });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'MagicCastle-' + n + '-' + Date.now() + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  // 備份直接取自目前分頁，寫入失敗時仍可帶走剛解鎖的收藏。
  function backupCurrent() {
    try { download(State.slot, State.get()); }
    catch (_) { UI.toast('無法下載備份，請保留這個分頁。'); }
  }

  let warning;
  function warn(reason) {
    if (warning && !warning.closed && warning.reason === reason) return;
    if (warning) warning.close();
    const conflict = reason === 'conflict';
    const text = conflict
      ? '這格存檔已在別處變更。為了保護進度，這個分頁已停止寫入。若有想保留的內容，請先備份本頁，再重新載入。'
      : '目前的進度還沒存好。請先備份本頁，確認瀏覽器允許儲存且有足夠空間，再重試。請先別關閉分頁。';
    const status = h('p', { role: 'status' }, text);
    warning = UI.modal({
      cls: 'save-warning', title: conflict ? '存檔已變更' : '尚未存檔', dismissible: false,
      body: h('div', null, h('b', null, '第 ' + State.slot + ' 格 · ' + State.princessName() +
        ' · ' + State.get().sets.owned.length + ' 套'), status),
      buttons: [
        { label: '備份本頁', action: 'backup-current', cls: 'btn-soft', keepOpen: true, onClick: backupCurrent },
        conflict
          ? { label: '重新載入', action: 'reload-save', cls: 'btn-primary', keepOpen: true, onClick: () => location.reload() }
          : { label: '重試存檔', action: 'retry-save', cls: 'btn-primary', keepOpen: true, onClick: () => {
            if (State.save()) UI.toast('已存檔！');
            else status.textContent = '仍無法存檔，請先下載備份，之後可在空白存檔匯入。';
          } },
      ],
    });
    warning.reason = reason;
    warning.el.parentElement.style.zIndex = '100';
  }
  PG.bus.on('saved', () => { if (warning) warning.close(); });

  function open() {
    const sheet = UI.sheet({ title: '👑 公主存檔', cls: 'profiles' });
    const list = h('div', { class: 'slot-list' });
    const note = h('p', { class: 'slot-note', role: 'status' });
    UI.append(sheet.body, [list, note]);
    function choose(n) {
      if (n === State.slot) { sheet.close(); return; }
      if (State.switchSlot(n)) location.reload();
      else note.textContent = '無法切換，請確認瀏覽器允許儲存進度。';
    }
    async function restore(n, file) {
      if (!file || sheet.closed) return;
      try {
        if (file.size > 1024 * 1024) throw Error();
        const data = JSON.parse(await file.text());
        if (sheet.closed) return;
        if (data.game !== 'myMagicCastle' || !State.restoreEmpty(n, data.save)) throw Error();
        // 重新讀取標題，讓「繼續遊戲」反映還原後的資料。
        if (n === State.slot) location.reload();
        else choose(n);
      } catch (_) {
        note.textContent = '無法匯入。請選擇城堡的 JSON 備份檔，並確認這一格是空的。';
      }
    }
    State.slots.forEach(n => {
      const save = State.peekSave(n);
      const used = State.hasSave(n);
      const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true,
        onChange: e => { restore(n, e.target.files[0]); e.target.value = ''; } });
      const label = save ? State.princessName(save) : used ? '無法讀取' : '新的公主';
      const info = save ? DATA.roomById[save.room].name + '　' + Object.keys(save.roomsDone).length + ' / 9 間 · ' + save.sets.owned.length + ' 套'
        : used ? '原存檔已保留' : '空白存檔';
      list.appendChild(h('div', { class: 'slot-row' + (n === State.slot ? ' current' : '') },
        h('button', { class: 'slot-select', 'data-slot': n, onClick: () => choose(n) },
          h('span', { class: 'slot-num' }, n), h('span', null, h('b', null, label), h('small', null, info))),
        h('button', { class: 'btn btn-soft', disabled: used && !save, 'data-backup': n,
          onClick: () => save ? download(n, save) : input.click() }, save ? '備份' : '匯入'), input));
    });
    note.textContent = '目前使用第 ' + State.slot + ' 格。點選公主即可切換。進度保存在這個瀏覽器，換裝置前請先備份，再匯入空格。';
  }
  window.PG.Profiles = { open, warn, backupCurrent };
})(window.PG);
