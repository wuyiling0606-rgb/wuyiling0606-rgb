/* 試玩版的假資料。window.POSTERS 可放自己的圖（見 build-demo.js） */
(function () {
  window.__menu = true; setPassword(); window.__menu = false;
  var t = adminLogin('demo1234').data, my = window.POSTERS || [], ph = window.PHOTOS || {}, ahead = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), TZ, 'yyyy-MM-dd'); };
  adminSaveSettings(t, { shop: '巷口團購（示範）', place: '巷口小店', notice: '', dates: [], slots: [], url: '', ship: true, shipFee: 100, shipFree: 1500, shipNote: '（示範）店家確認後再匯款，款項收到後寄出。' });
  function pic(title, bg, fg) {
    var c = document.createElement('canvas'); c.width = 800; c.height = 1000; var x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 800, 1000); x.fillStyle = fg;
    x.beginPath(); x.arc(400, 610, 250, 0, 7); x.fill(); x.font = '800 92px sans-serif'; x.fillText(title, 60, 170); x.font = '40px sans-serif'; x.fillText('（示範圖）', 60, 240); return { data: c.toDataURL('image/jpeg', .8) };
  }
  var it = function (code, name, price, more) { return Object.assign({ code: code, name: name, price: price, unit: '個', limit: '', bulkQty: '', bulkPrice: '' }, more); };
  var save = function (p) { var r = adminSavePost(t, p); if (!r.ok) throw new Error(r.error); return r.data; };
  var date = save({ title: '公館紅棗乾', cat: '食品', desc: '不用泡，打開就能吃的日曬紅棗。\n果肉厚、甜味自然，煮茶煲湯也很方便。\n\n・600g 夾鏈袋裝\n・開封後請冷藏', mode: '單件', photos: [my[0] ? { data: my[0] } : pic('公館紅棗乾', '#f6ece2', '#a5281f')], small: my[2] ? { data: my[2] } : null, items: [it('A', '紅棗', 170, { unit: '包', bulkQty: 2, bulkPrice: 300 }), it('B', '枸杞', 340, { unit: '包' })] });
  save({ title: '亞麻蔓越莓歐包', cat: '食品', desc: '外皮酥脆、內裡濕潤，每一口都吃得到蔓越莓。\n\n・300g\n・加入亞麻籽，回烤 5 分鐘風味更佳', mode: '單件', deadline: ahead(3) + 'T18:00', photos: [my[1] ? { data: my[1] } : pic('亞麻蔓越莓歐包', '#f8efe0', '#b8742e')], small: my[3] ? { data: my[3] } : null, items: [it('', '', 120)] });
  save({ title: '手工蛋糕', cat: '食品', supply: '現貨', desc: '一層蛋糕、一層鮮奶油，每天早上現做。\n甜度不高，長輩和小朋友都適合，切開就能分享。\n\n・4吋約 2–3 人份，6吋約 4–6 人份\n・請冷藏，並於兩天內食用完畢', mode: '單件', photos: [ph.cakePoster ? { data: ph.cakePoster } : pic('手工蛋糕', '#eae6f2', '#5b4a86')], src: ph.cake ? { data: ph.cake } : null, small: ph.cakeSmall ? { data: ph.cakeSmall } : null, items: [it('A', '原味 4吋', 280), it('B', '原味 6吋', 520), it('C', '野生藍莓 4吋', 320), it('D', '野生藍莓 6吋', 580)] });
  save({ title: '造型吊飾', cat: '日用品', desc: '手工陶片吊飾，每一片釉色都不一樣。\n掛在包包、鑰匙或窗邊，都很好看。\n\n・共四款，兩個一組，可自由混搭', mode: '成組', setSize: 2, setPrice: 250, photos: [ph.charmPoster ? { data: ph.charmPoster } : pic('造型吊飾', '#e4efec', '#1f6f63')], src: ph.charm ? { data: ph.charm } : null, small: ph.charmSmall ? { data: ph.charmSmall } : null, items: [it('A', '', ''), it('B', '', ''), it('C', '', ''), it('D', '', '')] });
  // 兩項當作舊商品，新品專區才看得出差別
  posts_().forEach(function (x) { if (x.title === '公館紅棗乾' || x.title === '手工蛋糕') sheet_(TABS.posts).getRange(x.row, TABS.posts.cols.indexOf('上架日') + 1).setValue('2026-01-01'); });
  var p = index_(posts_())[date], cake = posts_().filter(function (x) { return x.title === '手工蛋糕'; })[0].items;
  adminImport(t, 'seed', [{ name: '小魚', items: [{ id: p.items[0].id, qty: 2 }] }, { name: '阿宏', items: [{ id: p.items[0].id, qty: 1 }, { id: p.items[1].id, qty: 1 }] }, { name: 'Mei 林', items: [{ id: p.items[1].id, qty: 1 }] }, { name: '小晴', method: '宅配', items: [{ id: p.items[0].id, qty: 2 }] },
    { name: '雅雯', date: ahead(0), time: '晚上', items: [{ id: cake[1].id, qty: 1 }] }, { name: '小凱', date: ahead(0), time: '下午', items: [{ id: cake[2].id, qty: 1 }] }, { name: '阿芳', date: ahead(1), items: [{ id: cake[3].id, qty: 1 }] }, { name: '文文', date: ahead(-1), items: [{ id: cake[0].id, qty: 1 }] }]);
  adminSetShip(t, orderRows_().filter(function (r) { return r['姓名'] === '小晴'; })[0]['訂單編號'], { method: '宅配', to: '示範小晴', phone: '0900000000', addr: '示範市示範路 1 號' });
})();
