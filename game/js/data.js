/* =========================================================
 * data.js — 遊戲靜態資料（純資料，無 DOM、無邏輯副作用）
 * 我的魔法城堡 v1（已對齊 docs/SPEC.md 與 docs/ASSETS.md）
 *
 * 【可自行修改】妖精名字（除鈴鈴、夢夢、絲絲外都是猜測名）、任務內容與獎勵、
 * 家具名稱與價格、房間完成獎勵、巫師事件與劇情文字，都在這個檔案，改這裡即可。
 *
 * 對應 manifest：
 *   - PLAY_ROOMS（9 間可進入房間）的順序 = manifest.rooms[0..8] = room_01..09
 *   - 大廳走廊 hall 不在 manifest.rooms 內；選用 manifest.hall（缺檔 → placeholder）
 *   - FAIRIES 的順序 = manifest.fairies[0..9] = fairy_01..10
 *   - 衣服款式的 heroine 值 = manifest.heroine 的 key
 *     （daily / ballgown / magical / explorer / sleepwear / veil）
 * 瀏覽器：掛在 window.PG.DATA；Node：module.exports（方便測試）
 * ========================================================= */
(function (root) {
  'use strict';

  /* ---------- 基本設定 ---------- */
  const CONFIG = {
    title: '我的魔法城堡',
    version: '1.11.0',
    saveKey: 'myMagicCastle.save.v2',
    defaultName: '艾琳',
    nameSuggestions: ['艾琳', '莉亞', '小花', '甜甜', '星語', '朵朵', '安安', '晴晴'],
    nameMaxLength: 8,
    startGold: 40,
    replayGold: 10,        // 已完成的任務再玩一次的獎勵
    taskMagic: 4,          // 第一次完成任務增加的魔法值
    baseCharm: 10,         // 魅力基礎值
    startClothes: ['skirt-0-0', 'crown-0-0'],
    startWorn: { bottom: 'skirt-0-0', gauze: null, crown: 'crown-0-0', necklace: null, earrings: null, bracelet: null },
    // 家具圖片資料夾（相對於 assets/，即 assets/furniture/）。FURNITURE 每件可加選用欄位 img（路徑相對 assets/）；
    // 沒有 img 時，只有 manifest.furniture 列出該 id 才會請求圖片（值為路徑，或 true = 預設路徑 <dir><id>.png）。
    furnitureImageDir: 'furniture/',
    sleepRoom: 'princess', // 在這間房，圖卡自動換成睡衣款
    // 全部 9 間房完成的大獎勵
    grandReward: { gold: 200, magic: 10, clothing: ['crown-5-4', 'gauze-5-1'] },
  };

  /* ---------- 樓層 ---------- */
  const FLOORS = [
    { floor: 1, name: '一樓', short: '1F' },
    { floor: 2, name: '二樓', short: '2F' },
    { floor: 3, name: '三樓', short: '3F' },
  ];

  /* ---------- 房間（家具分類用；key = 房間 type） ---------- */
  const ROOM_TYPES = {
    kitchen: { name: '廚房', emoji: '🍳' },
    garden: { name: '花園', emoji: '🌷' },
    dining: { name: '餐廳', emoji: '🍽️' },
    lab: { name: '魔法實驗室', emoji: '🔮' },
    library: { name: '圖書室', emoji: '📚' },
    music: { name: '音樂室', emoji: '🎹' },
    ballroom: { name: '舞廳', emoji: '💃' },
    princess: { name: '公主的房間', emoji: '🛏️' },
    closet: { name: '衣帽間', emoji: '👗' },
  };

  /* ---------- 房間：大廳走廊 + 9 間（順序 = manifest.rooms 順序） ----------
   * hub:true 的大廳不能擺家具、不計房間完成。
   * 非大廳房間的完成條件：該房 6 件專屬家具全部擺放在房間內。
   * reward：完成時該房妖精送的特別獎勵（gold 金幣、magic 魔法值、clothing 服裝 id）
   */
  const ROOMS = [
    { id: 'hall', name: '大廳走廊', floor: 1, col: 0, type: 'hall', emoji: '🏰', hub: true, colors: ['#fbe3ec', '#e9d5f5'],
      desc: '城堡的入口，水晶吊燈下有通往樓上的樓梯。' },
    { id: 'kitchen', name: '廚房', floor: 1, col: 1, type: 'kitchen', emoji: '🍳', colors: ['#fff1d6', '#fbd3d9'],
      desc: '香香甜甜的味道從這裡飄出來～', reward: { gold: 40, magic: 2 } },
    { id: 'garden', name: '花園', floor: 1, col: 2, type: 'garden', emoji: '🌷', colors: ['#e3f6e3', '#fde8f0'],
      desc: '花兒開得好漂亮，蝴蝶飛來飛去。', reward: { magic: 2, clothing: 'crown-1-1' } },
    { id: 'dining', name: '餐廳', floor: 1, col: 3, type: 'dining', emoji: '🍽️', colors: ['#fdeedd', '#f6dbe4'],
      desc: '長長的餐桌，等著大家一起吃飯。', reward: { gold: 50, magic: 2 } },
    { id: 'lab', name: '魔法實驗室', floor: 2, col: 0, type: 'lab', emoji: '🔮', colors: ['#e6dcfb', '#d9e9ff'],
      desc: '咕嚕咕嚕～藥水正在冒泡泡。', reward: { magic: 5, clothing: 'gauze-3-3' } },
    { id: 'library', name: '圖書室', floor: 2, col: 1, type: 'library', emoji: '📚', colors: ['#efe6d8', '#dfe6fb'],
      desc: '一本本故事書在星光下閃閃發亮。', reward: { magic: 3, clothing: 'necklace-0-2' } },
    { id: 'music', name: '音樂室', floor: 2, col: 2, type: 'music', emoji: '🎹', colors: ['#e3ecff', '#f6d9f0'],
      desc: '在這裡唱歌演奏最開心了！', reward: { magic: 2, clothing: 'earrings-2-3' } },
    { id: 'ballroom', name: '舞廳', floor: 2, col: 3, type: 'ballroom', emoji: '💃', colors: ['#fbe0f0', '#fff0d9'],
      desc: '水晶吊燈下，隨時都能跳舞。', reward: { gold: 50, clothing: 'skirt-1-4' } },
    { id: 'princess', name: '公主的房間', floor: 3, col: 0, type: 'princess', emoji: '🛏️', colors: ['#fde4ef', '#e6dcfb'],
      desc: '公主做美夢的地方。', reward: { magic: 3, clothing: 'bracelet-3-2' } },
    { id: 'closet', name: '衣帽間', floor: 3, col: 1, type: 'closet', emoji: '👗', colors: ['#fbe0f0', '#fff0d9'],
      desc: '漂亮衣服和閃亮飾品都收在這裡。', reward: { gold: 60, clothing: 'skirt-2-2' } },
  ];
  const PLAY_ROOMS = ROOMS.filter((r) => !r.hub);
  PLAY_ROOMS.forEach((r) => { r.need = { total: 6, match: 6 }; });

  /* ---------- 10 位妖精（順序 = manifest.fairies 順序） ---------- */
  const FAIRIES = [
    { id: 'f01', name: '鈴鈴', title: '金鈴妖精', emoji: '🔔', room: 'hall', spot: { x: 24, y: 42 },
      colors: ['#d9f1ff', '#c8c3f5'], personality: '銀藍短髮的小管家，最喜歡幫大家送信。',
      lines: ['公主殿下，歡迎回到城堡！', '叮鈴～今天也要把城堡變漂亮喔！'], thanks: '叮鈴鈴～太感謝了！' },
    { id: 'f02', name: '小廚', title: '廚房妖精', emoji: '🧑‍🍳', room: 'kitchen', spot: { x: 76, y: 42 },
      colors: ['#ffe3c4', '#fff1d6'], personality: '橘髮包子頭，活潑貪吃，口袋裡藏著糖果。',
      lines: ['今天要做什麼點心呢？', '嗯～好香好香！'], thanks: '謝謝公主！請妳吃一顆糖！' },
    { id: 'f03', name: '小花', title: '花園妖精', emoji: '🌼', room: 'garden', spot: { x: 24, y: 42 },
      colors: ['#dcf5d9', '#ffe1ec'], personality: '綠髮側辮，溫柔善良，會跟花朵和小鳥說話。',
      lines: ['今天的花開得好漂亮呢。', '公主，聞聞看，好香喔！'], thanks: '謝謝公主，花兒們也很開心！' },
    { id: 'f04', name: '小餐', title: '餐廳妖精', emoji: '🍓', room: 'dining', spot: { x: 76, y: 42 },
      colors: ['#ffd9e2', '#fff0c9'], personality: '粉紅雙馬尾，愛喝下午茶，禮貌又愛整齊。',
      lines: ['要不要坐下來喝杯茶？', '餐具都擦得亮晶晶囉！'], thanks: '太好了，下午茶可以開始囉！' },
    { id: 'f05', name: '小藥', title: '藥水妖精', emoji: '🧪', room: 'lab', spot: { x: 24, y: 42 },
      colors: ['#e2d6ff', '#d0e6ff'], personality: '紫髮的小巫師，好奇心旺盛，什麼都想試試看。',
      lines: ['咕嚕咕嚕～藥水好了嗎？', '我想學會所有的魔法！'], thanks: '哇～公主好會魔法耶！' },
    { id: 'f06', name: '小書', title: '書本妖精', emoji: '📖', room: 'library', spot: { x: 76, y: 42 },
      colors: ['#dcefee', '#fff6d6'], personality: '深青短髮、圓眼鏡，安靜害羞，最愛看書。',
      lines: ['噓⋯⋯這裡是圖書室喔。', '這本書好好看，公主也想看嗎？'], thanks: '謝、謝謝公主⋯⋯妳真好。' },
    { id: 'f07', name: '小音', title: '音樂妖精', emoji: '🎻', room: 'music', spot: { x: 24, y: 42 },
      colors: ['#fff3c4', '#ffd6ec'], personality: '金髮高馬尾，愛拉小提琴，走路都會哼著歌。',
      lines: ['啦啦啦～一起唱歌吧！', '叮叮噹～叮叮噹～'], thanks: '公主的節奏感真棒！' },
    { id: 'f08', name: '小舞', title: '舞蹈妖精', emoji: '🩰', room: 'ballroom', spot: { x: 76, y: 42 },
      colors: ['#ffd6d0', '#ffe9e1'], personality: '珊瑚紅髮、紅色蓬蓬裙，隨時都想轉圈圈。',
      lines: ['來跳舞吧！一二三、一二三～', '轉圈圈轉圈圈～'], thanks: '公主的舞步好優雅！' },
    { id: 'f09', name: '夢夢', title: '睡眠妖精', emoji: '💤', room: 'princess', spot: { x: 76, y: 42 },
      colors: ['#e2dcff', '#cfe3ff'], personality: '淡紫白長髮、戴睡帽，迷迷糊糊常打瞌睡，但心地很溫柔。',
      lines: ['呼啊～公主早安⋯⋯還是晚安？', 'Zzz⋯⋯啊！我沒有在睡覺喔！'], thanks: '謝謝公主，今晚一定會做好夢⋯⋯' },
    { id: 'f10', name: '絲絲', title: '裁縫妖精', emoji: '🧵', room: 'closet', spot: { x: 24, y: 42 },
      colors: ['#ffe0f0', '#f3e1ff'], personality: '玫紅雙馬尾，時髦愛漂亮，會縫出全世界最美的衣服。',
      lines: ['公主今天的衣服好好看！', '要不要試試新衣服呀？'], thanks: '公主真是時尚達人！' },
  ];

  // 妖精站位統一靠中間（左 x=36、右 x=64，y=52），避免被左右換房按鈕擋到
  // （場景內寬 ≈ 視窗寬 − 26px；妖精寬 88px、換房鈕寬 44px 貼邊，360/390/430 寬都有空隙）
  FAIRIES.forEach((f) => { f.spot = { x: f.spot.x < 50 ? 36 : 64, y: 52 }; });

  /* ---------- 任務類型（小遊戲） ---------- */
  const TASK_TYPES = {
    fetch: { name: '取物送物', icon: '📦', hint: '找到東西，送去給需要的妖精。' },
    catch: { name: '接星星', icon: '⭐', hint: '左右移動籃子，接住掉下來的東西。' },
    memory: { name: '記憶翻牌', icon: '🃏', hint: '翻開卡片，找出一樣的兩張。' },
    potion: { name: '調配魔法藥水', icon: '🧪', hint: '照配方，從材料裡選出正確的幾種。' },
    mix: { name: '魔法小實驗', icon: '⚗️', hint: '把兩樣東西混合，混出指定的東西。' },
    sequence: { name: '記旋律', icon: '🎵', hint: '記住亮起來的順序，再照著按一次。' },
  };

  /* ---------- 20 個任務（每位妖精 2 個；類型依 SPEC §5） ----------
   * requires：要先完成哪個任務才會開放（目前全部開放）
   * params 依 type：
   *   fetch   { item:{emoji,name}, findIn: 房間id 或 null(妖精直接交給公主), deliverTo: 妖精id }
   *   catch   { item, target 要接幾個, time 秒, speed 速度倍率 }
   *   memory  { symbols:[...], pairs }
   *   potion  { potion:{emoji,name}, recipe:[{emoji,name}], decoys:[{emoji,name}] }
   *   mix     { items:[{emoji,name}], recipes:[{a,b,result:{emoji,name}}], goals:[{emoji,name,hint}] }
   *   sequence{ buttons:[...], rounds, start 第一回合長度 }
   */
  const TASKS = [
    // 鈴鈴（大廳）：FETCH、STAR
    { id: 't01', fairy: 'f01', type: 'fetch', title: '送信到花園', reward: 20, requires: null,
      desc: '鈴鈴寫好了一封信，請送去花園給小花。',
      params: { item: { emoji: '💌', name: '信' }, findIn: null, deliverTo: 'f03' } },
    { id: 't02', fairy: 'f01', type: 'catch', title: '接星星', reward: 25, requires: null,
      desc: '星星掉下來了！用籃子接住 12 顆。',
      params: { item: '⭐', target: 12, time: 40, speed: 1 } },
    // 小廚（廚房）：FETCH、MEMORY
    { id: 't03', fairy: 'f02', type: 'fetch', title: '找新鮮食材', reward: 20, requires: null,
      desc: '小廚需要新鮮的番茄，花園裡好像有，找到後帶回廚房給小廚。',
      params: { item: { emoji: '🍅', name: '番茄' }, findIn: 'garden', deliverTo: 'f02' } },
    { id: 't04', fairy: 'f02', type: 'memory', title: '食材翻翻樂', reward: 25, requires: null,
      desc: '食材混在一起了，把一樣的食材配成一對。',
      params: { symbols: ['🍅', '🥕', '🍎', '🧀', '🥚', '🍓'], pairs: 6 } },
    // 小花（花園）：FETCH、STAR
    { id: 't05', fairy: 'f03', type: 'fetch', title: '送花給夢夢', reward: 25, requires: null,
      desc: '在花園找到一朵最漂亮的花，送去公主的房間給夢夢。',
      params: { item: { emoji: '🌹', name: '玫瑰花' }, findIn: 'garden', deliverTo: 'f09' } },
    { id: 't06', fairy: 'f03', type: 'catch', title: '接花瓣', reward: 20, requires: null,
      desc: '花瓣紛紛飄落，用籃子接住 15 片。',
      params: { item: '🌸', target: 15, time: 40, speed: 0.9 } },
    // 小餐（餐廳）：MEMORY、FETCH
    { id: 't07', fairy: 'f04', type: 'memory', title: '餐具翻翻樂', reward: 20, requires: null,
      desc: '把一樣的餐具找出來配對。',
      params: { symbols: ['🍴', '🥄', '🍽️', '🫖', '🥂', '🍰'], pairs: 6 } },
    { id: 't08', fairy: 'f04', type: 'fetch', title: '送蛋糕', reward: 25, requires: null,
      desc: '剛做好的草莓蛋糕，請送去圖書室給小書。',
      params: { item: { emoji: '🍰', name: '草莓蛋糕' }, findIn: null, deliverTo: 'f06' } },
    // 小藥（魔法實驗室）：POTION、MIX
    { id: 't09', fairy: 'f05', type: 'potion', title: '調配愛心藥水', reward: 30, requires: null,
      desc: '照著配方，從材料裡選出正確的 3 種，調出愛心藥水。',
      params: {
        potion: { emoji: '💖', name: '愛心藥水' },
        recipe: [{ emoji: '🌹', name: '玫瑰花瓣' }, { emoji: '🍯', name: '蜂蜜' }, { emoji: '⭐', name: '星星碎片' }],
        decoys: [{ emoji: '🍄', name: '毒蘑菇' }, { emoji: '🦎', name: '蜥蜴尾巴' }, { emoji: '🧅', name: '洋蔥' }, { emoji: '🪨', name: '小石頭' }],
      } },
    { id: 't10', fairy: 'f05', type: 'mix', title: '魔法小實驗', reward: 30, requires: null,
      desc: '把兩樣東西混合看看會變成什麼，混出小藥想要的東西！',
      params: {
        items: [{ emoji: '☀️', name: '太陽光' }, { emoji: '💧', name: '水滴' }, { emoji: '🔥', name: '火焰' }, { emoji: '❄️', name: '雪花' }, { emoji: '🌱', name: '種子' }, { emoji: '⭐', name: '星星' }],
        recipes: [
          { a: '☀️', b: '💧', result: { emoji: '🌈', name: '彩虹' } },
          { a: '🔥', b: '💧', result: { emoji: '♨️', name: '蒸氣' } },
          { a: '💧', b: '❄️', result: { emoji: '🧊', name: '冰塊' } },
          { a: '🌱', b: '💧', result: { emoji: '🌷', name: '小花' } },
          { a: '🔥', b: '❄️', result: { emoji: '💨', name: '涼風' } },
          { a: '⭐', b: '🔥', result: { emoji: '☄️', name: '流星' } },
        ],
        goals: [
          { emoji: '🌈', name: '彩虹', hint: '太陽出來又下雨的時候，天空會出現什麼？' },
          { emoji: '🧊', name: '冰塊', hint: '水碰到冷冷的東西會變成什麼？' },
        ],
      } },
    // 小書（圖書室）：FETCH、MEMORY
    { id: 't11', fairy: 'f06', type: 'fetch', title: '找書', reward: 25, requires: null,
      desc: '小書的魔法書被借去音樂室了，找到後帶回圖書室給小書。',
      params: { item: { emoji: '📕', name: '魔法書' }, findIn: 'music', deliverTo: 'f06' } },
    { id: 't12', fairy: 'f06', type: 'memory', title: '書本翻翻樂', reward: 20, requires: null,
      desc: '把一樣的書本與文具配成一對。',
      params: { symbols: ['📕', '📗', '📘', '🖋️', '📜', '🔖'], pairs: 6 } },
    // 小音（音樂室）：STAR、MEMORY（記旋律）
    { id: 't13', fairy: 'f07', type: 'catch', title: '接音符', reward: 20, requires: null,
      desc: '音符從琴聲裡跳出來了，接住 15 個。',
      params: { item: '🎵', target: 15, time: 40, speed: 1.1 } },
    { id: 't14', fairy: 'f07', type: 'sequence', title: '記旋律', reward: 25, requires: null,
      desc: '小音彈一段旋律，公主照著按一次！',
      params: { buttons: ['🎵', '🎶', '🎼', '🎤'], rounds: 3, start: 3 } },
    // 小舞（舞廳）：STAR、FETCH
    { id: 't15', fairy: 'f08', type: 'catch', title: '接閃亮星星', reward: 25, requires: null,
      desc: '水晶吊燈灑下好多星星，接住 15 顆。',
      params: { item: '🌟', target: 15, time: 40, speed: 1.2 } },
    { id: 't16', fairy: 'f08', type: 'fetch', title: '送舞鞋', reward: 25, requires: null,
      desc: '小舞的舞鞋放在衣帽間，找到後帶回舞廳給小舞。',
      params: { item: { emoji: '🩰', name: '舞鞋' }, findIn: 'closet', deliverTo: 'f08' } },
    // 夢夢（公主的房間）：FETCH、MEMORY
    { id: 't17', fairy: 'f09', type: 'fetch', title: '找小熊', reward: 25, requires: null,
      desc: '夢夢的小熊不見了，好像掉在舞廳！找到後帶回公主的房間給夢夢。',
      params: { item: { emoji: '🧸', name: '小熊' }, findIn: 'ballroom', deliverTo: 'f09' } },
    { id: 't18', fairy: 'f09', type: 'memory', title: '好夢翻翻樂', reward: 20, requires: null,
      desc: '月亮、星星、雲朵⋯⋯找出一樣的卡片。',
      params: { symbols: ['🌙', '⭐', '☁️', '🧸', '🛏️', '🌈'], pairs: 6 } },
    // 絲絲（衣帽間）：FETCH、STAR
    { id: 't19', fairy: 'f10', type: 'fetch', title: '找緞帶', reward: 25, requires: null,
      desc: '絲絲需要一條漂亮的緞帶，圖書室的書架上好像有，找到後帶回衣帽間。',
      params: { item: { emoji: '🎀', name: '緞帶' }, findIn: 'library', deliverTo: 'f10' } },
    { id: 't20', fairy: 'f10', type: 'catch', title: '接亮片星星', reward: 30, requires: null,
      desc: '亮片星星從天而降，接住 18 顆。',
      params: { item: '✨', target: 18, time: 40, speed: 1.2 } },
  ];

  /* ---------- 家具目錄：9 間 × 6 件 = 54 件（emoji 圖示，單價 10–60） ----------
   * rooms：專屬的房間 type（每件只屬於一間）；size：顯示大小倍率
   * 房間完成條件 = 該房 6 件全部擺放在該房間內
   */
  const FURNITURE = [
    // 廚房
    { id: 'k_stove', name: '大爐灶', emoji: '🍲', price: 50, rooms: ['kitchen'], size: 1.2 },
    { id: 'k_table', name: '料理桌', emoji: '🥣', price: 35, rooms: ['kitchen'], size: 1.05 },
    { id: 'k_fridge', name: '冰箱櫃', emoji: '🧊', price: 55, rooms: ['kitchen'], size: 1.25 },
    { id: 'k_jam', name: '果醬架', emoji: '🍯', price: 20, rooms: ['kitchen'], size: 0.9 },
    { id: 'k_pot', name: '吊鍋', emoji: '🍳', price: 25, rooms: ['kitchen'], size: 0.95 },
    { id: 'k_basket', name: '花籃', emoji: '🧺', price: 15, rooms: ['kitchen'], size: 0.9 },
    // 花園
    { id: 'g_fountain', name: '許願噴泉', emoji: '⛲', price: 60, rooms: ['garden'], size: 1.35 },
    { id: 'g_bench', name: '花園長椅', emoji: '🪑', price: 30, rooms: ['garden'], size: 1.05 },
    { id: 'g_rose', name: '玫瑰花叢', emoji: '🌹', price: 20, rooms: ['garden'], size: 0.95 },
    { id: 'g_tree', name: '小樹', emoji: '🌳', price: 40, rooms: ['garden'], size: 1.3 },
    { id: 'g_bunny', name: '小白兔雕像', emoji: '🐇', price: 25, rooms: ['garden'], size: 0.9 },
    { id: 'g_lantern', name: '花園燈', emoji: '🏮', price: 15, rooms: ['garden'], size: 0.95 },
    // 餐廳
    { id: 'd_table', name: '長餐桌', emoji: '🍽️', price: 55, rooms: ['dining'], size: 1.3 },
    { id: 'd_chair', name: '絨布餐椅', emoji: '💺', price: 20, rooms: ['dining'], size: 0.95 },
    { id: 'd_candle', name: '燭台', emoji: '🕯️', price: 12, rooms: ['dining'], size: 0.85 },
    { id: 'd_cake', name: '蛋糕架', emoji: '🎂', price: 30, rooms: ['dining'], size: 1 },
    { id: 'd_vase', name: '花瓶', emoji: '🏺', price: 25, rooms: ['dining'], size: 0.95 },
    { id: 'd_lamp', name: '餐廳吊燈', emoji: '💡', price: 45, rooms: ['dining'], size: 1 },
    // 魔法實驗室
    { id: 'l_cauldron', name: '魔法大鍋', emoji: '🫕', price: 55, rooms: ['lab'], size: 1.2 },
    { id: 'l_shelf', name: '藥水架', emoji: '⚗️', price: 40, rooms: ['lab'], size: 1.1 },
    { id: 'l_crystal', name: '水晶球', emoji: '🔮', price: 45, rooms: ['lab'], size: 1 },
    { id: 'l_book', name: '咒語書', emoji: '📕', price: 20, rooms: ['lab'], size: 0.9 },
    { id: 'l_owl', name: '貓頭鷹', emoji: '🦉', price: 30, rooms: ['lab'], size: 0.95 },
    { id: 'l_broom', name: '魔法掃帚', emoji: '🧹', price: 15, rooms: ['lab'], size: 1 },
    // 圖書室
    { id: 'b_shelf', name: '大書櫃', emoji: '📚', price: 55, rooms: ['library'], size: 1.3 },
    { id: 'b_desk', name: '閱讀桌', emoji: '📖', price: 30, rooms: ['library'], size: 1 },
    { id: 'b_globe', name: '地球儀', emoji: '🌍', price: 30, rooms: ['library'], size: 1 },
    { id: 'b_ladder', name: '書梯', emoji: '🪜', price: 25, rooms: ['library'], size: 1.15 },
    { id: 'b_sofa', name: '軟綿綿沙發', emoji: '🛋️', price: 40, rooms: ['library'], size: 1.2 },
    { id: 'b_scroll', name: '古老卷軸', emoji: '📜', price: 15, rooms: ['library'], size: 0.85 },
    // 音樂室
    { id: 'm_piano', name: '白色鋼琴', emoji: '🎹', price: 60, rooms: ['music'], size: 1.3 },
    { id: 'm_harp', name: '豎琴', emoji: '🪕', price: 45, rooms: ['music'], size: 1.1 },
    { id: 'm_drum', name: '小鼓', emoji: '🥁', price: 25, rooms: ['music'], size: 0.95 },
    { id: 'm_violin', name: '小提琴', emoji: '🎻', price: 35, rooms: ['music'], size: 1 },
    { id: 'm_stand', name: '樂譜架', emoji: '🎼', price: 12, rooms: ['music'], size: 0.9 },
    { id: 'm_sax', name: '金色薩克斯風', emoji: '🎷', price: 40, rooms: ['music'], size: 1 },
    // 舞廳
    { id: 'p_ball', name: '閃亮彩球', emoji: '🪩', price: 50, rooms: ['ballroom'], size: 1.05 },
    { id: 'p_chandelier', name: '水晶吊燈', emoji: '💎', price: 60, rooms: ['ballroom'], size: 1.1 },
    { id: 'p_masks', name: '假面架', emoji: '🎭', price: 25, rooms: ['ballroom'], size: 0.95 },
    { id: 'p_shoes', name: '舞鞋架', emoji: '🩰', price: 15, rooms: ['ballroom'], size: 0.9 },
    { id: 'p_mirror', name: '大鏡子', emoji: '🪞', price: 45, rooms: ['ballroom'], size: 1.25 },
    { id: 'p_flowers', name: '花拱門', emoji: '💐', price: 35, rooms: ['ballroom'], size: 1.1 },
    // 公主的房間
    { id: 'r_bed', name: '公主大床', emoji: '🛏️', price: 60, rooms: ['princess'], size: 1.4 },
    { id: 'r_desk', name: '書桌', emoji: '🖋️', price: 30, rooms: ['princess'], size: 1 },
    { id: 'r_vanity', name: '梳妝台', emoji: '💄', price: 40, rooms: ['princess'], size: 1.05 },
    { id: 'r_wardrobe', name: '大衣櫃', emoji: '🚪', price: 50, rooms: ['princess'], size: 1.25 },
    { id: 'r_rug', name: '粉紅地毯', emoji: '🧶', price: 20, rooms: ['princess'], size: 1.1 },
    { id: 'r_lamp', name: '星星吊燈', emoji: '🪔', price: 25, rooms: ['princess'], size: 0.9 },
    // 衣帽間
    { id: 'c_rack', name: '洋裝展示架', emoji: '👗', price: 40, rooms: ['closet'], size: 1.15 },
    { id: 'c_shoes', name: '高跟鞋櫃', emoji: '👠', price: 30, rooms: ['closet'], size: 0.95 },
    { id: 'c_hats', name: '帽子架', emoji: '👒', price: 20, rooms: ['closet'], size: 0.95 },
    { id: 'c_jewel', name: '首飾盒', emoji: '💍', price: 35, rooms: ['closet'], size: 0.85 },
    { id: 'c_coats', name: '外套架', emoji: '🧥', price: 30, rooms: ['closet'], size: 1.1 },
    { id: 'c_mirror', name: '試衣鏡', emoji: '🪞', price: 45, rooms: ['closet'], size: 1.2 },
    // 套裝收藏獎勵裝飾（Round 4）：不在商店販售（shop:false），可放進任何一間可進入的房間；不計入「房間完成」的 6 件
    { id: 'deco_series_a', name: '星光水晶噴泉', emoji: '⛲', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_series_b', name: '玫瑰花園鞦韆亭', emoji: '🌹', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_grand', name: '夢幻旋轉木馬王座', emoji: '🎠', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_series_c', name: '糖果花園涼亭', emoji: '🍭', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_series_d', name: '月光天鵝噴泉', emoji: '🦢', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_series_g', name: '聖誕音樂盒', emoji: '🎵', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.05 },
    { id: 'deco_series_f', name: '初雪水晶球', emoji: '❄️', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.05 },
    { id: 'deco_series_e', name: '皇家寶石王座', emoji: '💎', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
    { id: 'deco_final', name: '魔法城堡星願水晶塔', emoji: '🔮', price: 0, shop: false, rooms: PLAY_ROOMS.map((r) => r.type), size: 1.35 },
  ];

  /* ---------- 衣物：7 類 × 6 款式 × 5 顏色 = 210 件 ----------
   * slot：穿在哪個位置（skirt / pants 共用 bottom，一次只能穿一件）
   * main：主服裝，決定公主圖卡用哪張 heroine 插畫（紗衣穿上時改用 veil 圖卡）
   * heroine：manifest.heroine 的 styleId（裙子 daily/ballgown/magical 輪替、褲子 explorer、紗衣 veil）
   * 睡衣（sleepwear）：待在 CONFIG.sleepRoom 時圖卡自動換成睡衣款（只是顯示，不影響穿著）
   */
  const CLOTHING_COLORS = [
    { id: 0, name: '原色', hex: '#f7c6d9', filter: 'none' },
    { id: 1, name: '天空藍', hex: '#a9d4f5', filter: 'hue-rotate(190deg) saturate(1.25)' },
    { id: 2, name: '薰衣草紫', hex: '#cdb6ef', filter: 'hue-rotate(250deg) saturate(1.2)' },
    { id: 3, name: '薄荷綠', hex: '#a8e3c8', filter: 'hue-rotate(120deg) saturate(1.2) brightness(1.04)' },
    { id: 4, name: '蜜糖金', hex: '#f4d27a', filter: 'hue-rotate(35deg) saturate(1.5) brightness(1.08)' },
  ];
  const COLOR_PRICE = [0, 5, 5, 5, 10];

  const CLOTHING_CATEGORIES = [
    { id: 'skirt', name: '裙子', icon: '👗', slot: 'bottom', main: true, styles: [
      { name: '日常洋裝', icon: '👗', heroine: 'daily', isDefault: true, charm: 10, price: 30 },
      { name: '舞會禮服', icon: '👸', heroine: 'ballgown', charm: 14, price: 50 },
      { name: '魔法少女裙', icon: '🪄', heroine: 'magical', charm: 14, price: 45 },
      { name: '花邊洋裝', icon: '🌸', heroine: 'daily', charm: 12, price: 40 },
      { name: '星空長裙', icon: '🌌', heroine: 'ballgown', charm: 16, price: 55 },
      { name: '星星短裙', icon: '⭐', heroine: 'magical', charm: 12, price: 40 },
    ] },
    { id: 'pants', name: '褲子', icon: '👖', slot: 'bottom', main: true, styles: [
      { name: '探險寬褲', icon: '🧭', heroine: 'explorer', charm: 10, price: 30 },
      { name: '吊帶褲', icon: '👖', heroine: 'explorer', charm: 8, price: 25 },
      { name: '騎士馬褲', icon: '🐴', heroine: 'explorer', charm: 10, price: 35 },
      { name: '燈籠褲', icon: '🏮', heroine: 'explorer', charm: 10, price: 30 },
      { name: '喇叭褲', icon: '🌈', heroine: 'explorer', charm: 12, price: 35 },
      { name: '小短褲', icon: '🩳', heroine: 'explorer', charm: 8, price: 20 },
    ] },
    { id: 'gauze', name: '紗衣', icon: '🥻', slot: 'gauze', styles: [
      { name: '薄紗披肩', icon: '🥻', heroine: 'veil', charm: 8, price: 25 },
      { name: '蝴蝶翅膀紗', icon: '🦋', heroine: 'veil', charm: 12, price: 40 },
      { name: '星光斗篷', icon: '✨', heroine: 'veil', charm: 14, price: 45 },
      { name: '花瓣紗衣', icon: '🌺', heroine: 'veil', charm: 12, price: 40 },
      { name: '雲朵罩衫', icon: '☁️', heroine: 'veil', charm: 10, price: 30 },
      { name: '月光長紗', icon: '🌙', heroine: 'veil', charm: 16, price: 50 },
    ] },
    { id: 'crown', name: '皇冠', icon: '👑', slot: 'crown', styles: [
      { name: '小皇冠', icon: '👑', charm: 6, price: 20 },
      { name: '花冠', icon: '💐', charm: 8, price: 25 },
      { name: '星星頭冠', icon: '⭐', charm: 10, price: 35 },
      { name: '蝴蝶結髮冠', icon: '🎀', charm: 8, price: 25 },
      { name: '月亮頭冠', icon: '🌙', charm: 12, price: 40 },
      { name: '鑽石后冠', icon: '💎', charm: 16, price: 60 },
    ] },
    { id: 'necklace', name: '項鍊', icon: '📿', slot: 'necklace', styles: [
      { name: '珍珠項鍊', icon: '📿', charm: 6, price: 20 },
      { name: '愛心墜鍊', icon: '💖', charm: 8, price: 25 },
      { name: '星月項鍊', icon: '🌟', charm: 10, price: 30 },
      { name: '貝殼項鍊', icon: '🐚', charm: 8, price: 25 },
      { name: '花環項鍊', icon: '🌼', charm: 8, price: 25 },
      { name: '寶石項鍊', icon: '💎', charm: 12, price: 45 },
    ] },
    { id: 'earrings', name: '耳環', icon: '✨', slot: 'earrings', styles: [
      { name: '珍珠耳環', icon: '⚪', charm: 5, price: 15 },
      { name: '愛心耳環', icon: '💗', charm: 6, price: 20 },
      { name: '星星耳環', icon: '⭐', charm: 6, price: 20 },
      { name: '花朵耳環', icon: '🌷', charm: 6, price: 20 },
      { name: '月亮耳環', icon: '🌙', charm: 8, price: 25 },
      { name: '鑽石耳環', icon: '💎', charm: 10, price: 35 },
    ] },
    { id: 'bracelet', name: '手環', icon: '💫', slot: 'bracelet', styles: [
      { name: '串珠手環', icon: '📿', charm: 5, price: 15 },
      { name: '緞帶手環', icon: '🎀', charm: 6, price: 20 },
      { name: '花朵手環', icon: '🌺', charm: 6, price: 20 },
      { name: '金色手環', icon: '💛', charm: 8, price: 25 },
      { name: '水晶手環', icon: '🔮', charm: 8, price: 30 },
      { name: '星星手環', icon: '✨', charm: 10, price: 30 },
    ] },
  ];
  const CLOTHING_SLOTS = [
    { id: 'bottom', name: '裙子／褲子', required: true },
    { id: 'gauze', name: '紗衣' },
    { id: 'crown', name: '皇冠' },
    { id: 'necklace', name: '項鍊' },
    { id: 'earrings', name: '耳環' },
    { id: 'bracelet', name: '手環' },
  ];

  // 產生 210 件衣物：id = `${類別}-${款式序}-${顏色序}`
  const CLOTHING_ITEMS = [];
  let mainStyleIndex = 0;
  CLOTHING_CATEGORIES.forEach((cat) => {
    cat.styles.forEach((style, s) => {
      style.index = s;
      if (cat.main) style.mainIndex = mainStyleIndex++;
      CLOTHING_COLORS.forEach((color, c) => {
        CLOTHING_ITEMS.push({
          id: `${cat.id}-${s}-${c}`,
          cat: cat.id,
          slot: cat.slot,
          main: !!cat.main,
          style: s,
          color: c,
          name: c === 0 ? style.name : `${color.name}${style.name}`,
          icon: style.icon,
          hex: color.hex,
          filter: color.filter,
          price: style.price + COLOR_PRICE[c],
          charm: style.charm + (c > 0 ? 2 : 0),
        });
      });
    });
  });

  /* ---------- 神秘巫師 ----------
   * when：出現條件（tasksDone 完成任務數 / roomsDone 完成房間數）
   * kind：greet 打招呼、riddle 謎題、gift 贈禮、finale 結局
   */
  const WIZARD = {
    name: '星霧巫師',
    emoji: '🧙',
    appearChance: 0.4, // 有待觸發事件時，每次進入房間出現的機率
    events: [
      { id: 'w1', when: { tasksDone: 3 }, kind: 'greet',
        lines: ['呵呵呵⋯⋯新來的小公主啊。', '我是住在城堡裡的星霧巫師。妳願意幫助妖精們，真是善良的孩子。', '這點小心意，收下吧。'],
        reward: { gold: 20 } },
      { id: 'w2', when: { tasksDone: 6 }, kind: 'riddle',
        lines: ['又見面了，小公主。', '回答我的謎題，就送妳一件魔法紗衣。'],
        riddle: { q: '白天睡覺、晚上出來，一閃一閃亮晶晶。我是誰？', options: ['⭐ 星星', '☀️ 太陽', '🐱 小貓'], answer: 0 },
        reward: { magic: 8, clothing: 'gauze-2-2' } },
      { id: 'w3', when: { roomsDone: 2 }, kind: 'gift',
        lines: ['城堡變漂亮了呢⋯⋯我都看到了。', '這頂頭冠，是給認真布置城堡的公主的禮物。'],
        reward: { magic: 5, clothing: 'crown-4-2' } },
      { id: 'w4', when: { tasksDone: 10 }, kind: 'riddle',
        lines: ['嘿嘿，再來一題吧！'],
        riddle: { q: '什麼東西有四隻腳，卻從來不會走路？', options: ['🐶 小狗', '🪑 椅子', '🐢 烏龜'], answer: 1 },
        reward: { gold: 30, magic: 8 } },
      { id: 'w5', when: { roomsDone: 5 }, kind: 'riddle',
        lines: ['妳已經布置好一半的城堡了！', '最後一個謎題，答對了有特別的禮物喔。'],
        riddle: { q: '雨停了，天空出現一座七種顏色的橋，那是什麼？', options: ['🌈 彩虹', '☁️ 雲', '🌙 月亮'], answer: 0 },
        reward: { magic: 10, clothing: 'necklace-5-2' } },
      { id: 'w6', when: { tasksDone: 16 }, kind: 'gift',
        lines: ['妖精們都說，妳是最棒的公主。', '我把我最珍貴的星光，變成這條裙子送給妳。'],
        reward: { magic: 10, clothing: 'skirt-3-2' } },
      { id: 'w7', when: { roomsDone: 9 }, kind: 'finale',
        lines: ['整座城堡都醒過來了⋯⋯', '其實，我就是很久很久以前，守護這座城堡的魔法師。', '謝謝妳，小公主。城堡的未來就交給妳了！'],
        reward: { gold: 100, magic: 10 } },
    ],
  };

  /* ---------- 劇情與說明文字 ---------- */
  const STORY = {
    // {name} 會換成「名字＋公主」
    intro: [
      { emoji: '🏰', text: '很久很久以前，在雲朵的上面，有一座沉睡的魔法城堡。' },
      { emoji: '💌', text: '有一天，{name}收到一封閃閃發亮的信：「魔法城堡的新主人，就是妳！」' },
      { emoji: '🧚', text: '可是城堡裡空蕩蕩的⋯⋯十位小妖精飛過來說：「公主，可以幫幫我們嗎？」' },
      { emoji: '✨', text: '幫妖精完成任務、賺金幣、布置九個房間，讓城堡重新閃閃發光吧！聽說⋯⋯城堡裡還住著一位神秘的巫師喔。' },
    ],
    ending: [
      { emoji: '🎉', text: '九個房間全部布置完成了！整座城堡都在閃閃發光！' },
      { emoji: '🧚', text: '十位妖精手牽著手，在大廳裡開心地跳起舞來。' },
      { emoji: '🌈', text: '天空出現一道大大的彩虹⋯⋯「{name}，謝謝妳！」' },
      { emoji: '👑', text: '從今以後，這座魔法城堡就是妳永遠的家。（彩蛋：仔細看看衣櫥，巫師留下了特別的禮物！）' },
    ],
    help: [
      { icon: '👑', text: '蓋比歐王子和安琪拉公主會來城堡出題。點右下角的訪客，答對就能收到小物，只有在皇家小學堂，每答對 3 題就能得到一套沒收集過的節慶套裝，直到集滿！' },
      { icon: '💌', text: '打開「來信」，幫妖精完成心願。每封回信都有 35 枚金幣，還有一小段故事！' },
      { icon: '🏰', text: '按金幣旁的「收合」放大房間。布置好第一間房，就能領養一隻寵物。' },
      { icon: '🧚', text: '點房間裡的妖精，可以接任務、玩小遊戲，完成就能拿到金幣。' },
      { icon: '🛒', text: '用金幣在「家具店」買家具（每件只買一次），家具會先放進「收納箱」。' },
      { icon: '📦', text: '打開收納箱，點一下家具就會擺進現在的房間（大廳走廊不能擺家具喔）。' },
      { icon: '👆', text: '用手指按住家具拖曳可以移動，放得越後面越小；拖到下方「收納」區，或點家具再按「收納」，就能收回箱子。' },
      { icon: '⭐', text: '把一個房間的 6 件專屬家具全部擺好，就會「布置完成」，妖精會送妳特別的禮物！' },
      { icon: '⬆️', text: '左右箭頭換房間；在大廳走廊可以上樓，二樓、三樓用樓梯按鈕上下。點上方的房間名稱可以打開城堡地圖。' },
      { icon: '👗', text: '穿著套裝時，點公主圖卡可以放大欣賞，再點「打開衣櫥」換裝。' },
      { icon: '💾', text: '遊戲會自動存檔。「設定」可以手動存檔，回到標題就能切換公主或備份。' },
    ],
  };

  /* ---------- 家具圖片縮放（選用欄位 scale，預設 1） ----------
   * 家具圖是方形、物件已裁切置中；預設顯示寬度約為場景寬的 24%。
   * 寬大的家具放大、小東西縮小，房間才不會雜亂。可直接改這張表或在 FURNITURE 項目上寫 scale。 */
  const FURNITURE_SCALE = {
    d_table: 1.5, m_piano: 1.3, r_bed: 1.3, r_wardrobe: 1.3, b_shelf: 1.25, k_fridge: 1.15, g_fountain: 1.2, g_tree: 1.2,
    l_cauldron: 1.0, b_sofa: 1.15, g_bench: 1.1, p_mirror: 1.0, r_rug: 1.2, k_stove: 1.05,
    d_candle: 0.5, b_scroll: 0.5, k_jam: 0.6, k_basket: 0.7, p_shoes: 0.7, l_book: 0.6, m_stand: 0.7, c_hats: 0.8,
    c_jewel: 0.6, d_vase: 0.7, g_lantern: 0.7, r_lamp: 0.7, d_cake: 0.7, g_rose: 0.8, l_broom: 0.8, k_pot: 0.85,
    l_crystal: 0.75, b_globe: 0.75, p_masks: 0.8, m_drum: 0.8, m_sax: 0.85, c_shoes: 0.8, g_bunny: 0.7, l_owl: 0.7,
  };
  FURNITURE.forEach((f) => { if (f.scale == null) f.scale = FURNITURE_SCALE[f.id] || 1; });

  /* ---------- UI 插畫圖示對照（docs/UI_ICON_MAP.md；整個遊戲只有這一處）----------
   * emoji → manifest.ui 的 id。rooms／tasks／fairies 用各自 id 對應（同一個 emoji 在不同地方意思不同）。
   * 衣物分頁：ui_tab_<類別id>；衣物款式色塊：ui_style_<類別id>_<款式序 0–5>（程式內組字串）。 */
  const UI_ICON = {
    emoji: {
      '🛒': 'ui_nav_shop', '📦': 'ui_nav_storage', '👗': 'ui_nav_clothes_shop', '🪞': 'ui_nav_wardrobe', '💾': 'ui_nav_save', '⚙️': 'ui_nav_settings',
      '💖': 'ui_stat_charm', '🏠': 'ui_stat_decor', '✨': 'ui_stat_magic', '🪙': 'ui_coin', '👑': 'ui_crown', '👸': 'ui_princess',
      '🗺️': 'ui_map', '📍': 'ui_pin', '❗': 'ui_alert', '✅': 'ui_check', '✔': 'ui_check', '❌': 'ui_cross', '✕': 'ui_close',
      '🪑': 'ui_furniture', '↔️': 'ui_flip', '◀': 'ui_arrow_left', '▶': 'ui_arrow_right', '⬆': 'ui_arrow_up', '⬆️': 'ui_arrow_up', '⬇': 'ui_arrow_down',
      '🏰': 'ui_castle', '🏆': 'ui_trophy', '👆': 'ui_hand', '🔒': 'ui_lock', '🔍': 'ui_search', '🎁': 'ui_gift', '📭': 'ui_empty_box',
      '🎉': 'ui_party', '🔄': 'ui_restart', '🔁': 'ui_restart', '❓': 'ui_help', '❔': 'ui_question', '🧙': 'ui_wizard', '🔮': 'ui_crystal',
      '🧚': 'ui_fairy', '😢': 'ui_sad', '⏱': 'ui_timer', '🎯': 'ui_target', '💡': 'ui_bulb', '👀': 'ui_eyes', '🍲': 'ui_pot',
      '🐱': 'ui_riddle_cat', '🐶': 'ui_riddle_dog', '🐢': 'ui_riddle_turtle', '🎲': 'ui_dice', '💫': 'ui_dizzy', '💗': 'ui_heart_pink',
      '🔴': 'ui_dot_red', '🟡': 'ui_dot_yellow', '🔵': 'ui_dot_blue', '🟢': 'ui_dot_green',
    },
    rooms: {
      hall: 'ui_castle', kitchen: 'ui_room_kitchen', garden: 'ui_room_garden', dining: 'ui_room_dining', lab: 'ui_room_lab', library: 'ui_room_library',
      music: 'ui_room_music', ballroom: 'ui_room_ballroom', princess: 'ui_room_princess', closet: 'ui_room_closet',
    },
    tasks: { fetch: 'ui_task_fetch', catch: 'ui_task_catch', memory: 'ui_task_memory', potion: 'ui_task_potion', mix: 'ui_task_mix', sequence: 'ui_task_sequence' },
    fairies: { f01: 'ui_fairy_01', f02: 'ui_fairy_02', f03: 'ui_fairy_03', f04: 'ui_fairy_04', f05: 'ui_fairy_05', f06: 'ui_fairy_06', f07: 'ui_fairy_07', f08: 'ui_fairy_08', f09: 'ui_fairy_09', f10: 'ui_fairy_10' },
  };

  /* ---------- 首飾畫在公主圖卡上的位置（抄自 docs/HEROINE_JEWELRY_TABLE.md） ----------
   * key = heroine 款式 key；數字都是「公主圖片」的百分比：x,y = 首飾圖中心，w = 首飾圖寬度佔圖片寬的 %；
   * 耳環 dx：左耳中心 = x - dx、右耳 = x + dx。繪製順序（下→上）：necklace、crown、earrings、bracelet。 */
  const HEROINE_JEWELRY = {
    daily: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 47, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 39, y: 45, w: 6 } },
    ballgown: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 48, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 41, y: 45, w: 6 } },
    magical: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 49, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 71, y: 47, w: 6 } },
    explorer: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 48, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 45, y: 41, w: 6 } },
    sleepwear: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 49, y: 23, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 37, y: 36, w: 6 } },
    veil: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 48, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 46, y: 46, w: 6 } },
    // 套裝圖卡（sets.cards）專用，初始值 = daily；獨立一個 key，之後可單獨微調
    festive: { crown: { x: 49, y: 6, w: 12 }, necklace: { x: 49, y: 21.5, w: 10 }, earrings: { x: 49, y: 17, w: 3.5, dx: 6.5 }, bracelet: { x: 44, y: 44.5, w: 6 } },
    set: { crown: { x: 49, y: 8, w: 16 }, necklace: { x: 47, y: 22.5, w: 14 }, earrings: { x: 49, y: 19.5, w: 4.5, dx: 6.3 }, bracelet: { x: 39, y: 45, w: 6 } },
  };

  /* ---------- emoji → 小遊戲圖示 id（manifest.icons 的 key；涵蓋 TASKS 用到的所有 emoji） ----------
   * 邏輯上仍以 emoji 字串為準（比對、data 屬性），只有「顯示」會換成圖片；沒有圖就顯示 emoji。 */
  const ICON_MAP = {
    '⭐': 'star', '🌟': 'glitterstar', '✨': 'sparkle', '🌸': 'petal', '🌙': 'moon', '☁️': 'cloud', '🌈': 'rainbow', '☀️': 'sun',
    '💧': 'droplet', '🔥': 'fire', '❄️': 'snowflake', '🌱': 'seed', '♨️': 'steam', '🧊': 'ice', '💨': 'wind', '☄️': 'comet',
    '🍅': 'tomato', '🥕': 'carrot', '🍎': 'apple', '🧀': 'cheese', '🥚': 'egg', '🍓': 'strawberry',
    '🍴': 'fork', '🥄': 'spoon', '🍽️': 'plate', '🫖': 'teapot', '🥂': 'goblet', '🍰': 'cake', '🍯': 'honey', '🧅': 'onion', '🍄': 'mushroom', '🧺': 'basket',
    '🎵': 'note', '🎶': 'notes', '🎼': 'score', '🎤': 'mic',
    '📕': 'book_red', '📗': 'book_green', '📘': 'book_blue', '🖋️': 'pen', '📜': 'scroll', '🔖': 'bookmark', '💌': 'letter',
    '🩰': 'ballet_shoes', '🎀': 'ribbon', '🧸': 'teddy', '🛏️': 'bed', '🌹': 'rose',
    '🦎': 'lizard', '🪨': 'stone', '💖': 'potion_heart', '🌷': 'tulip',
  };

  /* ---------- Round 4：神秘套裝（docs/SPEC_R4_SETS.md）----------
   * pieces：取得套裝時一併送的 4 件配套首飾（既有衣物 id）。desc 一句暖心描述。
   * 所有數字都在 SETS_CONFIG（可自行調整）。 */
  const SETS = [
    { id: 'starlight', name: '星光夜曲', series: 'A', emoji: '🌌', colors: ['#d9d3f7', '#b9c8f0'],
      pieces: ['crown-2-2', 'necklace-2-2', 'earrings-2-2', 'bracelet-5-2'], desc: '把夜空裡的星星織進裙襬，走到哪裡都閃閃發亮。' },
    { id: 'pearl', name: '海洋珍珠', series: 'A', emoji: '🐚', colors: ['#d6f1f4', '#e6e0f7'],
      pieces: ['crown-0-1', 'necklace-3-1', 'earrings-0-1', 'bracelet-0-1'], desc: '像海浪輕輕唱歌，帶著溫柔的珍珠光澤。' },
    { id: 'snow', name: '雪晶女王', series: 'A', emoji: '❄️', colors: ['#e3f1fb', '#f1f4ff'],
      pieces: ['crown-5-1', 'necklace-5-1', 'earrings-5-1', 'bracelet-4-1'], desc: '雪花落在肩上，優雅又清涼的冬日女王。' },
    { id: 'rose', name: '玫瑰華爾滋', series: 'B', emoji: '🌹', colors: ['#fbd6e2', '#f6e3ee'],
      pieces: ['crown-1-0', 'necklace-1-0', 'earrings-1-0', 'bracelet-1-0'], desc: '隨著華爾滋轉圈圈，玫瑰花瓣輕輕飄落。' },
    { id: 'spring', name: '春花仙子', series: 'B', emoji: '🌸', colors: ['#dcf5d9', '#fde8f0'],
      pieces: ['crown-1-3', 'necklace-4-3', 'earrings-3-3', 'bracelet-2-3'], desc: '春天的花朵都來打招呼，帶來滿滿的好心情。' },
    // ---- Round 5：再 10 套（C 童話花園／D 月夜幻想／E 皇家璀璨）----
    { id: 'sakura', name: '櫻花公主', series: 'C', emoji: '🌸', colors: ['#fde0ea', '#f8c9dc'],
      pieces: ['crown-3-0', 'necklace-3-0', 'earrings-3-0', 'bracelet-2-0'], desc: '粉粉的櫻花瓣跟著裙襬一起飄，像春天在跳舞。' },
    { id: 'forest', name: '森林精靈', series: 'C', emoji: '🍄', colors: ['#d9f1d3', '#bfe3c0'],
      pieces: ['crown-2-3', 'necklace-5-3', 'earrings-5-3', 'bracelet-4-3'], desc: '綠葉、小蘑菇和螢火蟲，都是森林送給妳的禮物。' },
    { id: 'candy', name: '蜜糖馬卡龍', series: 'C', emoji: '🍬', colors: ['#fde3ef', '#e6e3fb'],
      pieces: ['crown-4-0', 'necklace-1-3', 'earrings-4-3', 'bracelet-1-3'], desc: '一層一層的粉彩小蛋糕裙，甜甜的好可愛。' },
    { id: 'swan', name: '月光天鵝', series: 'D', emoji: '🦢', colors: ['#f1ecfb', '#dcd3f2'],
      pieces: ['crown-0-2', 'necklace-0-2', 'earrings-3-2', 'bracelet-3-2'], desc: '羽毛般的輕紗在月光下閃閃發亮，優雅得像天鵝。' },
    { id: 'aurora', name: '極光仙子', series: 'D', emoji: '🌌', colors: ['#cdeee8', '#d9cdf3'],
      pieces: ['crown-5-2', 'necklace-5-2', 'earrings-0-2', 'bracelet-2-2'], desc: '綠色、紫色、粉色的極光在裙子上輕輕飄動。' },
    { id: 'mermaid', name: '人魚公主', series: 'D', emoji: '🧜‍♀️', colors: ['#c9e6f7', '#b6dcee'],
      pieces: ['crown-4-1', 'necklace-2-1', 'earrings-2-1', 'bracelet-3-1'], desc: '藍寶石亮片和貝殼，是大海送給公主的禮物。' },
    { id: 'gold', name: '黃金黎明', series: 'E', emoji: '👑', colors: ['#fbeec4', '#f3dc9c'],
      pieces: ['crown-3-4', 'necklace-2-4', 'earrings-2-4', 'bracelet-5-4'], desc: '像清晨第一道金色陽光，溫暖又閃耀。' },
    { id: 'amethyst', name: '紫晶皇后', series: 'E', emoji: '💜', colors: ['#e3d3f3', '#cdb6e6'],
      pieces: ['crown-3-2', 'necklace-1-2', 'earrings-1-2', 'bracelet-1-2'], desc: '紫色絲絨配上紫水晶，高貴又神祕。' },
    { id: 'phoenix', name: '鳳凰烈焰', series: 'E', emoji: '🔥', colors: ['#fcd5c4', '#f9e0a8'],
      pieces: ['crown-4-4', 'necklace-0-4', 'earrings-5-4', 'bracelet-0-4'], desc: '紅色到金色的羽毛一層一層，像火焰在跳舞。' },
    { id: 'rainbow', name: '彩虹寶石', series: 'E', emoji: '🌈', colors: ['#f6e4f4', '#dff0fb'],
      pieces: ['crown-2-0', 'necklace-4-0', 'earrings-4-0', 'bracelet-5-0'], desc: '七彩的寶石閃出一道道小彩虹，開心極了。' },
    { id: 'noel', name: '聖誕鈴聲', series: 'F', quizOnly: true, emoji: '🎄', colors: ['#ffe0db', '#fbecd1'],
      pieces: ['crown-0-0', 'necklace-1-0', 'earrings-2-0', 'bracelet-2-0'], desc: '紅絲絨滾上一圈白雪，轉個身，聖誕鈴聲就跟著響起。' },
    { id: 'ginger', name: '薑餅甜心', series: 'F', quizOnly: true, emoji: '🍪', colors: ['#ffedda', '#ffd6cd'],
      pieces: ['crown-3-0', 'necklace-0-0', 'earrings-1-0', 'bracelet-0-0'], desc: '粉紅格紋蝴蝶結下，薑餅人牽著手在裙襬上跳舞。' },
    { id: 'butterfly', name: '藍蝶晨曦', series: 'F', quizOnly: true, emoji: '🦋', colors: ['#d9f5fb', '#dcdefb'],
      pieces: ['crown-2-1', 'necklace-4-1', 'earrings-4-1', 'bracelet-4-1'], desc: '第一道晨光照進花園，藍蝴蝶悄悄停在裙上。' },
    { id: 'lantern', name: '元宵花燈', series: 'F', quizOnly: true, emoji: '🏮', colors: ['#ddf3df', '#ffe1cc'],
      pieces: ['crown-1-0', 'necklace-5-0', 'earrings-3-0', 'bracelet-3-0'], desc: '梅花開在碧綠的裙襬旁，小燈籠照亮了回城堡的路。' },
    { id: 'deer', name: '麋鹿小鈴鐺', series: 'G', quizOnly: true, emoji: '🦌', colors: ['#f3d7ae', '#fff7eb'],
      pieces: ['crown-3-0', 'necklace-1-0', 'earrings-2-0', 'bracelet-1-0'], desc: '戴上毛茸茸的麋鹿頭套，讓小鈴鐺帶路，一起去送禮物！' },
    { id: 'frost', name: '雪夜星願', series: 'G', quizOnly: true, emoji: '❄️', colors: ['#dfedff', '#99aed9'],
      pieces: ['crown-4-1', 'necklace-2-1', 'earrings-4-1', 'bracelet-4-1'], desc: '雪花飄落在深藍裙襬，平安夜的小村莊亮起一盞盞燈。' },
    { id: 'toy', name: '胡桃鉗舞會', series: 'G', quizOnly: true, emoji: '🎼', colors: ['#ffcfc0', '#ffefc4'],
      pieces: ['crown-2-0', 'necklace-0-0', 'earrings-0-0', 'bracelet-3-0'], desc: '金色編繩配上紅舞鞋，跟著胡桃鉗的旋律轉一圈！' },
  ];
  const QUIZ_SETS = SETS.filter(s => s.quizOnly);
  const DRAW_SETS = SETS.filter(s => !s.quizOnly);
  /* 系列收藏：集滿該系列的套裝，可領一次裝飾（deco_*，加入家具收納箱，可放進任何房間） */
  const SERIES = {
    A: { id: 'A', name: '夜與水之歌', sets: ['starlight', 'pearl', 'snow'], deco: 'deco_series_a', decoName: '星光水晶噴泉' },
    B: { id: 'B', name: '花之詩', sets: ['rose', 'spring'], deco: 'deco_series_b', decoName: '玫瑰花園鞦韆亭' },
    C: { id: 'C', name: '童話花園', sets: ['sakura', 'forest', 'candy'], deco: 'deco_series_c', decoName: '糖果花園涼亭' },
    D: { id: 'D', name: '月夜幻想', sets: ['swan', 'aurora', 'mermaid'], deco: 'deco_series_d', decoName: '月光天鵝噴泉' },
    E: { id: 'E', name: '皇家璀璨', sets: ['gold', 'amethyst', 'phoenix', 'rainbow'], deco: 'deco_series_e', decoName: '皇家寶石王座' },
    F: { id: 'F', name: '節慶奇遇', sets: ['noel', 'ginger', 'butterfly', 'lantern'], deco: 'deco_series_f', decoName: '初雪水晶球' },
    G: { id: 'G', name: '聖誕奇遇', sets: ['deer', 'frost', 'toy'], deco: 'deco_series_g', decoName: '聖誕音樂盒' },
    GRAND: { id: 'GRAND', name: '全套收藏家', sets: ['starlight', 'pearl', 'snow', 'rose', 'spring'], deco: 'deco_grand', decoName: '夢幻旋轉木馬王座' }, // 原本的 5 套
    FINAL: { id: 'FINAL', name: '傳說收藏家', sets: [], deco: 'deco_final', decoName: '魔法城堡星願水晶塔' }, // sets 在下面補成「原有 15 套」
  };
  SERIES.FINAL.sets = DRAW_SETS.map((s) => s.id);
  // 魔法鐘點／冷卻（Round 5）：每個小遊戲玩 plays 次後休息 lockMs
  const COOLDOWN_CONFIG = { plays: 5, lockMs: 5 * 60 * 1000 };
  // 英語小測驗（每個房間各一個，冷卻 key = "eng:<roomId>"）：每題答對 8 金幣，5 題全對 40 金幣
  /* ---------- v1.8：寵物與來訪公主（docs/SPEC_R6_PETS.md）----------
   * 寵物圖：assets/pets/<物種>_base.png（本體）、<物種>_<衣服id>.png（穿著那件的完整畫面，不是疊圖）。
   * 神秘禮服只能靠「和來訪公主玩撲克牌贏」取得；日常衣服來自完成房間。 */
  const PET_CONFIG = { roomGiftGoldWhenFull: 30, pokerGoldWhenFull: 50, visitChance: 0.2, visitCooldownMs: 15 * 60 * 1000, winsNeeded: 2 };
  const PET_SPECIES = [
    { id: 'pom', name: '博美', emoji: '🐶' },
    { id: 'cat', name: '波斯貓', emoji: '🐱' },
    { id: 'bunny', name: '兔子', emoji: '🐰' },
  ];
  const PET_CLOTHES = [
    { id: 'c_bow', name: '蝴蝶結', emoji: '🎀' },
    { id: 'c_cape', name: '小披風', emoji: '🧣' },
    { id: 'c_beanie', name: '針織帽', emoji: '🧶' },
    { id: 'c_flowers', name: '花花項圈', emoji: '🌸' },
    { id: 'c_vest', name: '條紋背心', emoji: '👕' },
    { id: 'c_wings', name: '迷你翅膀', emoji: '🦋' },
  ];
  const PET_MYSTERY = [
    { id: 'm_starmoon', name: '星月舞會', emoji: '🌙', desc: '像小星星和月亮一起跳舞的閃亮禮服。' },
    { id: 'm_roseduke', name: '玫瑰公爵', emoji: '🌹', desc: '帥氣的小公爵，胸前別著一朵玫瑰。' },
    { id: 'm_peach', name: '蜜桃甜心', emoji: '🍑', desc: '粉粉嫩嫩、甜得像蜜桃的可愛小洋裝。' },
    { id: 'm_snowelf', name: '雪國精靈', emoji: '❄️', desc: '雪花做成的小斗篷，穿上就像冬天的小精靈。' },
    { id: 'm_forest', name: '森林遊俠', emoji: '🍃', desc: '綠葉小披風，好像要去森林裡探險囉！' },
  ];
  /* 來訪公主（第二階段使用）：assets/visitors/visitor_N.png；名字和妖精不同 */
  const VISITORS = [
    { id: 'visitor_1', name: '紅玫公主', emoji: '🌹' },
    { id: 'visitor_2', name: '鈴蘭公主', emoji: '🔔' },
    { id: 'visitor_3', name: '向日葵公主', emoji: '🌻' },
    { id: 'visitor_4', name: '星夜公主', emoji: '🌟' },
  ];

  // dailyGoldCap：所有房間共用，每個台北（UTC+8）日曆日最多 300 金幣
  const ENGLISH_CONFIG = { questions: 5, goldPerCorrect: 8, plays: 5, lockMs: 300000, dailyGoldCap: 300 };
  const SETS_CONFIG = {
    ticketEvery: 3,        // 每完成 3 個任務得 1 張抽獎券
    drawCost: 200,         // 每抽一次的金幣（另外要 1 張券）
    setChance: 0.25,       // 抽到套裝的機率
    pity: 5,               // v1.8 起不再使用（已移除保底；只留著讓舊存檔的 pityMisses 欄位能正常載入）
    consolationGold: 30,   // 安慰獎金幣（另外 1 個小物）
    inviteEvery: 2,        // 開局 1 張舞會邀請函，之後每完成 2 個任務 +1
    charm: 20,             // 穿套裝時魅力 +20
    ball: {
      base: 30, setBonus: 25, ballgownBonus: 10, matchBonus: 9, otherNoSet: 3, otherWithSet: 2, fullBonus: 9, cap: 100,
      judges: 3, jitter: [-3, 0, 3], goldMult: 1.2, magicAt: 70, magic: 2, keepsakeAt: 60, starAt: 90,
      // 評審的短評（依分數分級，每級 3 種說法，語氣都是鼓勵）
      comments: {
        low: ['好可愛！', '好有精神的打扮呢～', '很有自己的風格喔！'],
        mid: ['真漂亮～', '好看好看，很適合妳！', '哇，閃閃發光呢～'],
        high: ['像真正的公主！', '太完美了，我們都看呆了！', '今晚的舞會女王就是妳！'],
      },
    },
  };
  /* 安慰獎小物（assets/keepsake/<id>.png） */
  const KEEPSAKES = [
    { id: 'kp_ribbon', name: '緞帶髮飾', emoji: '🎀' }, { id: 'kp_hairpin', name: '閃亮髮夾', emoji: '📎' },
    { id: 'kp_charm', name: '幸運小吊飾', emoji: '🔔' }, { id: 'kp_candy_jar', name: '糖果罐', emoji: '🍬' },
    { id: 'kp_dust_bag', name: '星塵小袋', emoji: '👝' }, { id: 'kp_clover', name: '四葉幸運草', emoji: '🍀' },
    { id: 'kp_music_box', name: '小音樂盒', emoji: '🎶' }, { id: 'kp_bunny', name: '兔兔玩偶', emoji: '🐰' },
    { id: 'kp_shell', name: '彩虹貝殼', emoji: '🐚' }, { id: 'kp_snow_globe', name: '雪花水晶球', emoji: '🔮' },
    { id: 'kp_pressed_flower', name: '押花書籤', emoji: '🌼' }, { id: 'kp_gloves', name: '蕾絲小手套', emoji: '🧤' },
    { id: 'kp_perfume', name: '花香小香水', emoji: '🧴' }, { id: 'kp_comb', name: '珍珠小梳子', emoji: '💎' },
    { id: 'kp_letter', name: '祕密小信封', emoji: '💌' }, { id: 'kp_teacup', name: '花朵小茶杯', emoji: '🍵' },
  ];

  /* ---------- 索引 ---------- */
  function indexBy(list) { const m = {}; list.forEach((x) => { m[x.id] = x; }); return m; }

  const DATA = {
    CONFIG, FLOORS, ROOM_TYPES, ROOMS, PLAY_ROOMS, FAIRIES, TASK_TYPES, TASKS, FURNITURE,
    CLOTHING: {
      categories: CLOTHING_CATEGORIES,
      colors: CLOTHING_COLORS,
      slots: CLOTHING_SLOTS,
      items: CLOTHING_ITEMS,
    },
    WIZARD, STORY, ICON_MAP, UI_ICON, HEROINE_JEWELRY,
    roomById: indexBy(ROOMS),
    fairyById: indexBy(FAIRIES),
    taskById: indexBy(TASKS),
    furnitureById: indexBy(FURNITURE),
    clothingById: indexBy(CLOTHING_ITEMS),
    categoryById: indexBy(CLOTHING_CATEGORIES),
    tasksByFairy: FAIRIES.reduce((m, f) => { m[f.id] = TASKS.filter((t) => t.fairy === f.id); return m; }, {}),
    fairiesByRoom: ROOMS.reduce((m, r) => { m[r.id] = FAIRIES.filter((f) => f.room === r.id); return m; }, {}),
    furnitureByRoom: PLAY_ROOMS.reduce((m, r) => { m[r.id] = FURNITURE.filter((f) => f.shop !== false && f.rooms.indexOf(r.type) >= 0); return m; }, {}),
    SETS, QUIZ_SETS, DRAW_SETS, SERIES, SETS_CONFIG, KEEPSAKES, COOLDOWN_CONFIG, ENGLISH_CONFIG,
    PET_CONFIG, PET_SPECIES, PET_CLOTHES, PET_MYSTERY, VISITORS,
    petSpeciesById: indexBy(PET_SPECIES),
    petClothById: indexBy(PET_CLOTHES),
    petMysteryById: indexBy(PET_MYSTERY),
    visitorById: indexBy(VISITORS),
    setById: indexBy(SETS),
    keepsakeById: indexBy(KEEPSAKES),
  };

  root.PG = root.PG || {};
  root.PG.DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
