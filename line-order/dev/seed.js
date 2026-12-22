/* 試玩版的假資料 */
(function () {
  window.__menu = true; setPassword(); window.__menu = false;
  var t = adminLogin('demo1234').data, d = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), TZ, 'yyyy-MM-dd'); };
  adminSaveSettings(t, { shop: '巷口小店（示範）', place: '店門口', notice: '', dates: [d(2), d(3)], slots: ['上午', '下午'], url: '' });
  function photo(bg, fg, round) {
    var c = document.createElement('canvas'); c.width = 800; c.height = 600; var x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 800, 600); x.fillStyle = fg;
    if (round) for (var i = 0; i < 6; i++) { x.beginPath(); x.arc(200 + i % 3 * 200, 200 + (i > 2) * 200, 82, 0, 7); x.fill(); } else { x.beginPath(); x.roundRect(170, 170, 460, 280, 70); x.fill(); }
    return c.toDataURL('image/jpeg', .8);
  }
  var a = adminSaveProduct(t, { name: '鮮奶吐司', price: 120, unit: '條', desc: '當天現烤，沒有切片。', limit: 30, deadline: d(1) + 'T18:00', photo: photo('#dfe8ee', '#c98a45') }).data;
  var b = adminSaveProduct(t, { name: '芋頭酥', price: 45, unit: '顆', desc: '大甲芋頭。', limit: '', deadline: '', photo: photo('#efe9f2', '#9a7bb0', 1) }).data;
  adminImport(t, 'seed', [{ name: '林太太', date: d(2), time: '上午', items: [{ id: a, qty: 2 }, { id: b, qty: 6 }] }, { name: '阿宏', date: d(2), time: '下午', items: [{ id: b, qty: 10 }] }, { name: '張老師', date: d(3), time: '下午', note: '要紙袋', items: [{ id: a, qty: 1 }] }]);
})();
