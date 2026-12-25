/**
 * LINE 群組訂購小站（Google 試算表 + Apps Script）
 * 安裝方式請看 README.md
 */
// 名稱結尾有底線的函式，網頁端無法直接呼叫。商家功能一律要先通過 auth_()。
var TZ = 'Asia/Taipei';
var TABS = {
  orders: { name: '訂單', cols: ['訂單編號', '登記時間', '姓名', '商品', '數量', '小計', '狀態', '取貨日期', '取貨時間', '備註', '來源', '商品編號', '貼文編號', '取貨方式', '收件人', '電話', '地址'] },
  posts: { name: '貼文', cols: ['貼文編號', '標題', '說明', '賣法', '一組幾件', '一組價格', '收單時間', '狀態', '照片編號', '供貨', '分類', '海報原圖', '海報重點', '縮圖', '上架日'] },
  items: { name: '商品', cols: ['商品編號', '貼文編號', '代號', '品名', '價格', '單位', '限量', '優惠件數', '優惠價'] },
  settings: { name: '設定', cols: ['項目', '內容'] },
  photos: { name: '照片', cols: ['照片編號', '資料1', '資料2', '資料3', '資料4', '資料5', '資料6', '資料7', '資料8', '資料9'], hidden: true }
};
var NUM_COLS = ['數量', '小計', '價格', '限量', '一組幾件', '一組價格', '優惠件數', '優惠價'];
var NEW = '已登記', HERE = '已到貨', DONE = '已取貨', CANCEL = '已取消'; // 每張訂單只屬於一篇貼文
var CHUNK = 45000, PARTS = 9, PHOTO_MAX = CHUNK * PARTS; // 試算表一格最多 5 萬字，圖片要拆開存

/* ---------- 進入點 ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('LINE 訂購').addItem('設定商家密碼', 'setPassword').addToUi();
}

function setPassword() {
  var ui = SpreadsheetApp.getUi(); // 從網頁呼叫時這行會直接失敗，外人無法改密碼
  var r = ui.prompt('設定商家密碼', '請輸入至少 8 個字元：', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pw = r.getResponseText().trim();
  if (pw.length < 8) { ui.alert('密碼太短，請重新設定（至少 8 個字元）。'); return; }
  for (var k in TABS) sheet_(TABS[k]).getRange(1, 1, 1, TABS[k].cols.length).setValues([TABS[k].cols]); // 更新程式後，新欄位的標題也會補上
  var salt = Utilities.getUuid();
  // 換密碼時同時更換 epoch，舊的登入立即失效
  PropertiesService.getScriptProperties().setProperties({ salt: salt, hash: hash_(salt + pw), epoch: Utilities.getUuid() });
  ui.alert('設定完成。表單已建立，密碼已設定。');
}

function doGet(e) {
  var t = HtmlService.createTemplateFromFile('Index');
  t.page = e && e.parameter && e.parameter.page === 'admin' ? 'admin' : 'shop';
  t.post = e && e.parameter && /^\w{1,20}$/.test(e.parameter.p) ? e.parameter.p : ''; // 連結可以直接開到某項商品
  return t.evaluate().setTitle('線上登記').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 客人 ---------- */
function getShop() {
  return run_(function () {
    var cache = CacheService.getScriptCache(), hit = cache.get('shop');
    if (hit) return JSON.parse(hit);
    var s = settings_(), t = today_();
    s.dates = s.dates.filter(function (d) { return d >= t; });
    var out = { settings: s, posts: posts_(sold_()).filter(function (p) { p.hero = p.src; delete p.src; delete p.points; return p.on; }) };
    try { cache.put('shop', JSON.stringify(out), 20); } catch (err) { /* 太大就不快取 */ }
    return out;
  });
}

function getPhotos(ids) {
  return run_(function () {
    ids = (ids || []).slice(0, 8).map(String);
    var cache = CacheService.getScriptCache(), out = {}, miss = [];
    ids.forEach(function (id) {
      var n = Number(cache.get('ph:' + id) || 0), parts = [];
      for (var i = 0; i < n; i++) parts.push(cache.get('ph:' + id + ':' + i));
      if (n && parts.every(Boolean)) out[id] = parts.join(''); else miss.push(id);
    });
    if (miss.length) {
      var sh = sheet_(TABS.photos), n = sh.getLastRow() - 1;
      var keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues() : [];
      keys.forEach(function (k, i) {
        var id = String(k[0]);
        if (miss.indexOf(id) < 0) return;
        var parts = sh.getRange(i + 2, 2, 1, PARTS).getValues()[0].map(function (c) { return String(c).slice(1); }).filter(String);
        out[id] = parts.join('');
        parts.forEach(function (c, j) { cache.put('ph:' + id + ':' + j, c, 21600); });
        cache.put('ph:' + id, String(parts.length), 21600);
      });
    }
    return out;
  });
}

function placeOrder(req) {
  return run_(function () {
    return locked_(function () {
      var cache = CacheService.getScriptCache(), key = 'req:' + text_(req.requestId, 60);
      var again = cache.get(key);
      if (again) return JSON.parse(again); // 網路不穩重送時，不會變成兩筆
      var s = settings_(), posts = posts_(sold_());
      if (req.date && (!/^\d{4}-\d\d-\d\d$/.test(req.date) || req.date < today_() || s.dates.length && s.dates.indexOf(req.date) < 0)) fail_('此取貨日期已無法選擇，請重新選擇。');
      if (req.time && s.slots.indexOf(req.time) < 0) fail_('請重新選擇取貨時間。');
      if (req.method === '宅配') {
        if (!s.ship) fail_('目前未提供宅配，請改選自行取貨。');
        if (!text_(req.to, 30) || !/^[\d\s()+#-]{8,20}$/.test(text_(req.phone, 20)) || text_(req.addr, 120).length < 6) fail_('請完整填寫收件人、電話及地址。');
      }
      var orders = build_(req, '網頁', posts, function (p, it, qty) {
        if (!p.on || p.closed) fail_('「' + p.title + '」已收單。');
        if (it.left !== null && qty > it.left) fail_('「' + label_(p, it) + '」僅剩 ' + it.left + ' ' + it.unit + '。');
      });
      // 網頁上看到的金額和現在不同時，不默默改價
      if (Number(req.total) !== orders.reduce(function (a, o) { return a + o.total; }, 0)) fail_('價格已更新，請重新整理後再送出。');
      write_(orders, req);
      cache.put(key, JSON.stringify(orders), 21600); // 回傳與快取都不含電話、地址
      return orders;
    });
  });
}

/** 客人手機裡存著自己的訂單編號，用編號查目前狀態 */
function myOrders(codes) {
  return run_(function () {
    var want = index_((codes || []).slice(0, 30).map(function (c) { return { id: String(c) }; })), out = {};
    orderRows_().forEach(function (r) { if (want[r['訂單編號']]) out[r['訂單編號']] = r['狀態']; });
    return out;
  });
}

function cancelOrder(code) {
  return run_(function () {
    return locked_(function () {
      var rows = rowsOf_([code]), p = index_(posts_())[rows[0]['貼文編號']];
      var r = rows[0], early = p && p.supply === '現貨' && r['狀態'] === HERE && r['取貨方式'] !== '宅配' && (!r['取貨日期'] || r['取貨日期'] > today_());
      if (r['狀態'] !== NEW && !early) fail_('店家已開始處理此筆訂單，如需變更請與店家聯繫。');
      if (p && (p.closed || !p.on)) fail_('已收單，如需取消請與店家聯繫。');
      setCol_(rows, '狀態', CANCEL);
      return true;
    });
  });
}

/* ---------- 商家 ---------- */
function adminLogin(pw) {
  return run_(function () {
    var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
    if (!props.getProperty('hash')) fail_('尚未設定密碼，請至試算表上方選單「LINE 訂購」設定。');
    var bad = Number(cache.get('bad') || 0);
    if (bad >= 20) fail_('錯誤次數太多，請 10 分鐘後再試。');
    if (hash_(props.getProperty('salt') + String(pw)) !== props.getProperty('hash')) {
      cache.put('bad', String(bad + 1), 600);
      fail_('密碼錯誤。');
    }
    var token = Utilities.getUuid();
    cache.put('tk:' + token, props.getProperty('epoch'), 21600);
    return token;
  });
}

function adminData(token) {
  return run_(function () {
    auth_(token);
    var map = {}, list = [], since = Utilities.formatDate(new Date(Date.now() - 60 * 864e5), TZ, 'yyyy-MM-dd');
    orderRows_().forEach(function (r) {
      if (r['登記時間'] < since && r['狀態'] !== NEW && r['狀態'] !== HERE) return;
      var o = map[r['訂單編號']];
      if (!o) {
        o = map[r['訂單編號']] = { code: r['訂單編號'], name: r['姓名'], date: r['取貨日期'], time: r['取貨時間'], note: r['備註'], status: r['狀態'], source: r['來源'], post: r['貼文編號'], method: r['取貨方式'] === '宅配' ? '宅配' : '自取', to: r['收件人'], phone: r['電話'], addr: r['地址'], items: [], total: 0 };
        list.push(o);
      }
      o.items.push({ id: r['商品編號'], name: r['商品'], qty: r['數量'], sub: r['小計'] });
      o.total += r['小計'];
    });
    var url = '';
    try { url = ScriptApp.getService().getUrl() || ''; } catch (err) { /* 設定頁可手動貼網址 */ }
    return { today: today_(), url: url, settings: settings_(), orders: list, posts: posts_(sold_()) };
  });
}

function adminSavePost(token, p) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var all = posts_(sold_()), old = p.id ? index_(all)[p.id] : null, set = p.mode === '成組';
      if (p.id && !old) fail_('查無此貼文，請重新整理。');
      var rec = { '標題': text_(p.title, 60), '說明': text_(p.desc, 2000), '賣法': set ? '成組' : '單件', '一組幾件': '', '一組價格': '', '收單時間': p.deadline || '', '狀態': old && !old.on ? '下架' : '上架', '供貨': p.supply === '現貨' ? '現貨' : '預購', '分類': text_(p.cat, 10), '海報重點': text_(p.points, 120) };
      if (!rec['標題']) fail_('尚未填寫標題。貼上文案後將自動帶入，亦可自行輸入。');
      if (p.deadline && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.deadline)) fail_('收單時間格式錯誤。');
      if (set) { rec['一組幾件'] = num_(p.setSize, '一組幾件', 2, 99, true); rec['一組價格'] = num_(p.setPrice, '一組價格', 0, 1e6); }
      var items = p.items || [], codes = {};
      if (!items.length || items.length > 26) fail_('請至少保留一個款式（最多 26 個）。');
      var id = old ? old.id : id_('P'), had = index_(old ? old.items : []);
      var recs = items.map(function (it) {
        var code = items.length > 1 ? text_(it.code, 1).toUpperCase() : '', name = text_(it.name, 40), who = '「' + (name || code || rec['標題']) + '」的';
        if (items.length > 1 && (!/^[A-Z]$/.test(code) || codes[code])) fail_('每個款式須使用不同的英文代號（A、B、C…）。');
        codes[code] = 1;
        var bulk = !set && !blank_(it.bulkQty) || !set && !blank_(it.bulkPrice);
        return { '商品編號': had[it.id] ? it.id : id_('I'), '貼文編號': id, '代號': code, '品名': name, '價格': set ? '' : num_(it.price, who + '價格', 0, 1e6), '單位': text_(it.unit, 6) || '個',
          '限量': blank_(it.limit) ? '' : num_(it.limit, who + '限量', 0, 1e5, true), '優惠件數': bulk ? num_(it.bulkQty, who + '優惠件數', 2, 99, true) : '', '優惠價': bulk ? num_(it.bulkPrice, who + '優惠價', 0, 1e6) : '' };
      });
      var keep = index_(recs.map(function (r) { return { id: r['商品編號'] }; }));
      (old ? old.items : []).forEach(function (it) { if (!keep[it.id] && it.sold) fail_('「' + label_(old, it) + '」已有顧客登記，無法刪除。'); });
      var keepPic = function (x) { return x.data ? addPhoto_(x.data) : text_(x.id, 20); }, pics = (p.photos || []).slice(0, 4).map(keepPic).filter(String);
      rec['海報原圖'] = p.src ? keepPic(p.src) : ''; // 留著產品照片，之後改價格才能重做海報
      rec['縮圖'] = p.small ? keepPic(p.small) : ''; // 顧客頁列表用的小圖，不必載入整張海報
      rec['上架日'] = old ? old.since : today_(); // 新品專區依這一天計算
      rec['貼文編號'] = id; rec['照片編號'] = pics.join(',');
      if (old) put_(TABS.posts, old.row, [rec]); else append_(TABS.posts, [rec]);
      recs.forEach(function (r) { if (had[r['商品編號']]) put_(TABS.items, had[r['商品編號']].row, [r]); });
      var fresh = recs.filter(function (r) { return !had[r['商品編號']]; });
      if (fresh.length) append_(TABS.items, fresh);
      drop_(TABS.items, (old ? old.items : []).filter(function (it) { return !keep[it.id]; }).map(function (it) { return it.row; }));
      if (old) dropPhotos_(old.photos.concat(old.src || [], old.small || []).filter(function (x) { return pics.indexOf(x) < 0 && x !== rec['海報原圖'] && x !== rec['縮圖'] && !all.some(function (q) { return q.id !== id && (q.src === x || q.small === x || q.photos.indexOf(x) >= 0); }); }));
      return id;
    });
  });
}

function adminSetOn(token, id, on) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var p = index_(posts_())[id];
      if (!p) fail_('查無此貼文，請重新整理。');
      sheet_(TABS.posts).getRange(p.row, TABS.posts.cols.indexOf('狀態') + 1).setValue(on ? '上架' : '下架');
      return true;
    });
  });
}

function adminSaveSettings(token, s) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var dates = (s.dates || []).filter(function (d) { return /^\d{4}-\d\d-\d\d$/.test(d) && d >= today_(); }).sort();
      var slots = (s.slots || []).map(function (x) { return text_(x, 20); }).filter(String);
      var url = text_(s.url, 300);
      if (url && !/^https:\/\//.test(url)) fail_('訂購網址須以 https:// 開頭。');
      var recs = [['店名', text_(s.shop, 30)], ['公告', text_(s.notice, 200)], ['取貨地點', text_(s.place, 60)], ['取貨日期', dates.join(',')], ['取貨時間', slots.join(',')], ['訂購網址', url],
        ['宅配', s.ship ? '有' : '沒有'], ['運費', blank_(s.shipFee) ? '' : String(num_(s.shipFee, '運費', 0, 1e5))], ['滿額免運', blank_(s.shipFree) ? '' : String(num_(s.shipFree, '滿額免運', 0, 1e7))], ['宅配說明', text_(s.shipNote, 200)]]
        .map(function (a) { return { '項目': a[0], '內容': a[1] }; });
      put_(TABS.settings, 2, recs);
      return true;
    });
  });
}

function adminSetStatus(token, codes, status) {
  return run_(function () {
    auth_(token);
    if ([NEW, HERE, DONE, CANCEL].indexOf(status) < 0) fail_('狀態錯誤。');
    return locked_(function () { setCol_(rowsOf_(codes), '狀態', status); return true; });
  });
}

function adminSetDate(token, code, date) {
  return run_(function () {
    auth_(token);
    if (date && !/^\d{4}-\d\d-\d\d$/.test(date)) fail_('日期格式錯誤。');
    return locked_(function () { setCol_(rowsOf_([code]), '取貨日期', date || ''); return true; });
  });
}

/** 改成宅配或自取，順便填收件資料 */
function adminSetShip(token, code, m) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var rows = rowsOf_([code]), ship = m.method === '宅配';
      setCol_(rows, '取貨方式', ship ? '宅配' : '自取');
      setCol_(rows, '收件人', ship ? cell_(text_(m.to, 30)) : '');
      setCol_(rows, '電話', ship ? cell_(text_(m.phone, 20)) : '');
      setCol_(rows, '地址', ship ? cell_(text_(m.addr, 120)) : '');
      return true;
    });
  });
}

/** 讀截圖上的字：借用 Google 雲端硬碟的文字辨識，讀完立刻永久刪除暫存檔 */
function adminOcr(token, image) {
  return run_(function () {
    auth_(token);
    var m = /^data:(image\/(?:jpeg|png));base64,/.exec(String(image).slice(0, 40));
    if (!m || image.length > 2700000) fail_('圖片過大或格式不符，請更換圖片。');
    if (typeof Drive === 'undefined') fail_('尚未啟用圖片讀取功能，請依安裝說明貼上 appsscript.json。');
    var blob = Utilities.newBlob(Utilities.base64Decode(image.slice(m[0].length)), m[1], 'line-order-ocr');
    for (var i = 0; ; i++) {
      var id = null;
      try {
        id = Drive.Files.create({ name: 'line-order-ocr', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'zh', fields: 'id' }).id;
        return DocumentApp.openById(id).getBody().getText();
      } catch (e) {
        console.error('讀圖第 ' + (i + 1) + ' 次失敗：' + (e && e.message || e));
        if (/has not been used|is disabled|accessNotConfigured/i.test(e && e.message)) fail_('尚未啟用圖片讀取功能，請依安裝說明貼上 appsscript.json。');
        if (i >= 2) fail_('Google 圖片讀取服務目前忙碌，請於一至兩分鐘後點選「重新讀取」。');
        Utilities.sleep((i + 1) * 2500 + Math.floor(Math.random() * 1000));
      } finally {
        if (id) try { Drive.Files.remove(id); } catch (e2) { console.error('暫存檔沒刪掉：' + id); }
      }
    }
  });
}

/** 接龍匯入：店家已核對過，所以不擋收單時間與限量 */
function adminImport(token, requestId, list) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var cache = CacheService.getScriptCache(), key = 'req:' + text_(requestId, 60), orders = [];
      if (cache.get(key)) return Number(cache.get(key));
      if (!list || !list.length || list.length > 500) fail_('沒有可加入的資料。');
      var posts = posts_();
      list.forEach(function (o) {
        if (o.date && !/^\d{4}-\d\d-\d\d$/.test(o.date)) fail_('「' + text_(o.name, 20) + '」的日期有誤。');
        orders = orders.concat(build_(o, '接龍', posts));
      });
      write_(orders);
      cache.put(key, String(list.length), 21600);
      return list.length;
    });
  });
}

/* ---------- 內部工具 ---------- */
// 一次登記可能跨好幾篇貼文，到貨時間不同，所以每篇各開一張訂單
function build_(req, source, posts, check) {
  var name = text_(req.name, 30), qty = {}, orders = [], ship = req.method === '宅配';
  if (!name) fail_('請填寫姓名。');
  (req.items || []).forEach(function (it) { qty[it.id] = (qty[it.id] || 0) + Number(it.qty); });
  posts.forEach(function (p) {
    var mine = p.items.filter(function (it) { return it.id in qty; });
    if (!mine.length) return;
    var lines = mine.map(function (it) {
      var n = qty[it.id]; delete qty[it.id];
      if (!(n >= 1 && n <= 999 && n % 1 === 0)) fail_('「' + label_(p, it) + '」的數量有誤。');
      if (check) check(p, it, n);
      return { id: it.id, name: label_(p, it), unit: it.unit, qty: n };
    });
    var c = cost_(p, lines);
    if (c.short) fail_('「' + p.title + '」是 ' + p.setSize + ' 個一組，尚差 ' + c.short + ' 個。');
    lines.forEach(function (l, i) { l.sub = c.subs[i]; });
    var stock = p.supply === '現貨', day = stock && !ship; // 預購和宅配不能指定日期
    orders.push({ code: id_('A'), name: name, supply: p.supply, method: ship ? '宅配' : '自取', status: stock ? HERE : NEW, date: day && req.date || '', time: day ? text_(req.time, 20) : '', note: text_(req.note, 100), title: p.title, post: p.id, items: lines, total: c.total, source: source });
  });
  if (Object.keys(qty).length) fail_('部分商品已不存在，請重新整理。');
  if (!orders.length) fail_('「' + name + '」尚未選擇商品。');
  return orders;
}

// 和 Index.html 的 cost() 必須一致，dev/test.js 會比對
function cost_(p, lines) {
  var n = 0, run = 0, subs, last = 0;
  if (p.mode === '成組') {
    subs = lines.map(function (l) { n += l.qty; run = Math.round(n * p.setPrice / p.setSize); var s = run - last; last = run; return s; });
    return { subs: subs, total: run, short: n % p.setSize ? p.setSize - n % p.setSize : 0 };
  }
  subs = lines.map(function (l) {
    var it = p.items.filter(function (x) { return x.id === l.id; })[0], b = it.bulkQty;
    return b ? Math.floor(l.qty / b) * it.bulkPrice + l.qty % b * it.price : l.qty * it.price;
  });
  return { subs: subs, total: subs.reduce(function (a, x) { return a + x; }, 0), short: 0 };
}

function label_(p, it) { return it.name || p.title + (it.code ? ' ' + it.code : ''); }

function write_(orders, to) {
  to = to || {};
  var at = now_().replace('T', ' '), recs = [];
  orders.forEach(function (o) {
    o.items.forEach(function (i) {
      recs.push({ '訂單編號': o.code, '登記時間': at, '姓名': o.name, '商品': i.name, '數量': i.qty, '小計': i.sub, '狀態': o.status, '取貨日期': o.date, '取貨時間': o.time, '備註': o.note, '來源': o.source, '商品編號': i.id, '貼文編號': o.post, '取貨方式': o.method,
        '收件人': o.method === '宅配' ? text_(to.to, 30) : '', '電話': o.method === '宅配' ? text_(to.phone, 20) : '', '地址': o.method === '宅配' ? text_(to.addr, 120) : '' });
    });
  });
  append_(TABS.orders, recs);
}

function rowsOf_(codes) {
  var want = index_([].concat(codes).map(function (c) { return { id: String(c) }; }));
  var rows = orderRows_().filter(function (r) { return want[r['訂單編號']]; });
  if (!rows.length) fail_('查無此筆登記，請重新整理。');
  return rows;
}

function setCol_(rows, col, v) {
  var sh = sheet_(TABS.orders), c = TABS.orders.cols.indexOf(col) + 1;
  rows.forEach(function (r) { sh.getRange(r.row, c).setNumberFormat('@').setValue(v); }); // 先設成文字，電話開頭的 0 才不會不見
}

function orderRows_() {
  return read_(TABS.orders).filter(function (r) { return r['訂單編號']; }).map(function (r) {
    r['取貨日期'] = r['取貨日期'].slice(0, 10);
    return r;
  });
}

function posts_(sold) {
  var items = {}, now = now_();
  read_(TABS.items).forEach(function (r) {
    if (!r['商品編號']) return;
    var n = sold && sold[r['商品編號']] || 0;
    (items[r['貼文編號']] = items[r['貼文編號']] || []).push({ row: r.row, id: r['商品編號'], code: r['代號'], name: r['品名'], price: r['價格'], unit: r['單位'], limit: r['限量'], bulkQty: r['優惠件數'], bulkPrice: r['優惠價'], sold: n, left: r['限量'] === '' ? null : Math.max(0, r['限量'] - n) });
  });
  return read_(TABS.posts).filter(function (r) { return r['貼文編號']; }).map(function (r) {
    var end = r['收單時間'].replace(' ', 'T');
    var list = (items[r['貼文編號']] || []).sort(function (a, b) { return a.code < b.code ? -1 : a.code > b.code ? 1 : 0; });
    return { row: r.row, id: r['貼文編號'], title: r['標題'], desc: r['說明'], mode: r['賣法'], setSize: r['一組幾件'], setPrice: r['一組價格'], deadline: end, closed: !!(end && now >= end), on: r['狀態'] === '上架', supply: r['供貨'] === '現貨' ? '現貨' : '預購', cat: r['分類'] || '', src: r['海報原圖'] || '', points: r['海報重點'] || '', small: r['縮圖'] || '', since: r['上架日'].slice(0, 10), photos: r['照片編號'].split(',').filter(String), items: list };
  });
}

function sold_() {
  var m = {};
  orderRows_().forEach(function (r) { if (r['狀態'] !== CANCEL) m[r['商品編號']] = (m[r['商品編號']] || 0) + r['數量']; });
  return m;
}

function settings_() {
  var m = {};
  read_(TABS.settings).forEach(function (r) { m[r['項目']] = r['內容']; });
  var list = function (v) { return v ? v.split(',').filter(String) : []; };
  return { shop: m['店名'] || '線上登記', notice: m['公告'] || '', place: m['取貨地點'] || '', dates: list(m['取貨日期']), slots: list(m['取貨時間']), url: m['訂購網址'] || '',
    ship: m['宅配'] === '有', shipFee: m['運費'] ? Number(m['運費']) : '', shipFree: m['滿額免運'] ? Number(m['滿額免運']) : '', shipNote: m['宅配說明'] || '' };
}

function sheet_(tab) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(tab.name);
  if (!sh) {
    sh = ss.insertSheet(tab.name);
    sh.getRange(1, 1, 1, tab.cols.length).setValues([tab.cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (tab.hidden) sh.hideSheet();
  }
  return sh;
}

function read_(tab) {
  var sh = sheet_(tab), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, tab.cols.length).getValues().map(function (v, i) {
    var o = { row: i + 2 };
    tab.cols.forEach(function (c, j) {
      var x = v[j];
      if (NUM_COLS.indexOf(c) >= 0) o[c] = x === '' ? '' : Number(x) || 0;
      else o[c] = x instanceof Date ? Utilities.formatDate(x, TZ, "yyyy-MM-dd HH:mm") : String(x);
    });
    return o;
  });
}

function append_(tab, recs) { put_(tab, sheet_(tab).getLastRow() + 1, recs); }

function put_(tab, row, recs) {
  var sh = sheet_(tab), need = row + recs.length - 1 - sh.getMaxRows();
  if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 100);
  var fmt = tab.cols.map(function (c) { return NUM_COLS.indexOf(c) >= 0 ? '0.##' : '@'; });
  sh.getRange(row, 1, recs.length, tab.cols.length)
    .setNumberFormats(recs.map(function () { return fmt; }))
    .setValues(recs.map(function (r) { return tab.cols.map(function (c) { return cell_(r[c]); }); }));
}

// 客人輸入 =、+ 開頭的字時，避免被試算表當成公式執行
function cell_(v) { return typeof v === 'string' && /^[=+\-@']/.test(v) ? "'" + v : v == null ? '' : v; }

function drop_(tab, rows) { // 由下往上刪，列號才不會跑掉
  rows.sort(function (a, b) { return b - a; }).forEach(function (r) { sheet_(tab).deleteRow(r); });
}

function addPhoto_(data) {
  if (data.length > PHOTO_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(data)) fail_('圖片格式不符，請更換圖片。');
  var row = { '照片編號': id_('F') };
  for (var i = 0; i < PARTS; i++) row['資料' + (i + 1)] = '#' + data.substr(i * CHUNK, CHUNK);
  append_(TABS.photos, [row]);
  return row['照片編號'];
}

function dropPhotos_(ids) {
  if (!ids.length) return;
  var sh = sheet_(TABS.photos), n = sh.getLastRow() - 1, rows = [];
  if (n > 0) sh.getRange(2, 1, n, 1).getValues().forEach(function (k, i) { if (ids.indexOf(String(k[0])) >= 0) rows.push(i + 2); });
  drop_(TABS.photos, rows);
}

function auth_(token) {
  var v = CacheService.getScriptCache().get('tk:' + String(token));
  if (!v || v !== PropertiesService.getScriptProperties().getProperty('epoch')) throw { user: '請重新登入。', auth: true };
}

function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('目前使用人數較多，請再試一次。');
  try {
    var r = fn();
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('shop');
    return r;
  } finally { lock.releaseLock(); }
}

function run_(fn) {
  try { return { ok: true, data: fn() }; } catch (e) {
    if (e && e.user) return { ok: false, error: e.user, auth: !!e.auth };
    console.error(e && e.stack || e);
    return { ok: false, error: '系統發生錯誤，請稍後再試。' };
  }
}

function blank_(v) { return v === '' || v == null; }
function num_(v, what, min, max, whole) {
  var n = Number(v);
  if (blank_(v) || !(n >= min && n <= max) || whole && n % 1) fail_('請檢查' + what + '，須填寫' + (whole ? '整數' : '數字') + (min ? '，至少 ' + min : '') + '。');
  return n;
}
function fail_(msg) { throw { user: msg }; }
function text_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function index_(list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; }
function id_(prefix) { return prefix + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function today_() { return now_().slice(0, 10); }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
