/* 試玩版專用：沒有真的讀圖功能，所以附一張示範截圖 */
(function () {
  function md(n) { var d = new Date(Date.now() + n * 864e5 + 288e5).toISOString(); return +d.slice(5, 7) + '/' + +d.slice(8, 10); }
  var talk = [['小月亮', ['野生藍莓1個* 6吋', md(3) + ' 晚上取貨'], '1天前的11:10'], ['⭐店長・貼文者', ['@小月亮 好的'], '1天前的11:27'], ['Kiki', ['原味*1，' + md(3) + '晚取'], '15小時前'], ['阿宏', ['原味4吋一個', '藍莓4吋一個'], '9小時前']];
  var foot = vFoot; vFoot = function (s) { return foot(s) + '<p class="mute" style="font-size:13px">示範照片：蛋糕 Heidi De Vries、吊飾 Rach（Flickr，CC BY 2.0，經裁切）</p>'; };
  var gate = vAdmin; vAdmin = function () { return gate() + (S.token ? '' : '<div class="note"><b>試玩版</b>密碼為 demo1234，內容皆為示範資料，重新整理後即還原。</div>'); };
  var real = adminOcr, view = vPaste;
  adminOcr = function (t, i) { return __ocr.length ? real(t, i) : { ok: false, error: '試玩版不提供實際圖片讀取，請點選「使用示範截圖」。正式安裝後即可讀取您的截圖。' }; };
  vPaste = function () { return (S.rows || S.busy ? '' : '<div class="note"><b>試玩版</b>不提供實際圖片讀取，請以示範截圖體驗流程。<p><button data-a="demoShot">使用示範截圖</button></p></div>') + view(); };
  A.demoShot = function () {
    S.only = onSale().filter(function (p) { return p.title === '手工蛋糕'; }).map(function (p) { return p.id; })[0] || S.only;
    var c = canvas(920, 1180), x = c.getContext('2d'), y = 190; x.fillStyle = '#fff'; x.fillRect(0, 0, 920, 1180);
    x.fillStyle = '#000'; x.font = 'bold 30px sans-serif'; x.fillText('留言 4', 190, 80); x.fillStyle = '#ccc'; x.fillRect(0, 120, 920, 2);
    talk.forEach(function (k) { x.fillStyle = '#cfe3dc'; x.beginPath(); x.arc(58, y + 20, 40, 0, 7); x.fill(); x.fillStyle = '#555'; x.font = 'bold 22px sans-serif'; x.fillText(k[0], 118, y); x.fillStyle = '#f3f3f3'; x.beginPath(); x.roundRect(122, y + 18, 420, k[1].length * 44 + 80, 30); x.fill(); x.fillStyle = '#000'; x.font = '34px sans-serif'; k[1].forEach(function (l, i) { x.fillText(l, 152, y + 72 + i * 44); }); x.fillStyle = '#666'; x.font = '22px sans-serif'; x.fillText(k[2], 152, y + 72 + k[1].length * 44); y += k[1].length * 44 + 150; });
    c.toBlob(function (b) { __ocr = ['留言 4\n回應\n' + talk.map(function (k) { return k[0] + '\n' + k[1].join('\n') + '\n' + k[2]; }).join('\n')]; pickShots([new File([b], 'demo.png', { type: 'image/png' })]); });
  };

  // 沒有產品照片也能看自動海報：有放自己的圖就裁一塊來用，沒有就畫一包
  var edit = vEdit;
  vEdit = function () { return (S.edit.id || S.edit.raw ? '' : '<div class="note"><b>試玩版</b>：若手邊沒有照片，可使用示範照片預覽海報效果。<p><button data-a="demoPhoto">使用示範照片與文案</button></p></div>') + edit(); };
  A.demoPhoto = function () {
    var e = S.edit, it = e.items[0], my = (window.POSTERS || [])[0];
    if (!e.desc.trim()) { e.desc = '日曬紅棗\n可直接食用，亦適合煮茶、煲湯。\n・自然日曬、無煙燻\n・600g 夾鏈袋裝\n・開封後請冷藏'; takeCopy(e); }
    if (it.price === '') Object.assign(it, { price: 170, unit: '包', bulkQty: 2, bulkPrice: 300 });
    (my ? img(my) : Promise.resolve()).then(function (i) {
      var c = canvas(900, 1200), x = c.getContext('2d');
      if (i) { var w = i.naturalWidth, hh = i.naturalHeight, sw = w * .37, sh = sw * 4 / 3; x.drawImage(i, w * .545, hh * .025, sw, sh, 0, 0, 900, 1200); }
      else { x.fillStyle = '#d9b98c'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#f3ece2'; x.fillRect(200, 180, 500, 820); for (var n = 0; n < 220; n++) { x.fillStyle = 'hsl(' + (n * 7 % 14) + ',65%,' + (24 + n * 13 % 16) + '%)'; x.beginPath(); x.ellipse(240 + n * 97 % 420, 420 + n * 61 % 540, 38, 26, n, 0, 7); x.fill(); } x.fillStyle = '#a5281f'; x.fillRect(200, 180, 500, 60); x.fillStyle = '#333'; x.font = '700 54px sans-serif'; x.fillText('示範商品', 340, 340); }
      e.raw = c.toDataURL('image/jpeg', .8); e.src = ''; return makePoster(e);
    }).then(function (d) { e.made = d; render(); $('#made').scrollIntoView({ block: 'center' }); });
  };
})();
