/* 測試／試玩用：在瀏覽器裡模擬 Google 試算表環境。正式安裝不需要這個檔案。 */
(function (g) {
  function Sheet(name) { this.name = name; this.d = []; this.f = {}; this.max = 4; }
  Sheet.prototype = {
    getLastRow: function () { var n = this.d.length; while (n && !(this.d[n - 1] || []).some(function (v) { return v !== '' && v != null; })) n--; return n; },
    getMaxRows: function () { return this.max; }, insertRowsAfter: function (a, n) { this.max += n; }, deleteRow: function (r) { this.d.splice(r - 1, 1); this.max--; },
    setFrozenRows: function () {}, hideSheet: function () {},
    getRange: function (r, c, n, m) {
      var s = this; n = n || 1; m = m || 1; if (r + n - 1 > s.max) throw new Error('範圍超出工作表');
      var api = {
        getValues: function () { var o = []; for (var i = 0; i < n; i++) { o.push([]); for (var j = 0; j < m; j++) { var v = (s.d[r - 1 + i] || [])[c - 1 + j]; o[i].push(v == null ? '' : v); } } return o; },
        setValues: function (v) {
          if (v.length !== n) throw new Error('列數不符');
          v.forEach(function (row, i) { if (row.length !== m) throw new Error('欄數不符'); row.forEach(function (x, j) {
            if (typeof x === 'string') { if (x.length > 50000) throw new Error('儲存格過長'); if (/^[=+]/.test(x)) throw new Error('公式注入：' + x); if (x[0] === "'") x = x.slice(1); else if (/^\d+$/.test(x) && s.f[(r + i) + ',' + (c + j)] !== '@') x = Number(x); } // 真的試算表也會把 0912 變成 912
            (s.d[r - 1 + i] = s.d[r - 1 + i] || [])[c - 1 + j] = x; }); });
          return api;
        },
        setValue: function (v) { return api.setValues([[v]]); }, setNumberFormat: function (x) { for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) s.f[(r + i) + ',' + (c + j)] = x; return api; },
        setNumberFormats: function (v) { v.forEach(function (row, i) { row.forEach(function (x, j) { s.f[(r + i) + ',' + (c + j)] = x; }); }); return api; }, setFontWeight: function () { return api; }
      };
      return api;
    }
  };
  var sheets = g.__sheets = {}, cache = {}, props = {}, answer = 'demo1234';
  g.SpreadsheetApp = { flush: function () {}, getActiveSpreadsheet: function () { return { getSheetByName: function (n) { return sheets[n] || null; }, insertSheet: function (n) { return sheets[n] = new Sheet(n); } }; },
    getUi: function () { if (!g.__menu) throw new Error('no ui'); return { ButtonSet: {}, Button: { OK: 1 }, alert: function () {}, prompt: function () { return { getSelectedButton: function () { return 1; }, getResponseText: function () { return answer; } }; } }; } };
  g.CacheService = { getScriptCache: function () { return { get: function (k) { return k in cache ? cache[k] : null; }, put: function (k, v) { if (typeof v !== 'string' || v.length > 100000) throw new Error('cache'); cache[k] = v; }, remove: function (k) { delete cache[k]; } }; } };
  g.PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return props[k] || null; }, setProperties: function (o) { Object.assign(props, o); } }; } };
  g.LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
  g.ScriptApp = { getService: function () { return { getUrl: function () { return 'https://script.google.com/macros/s/示範網址/exec'; } }; } };
  g.Utilities = { DigestAlgorithm: {}, Charset: {}, computeDigest: function (a, s) { return s; }, base64Encode: function (s) { return 'h' + s; },
    getUuid: function () { return 'xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); },
    formatDate: function (d, z, f) { var s = new Date(+d + 8 * 36e5).toISOString(); return f.length < 11 ? s.slice(0, 10) : s.slice(0, 10) + (f.indexOf('T') > 0 ? 'T' : ' ') + s.slice(11, 16); } };
  g.Utilities.sleep = function () {};
  g.Utilities.base64Decode = function (s) { return s; };
  g.Utilities.newBlob = function (d, t, n) { return { d: d }; };
  // 假的讀圖：依序吐出 __ocr 裡的文字；__docs 用來確認暫存檔都有刪掉
  g.__ocr = []; g.__docs = {}; g.__ocrFail = 0;
  g.Drive = { Files: { create: function () { if (g.__ocrFail-- > 0) throw new Error('User rate limit exceeded for OCR'); var id = 'd' + Math.random(); g.__docs[id] = g.__ocr.length ? g.__ocr.shift() : ''; return { id: id }; }, remove: function (id) { delete g.__docs[id]; } } };
  g.DocumentApp = { openById: function (id) { return { getBody: function () { return { getText: function () { return g.__docs[id]; } }; } }; } };
  function runner(ok, no) {
    return new Proxy({}, { get: function (_, k) {
      if (k === 'withSuccessHandler') return function (f) { return runner(f, no); };
      if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
      return function () { var a = JSON.parse(JSON.stringify([].slice.call(arguments))); setTimeout(function () { if (/_$/.test(k)) throw new Error('private'); var r; try { r = JSON.parse(JSON.stringify(g[k].apply(null, a))); } catch (e) { return no && no(e); } ok && ok(r); }, 60); };
    } });
  }
  g.google = { script: { run: runner() } };
})(window);
