/**
 * LINE 群組訂購小站（Google 試算表 + Apps Script）
 * 安裝方式請看 README.md
 * @OnlyCurrentDoc
 */
// 名稱結尾有底線的函式，網頁端無法直接呼叫。商家功能一律要先通過 auth_()。
var TZ = 'Asia/Taipei';
var TABS = {
  orders: { name: '訂單', cols: ['訂單編號', '登記時間', '姓名', '取貨日期', '取貨時間', '商品', '數量', '單價', '小計', '備註', '狀態', '來源', '商品編號'] },
  products: { name: '商品', cols: ['商品編號', '品名', '價格', '單位', '說明', '限量', '收單時間', '狀態', '照片編號'] },
  settings: { name: '設定', cols: ['項目', '內容'] },
  photos: { name: '照片', cols: ['照片編號', '資料1', '資料2', '資料3'], hidden: true }
};
var NUM_COLS = ['數量', '單價', '小計', '價格', '限量'];
var WAIT = '待取貨', DONE = '已取貨', CANCEL = '已取消';
var CHUNK = 45000, PHOTO_MAX = 95000;

/* ---------- 進入點 ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('LINE 訂購').addItem('設定商家密碼', 'setPassword').addToUi();
}

function setPassword() {
  var ui = SpreadsheetApp.getUi(); // 從網頁呼叫時這行會直接失敗，外人無法改密碼
  var r = ui.prompt('設定商家密碼', '請輸入至少 8 個字：', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pw = r.getResponseText().trim();
  if (pw.length < 8) { ui.alert('密碼太短，請重新設定（至少 8 個字）。'); return; }
  for (var k in TABS) sheet_(TABS[k]);
  var salt = Utilities.getUuid();
  // 換密碼時同時更換 epoch，舊的登入立即失效
  PropertiesService.getScriptProperties().setProperties({ salt: salt, hash: hash_(salt + pw), epoch: Utilities.getUuid() });
  ui.alert('完成！表單已建立，密碼已設定。');
}

function doGet(e) {
  var t = HtmlService.createTemplateFromFile('Index');
  t.page = e && e.parameter && e.parameter.page === 'admin' ? 'admin' : 'shop';
  return t.evaluate().setTitle('線上登記').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 客人 ---------- */
function getShop() {
  return run_(function () {
    var cache = CacheService.getScriptCache(), hit = cache.get('shop');
    if (hit) return JSON.parse(hit);
    var sold = sold_(), s = settings_(), t = today_();
    s.dates = s.dates.filter(function (d) { return d >= t; });
    var out = {
      settings: s,
      products: products_().filter(function (p) { return p.on; }).map(function (p) { return withSold_(p, sold); })
    };
    try { cache.put('shop', JSON.stringify(out), 20); } catch (err) { /* 太大就不快取 */ }
    return out;
  });
}

function getPhotos(ids) {
  return run_(function () {
    ids = (ids || []).slice(0, 8).map(String);
    var cache = CacheService.getScriptCache(), out = {}, miss = [];
    ids.forEach(function (id) {
      var v = cache.get('ph:' + id);
      if (v) out[id] = v; else miss.push(id);
    });
    if (miss.length) {
      var sh = sheet_(TABS.photos), n = sh.getLastRow() - 1;
      var keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues() : [];
      keys.forEach(function (k, i) {
        var id = String(k[0]);
        if (miss.indexOf(id) < 0) return;
        var data = sh.getRange(i + 2, 2, 1, 3).getValues()[0].map(function (c) { return String(c).slice(1); }).join('');
        out[id] = data;
        try { cache.put('ph:' + id, data, 21600); } catch (err) { /* 沒快取也能用 */ }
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
      var s = settings_(), sold = sold_(), now = now_();
      if (s.dates.indexOf(req.date) < 0 || req.date < today_()) fail_('這個取貨日期已經不能選了，請重新選擇。');
      if (s.slots.length && s.slots.indexOf(req.time) < 0) fail_('請選擇取貨時間。');
      var order = build_(req, '網頁', function (p, qty) {
        p = withSold_(p, sold);
        if (!p.on || (p.deadline && now >= p.deadline)) fail_('「' + p.name + '」已經收單了。');
        if (p.left !== null && qty > p.left) fail_('「' + p.name + '」只剩 ' + p.left + ' ' + p.unit + '。');
      });
      write_([order]);
      cache.put(key, JSON.stringify(order), 21600);
      return order;
    });
  });
}

function cancelOrder(code) {
  return run_(function () {
    return locked_(function () {
      var rows = orderRows_().filter(function (r) { return r['訂單編號'] === String(code); });
      if (!rows.length) fail_('找不到這筆登記。');
      if (rows[0]['狀態'] !== WAIT) fail_('這筆已經是「' + rows[0]['狀態'] + '」。');
      var byId = index_(products_()), now = now_();
      var closed = rows[0]['取貨日期'] <= today_() || rows.some(function (r) {
        var p = byId[r['商品編號']];
        return p && p.deadline && now >= p.deadline;
      });
      if (closed) fail_('已經收單，要取消請直接跟店家說。');
      setStatus_(rows, CANCEL);
      return true;
    });
  });
}

/* ---------- 商家 ---------- */
function adminLogin(pw) {
  return run_(function () {
    var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
    if (!props.getProperty('hash')) fail_('還沒設定密碼。請到試算表上方選單「LINE 訂購」設定。');
    var bad = Number(cache.get('bad') || 0);
    if (bad >= 20) fail_('錯誤次數太多，請 10 分鐘後再試。');
    if (hash_(props.getProperty('salt') + String(pw)) !== props.getProperty('hash')) {
      cache.put('bad', String(bad + 1), 600);
      fail_('密碼不對。');
    }
    var token = Utilities.getUuid();
    cache.put('tk:' + token, props.getProperty('epoch'), 21600);
    return token;
  });
}

function adminData(token) {
  return run_(function () {
    auth_(token);
    var sold = sold_(), map = {}, list = [];
    var since = Utilities.formatDate(new Date(Date.now() - 30 * 864e5), TZ, 'yyyy-MM-dd');
    orderRows_().forEach(function (r) {
      if (r['取貨日期'] < since) return;
      var o = map[r['訂單編號']];
      if (!o) {
        o = map[r['訂單編號']] = { code: r['訂單編號'], name: r['姓名'], date: r['取貨日期'], time: r['取貨時間'], note: r['備註'], status: r['狀態'], source: r['來源'], items: [], total: 0 };
        list.push(o);
      }
      o.items.push({ id: r['商品編號'], name: r['商品'], qty: r['數量'], price: r['單價'] });
      o.total += r['小計'];
    });
    var url = '';
    try { url = ScriptApp.getService().getUrl() || ''; } catch (err) { /* 設定頁可手動貼網址 */ }
    return { today: today_(), url: url, settings: settings_(), orders: list, products: products_().map(function (p) { return withSold_(p, sold); }) };
  });
}

function adminSaveProduct(token, p) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var name = text_(p.name, 40), price = Number(p.price), limit = p.limit === '' || p.limit == null ? '' : Number(p.limit);
      if (!name) fail_('請填品名。');
      if (p.price === '' || p.price == null || !(price >= 0 && price <= 1000000)) fail_('請填價格（數字）。');
      if (limit !== '' && !(limit >= 0 && limit % 1 === 0)) fail_('限量請填整數，不限量就留空。');
      if (p.deadline && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.deadline)) fail_('收單時間格式不對。');
      var all = products_(), old = p.id ? index_(all)[p.id] : null;
      if (p.id && !old) fail_('找不到這個商品，請重新整理。');
      var photo = String(p.photoId || '');
      if (p.photo) {
        if (p.photo.length > PHOTO_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p.photo)) fail_('照片格式不對，請換一張。');
        photo = id_('F');
        var row = { '照片編號': photo };
        for (var i = 0; i < 3; i++) row['資料' + (i + 1)] = '#' + p.photo.substr(i * CHUNK, CHUNK);
        append_(TABS.photos, [row]);
      }
      var id = old ? old.id : id_('P');
      var rec = { '商品編號': id, '品名': name, '價格': price, '單位': text_(p.unit, 6) || '份', '說明': text_(p.desc, 300), '限量': limit, '收單時間': p.deadline || '', '狀態': p.on === false ? '下架' : '上架', '照片編號': photo };
      if (old) put_(TABS.products, old.row, [rec]); else append_(TABS.products, [rec]);
      if (old && old.photoId && old.photoId !== photo && !all.some(function (q) { return q.id !== id && q.photoId === old.photoId; })) dropPhoto_(old.photoId);
      return id;
    });
  });
}

function adminSetOn(token, id, on) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var p = index_(products_())[id];
      if (!p) fail_('找不到這個商品，請重新整理。');
      sheet_(TABS.products).getRange(p.row, TABS.products.cols.indexOf('狀態') + 1).setValue(on ? '上架' : '下架');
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
      if (url && !/^https:\/\//.test(url)) fail_('訂購網址要以 https:// 開頭。');
      var recs = [['店名', text_(s.shop, 30)], ['公告', text_(s.notice, 200)], ['取貨地點', text_(s.place, 60)], ['取貨日期', dates.join(',')], ['取貨時間', slots.join(',')], ['訂購網址', url]]
        .map(function (a) { return { '項目': a[0], '內容': a[1] }; });
      put_(TABS.settings, 2, recs);
      return true;
    });
  });
}

function adminSetStatus(token, code, status) {
  return run_(function () {
    auth_(token);
    if ([WAIT, DONE, CANCEL].indexOf(status) < 0) fail_('狀態不對。');
    return locked_(function () {
      var rows = orderRows_().filter(function (r) { return r['訂單編號'] === String(code); });
      if (!rows.length) fail_('找不到這筆訂單，請重新整理。');
      setStatus_(rows, status);
      return true;
    });
  });
}

/** 接龍匯入：店家已核對過，所以不擋收單時間與限量 */
function adminImport(token, requestId, list) {
  return run_(function () {
    auth_(token);
    return locked_(function () {
      var cache = CacheService.getScriptCache(), key = 'req:' + text_(requestId, 60);
      if (cache.get(key)) return Number(cache.get(key));
      if (!list || !list.length || list.length > 500) fail_('沒有可以匯入的資料。');
      var orders = list.map(function (o) {
        if (!/^\d{4}-\d\d-\d\d$/.test(o.date)) fail_('「' + text_(o.name, 20) + '」還沒選取貨日期。');
        return build_(o, '接龍');
      });
      write_(orders);
      cache.put(key, String(orders.length), 21600);
      return orders.length;
    });
  });
}

/* ---------- 內部工具 ---------- */
function build_(req, source, check) {
  var name = text_(req.name, 30);
  if (!name) fail_('請填姓名。');
  var byId = index_(products_()), qty = {}, items = [], total = 0;
  (req.items || []).forEach(function (it) { qty[it.id] = (qty[it.id] || 0) + Number(it.qty); });
  Object.keys(qty).forEach(function (id) {
    var p = byId[id], n = qty[id];
    if (!p) fail_('有商品已經不存在，請重新整理。');
    if (!(n >= 1 && n <= 999 && n % 1 === 0)) fail_('「' + p.name + '」的數量不對。');
    if (check) check(p, n);
    items.push({ id: id, name: p.name, unit: p.unit, qty: n, price: p.price });
    total += n * p.price;
  });
  if (!items.length) fail_('「' + name + '」還沒選商品。');
  // 網頁上看到的金額和現在價格不同時，不默默改價
  if (req.total != null && Number(req.total) !== total) fail_('價格剛剛有更新，請重新整理後再送出。');
  return { code: id_('A'), name: name, date: req.date, time: text_(req.time, 20), note: text_(req.note, 100), items: items, total: total, source: source };
}

function write_(orders) {
  var at = now_().replace('T', ' '), recs = [];
  orders.forEach(function (o) {
    o.items.forEach(function (i) {
      recs.push({ '訂單編號': o.code, '登記時間': at, '姓名': o.name, '取貨日期': o.date, '取貨時間': o.time, '商品': i.name, '數量': i.qty, '單價': i.price, '小計': i.qty * i.price, '備註': o.note, '狀態': WAIT, '來源': o.source, '商品編號': i.id });
    });
  });
  append_(TABS.orders, recs);
}

function setStatus_(rows, status) {
  var sh = sheet_(TABS.orders), c = TABS.orders.cols.indexOf('狀態') + 1;
  rows.forEach(function (r) { sh.getRange(r.row, c).setValue(status); });
}

function orderRows_() {
  return read_(TABS.orders).filter(function (r) { return r['訂單編號']; }).map(function (r) {
    r['取貨日期'] = r['取貨日期'].slice(0, 10);
    return r;
  });
}

function products_() {
  return read_(TABS.products).filter(function (r) { return r['商品編號']; }).map(function (r) {
    return { row: r.row, id: r['商品編號'], name: r['品名'], price: r['價格'], unit: r['單位'], desc: r['說明'], limit: r['限量'], deadline: r['收單時間'].replace(' ', 'T'), on: r['狀態'] === '上架', photoId: r['照片編號'] };
  });
}

function sold_() {
  var m = {};
  orderRows_().forEach(function (r) { if (r['狀態'] !== CANCEL) m[r['商品編號']] = (m[r['商品編號']] || 0) + r['數量']; });
  return m;
}

function withSold_(p, sold) {
  p.sold = sold[p.id] || 0;
  p.left = p.limit === '' ? null : Math.max(0, p.limit - p.sold);
  p.closed = !!(p.deadline && now_() >= p.deadline);
  return p;
}

function settings_() {
  var m = {};
  read_(TABS.settings).forEach(function (r) { m[r['項目']] = r['內容']; });
  var list = function (v) { return v ? v.split(',').filter(String) : []; };
  return { shop: m['店名'] || '線上登記', notice: m['公告'] || '', place: m['取貨地點'] || '', dates: list(m['取貨日期']), slots: list(m['取貨時間']), url: m['訂購網址'] || '' };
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

function dropPhoto_(id) {
  var rows = read_(TABS.photos).filter(function (r) { return r['照片編號'] === id; });
  if (rows.length) sheet_(TABS.photos).deleteRow(rows[0].row);
}

function auth_(token) {
  var v = CacheService.getScriptCache().get('tk:' + String(token));
  if (!v || v !== PropertiesService.getScriptProperties().getProperty('epoch')) throw { user: '請重新登入。', auth: true };
}

function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('現在比較多人，請再按一次。');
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
    return { ok: false, error: '系統出了點問題，請稍後再試。' };
  }
}

function fail_(msg) { throw { user: msg }; }
function text_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function index_(list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; }
function id_(prefix) { return prefix + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function today_() { return now_().slice(0, 10); }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
