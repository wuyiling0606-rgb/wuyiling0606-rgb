// node dev/build-demo.js && node dev/test.js [截圖資料夾] [要測的試玩檔]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const shots = process.argv[2];
const part = (name, body) => async b => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/讀圖第/.test(m.text()) && errs.push(m.text()));
  const ev = (f, a) => p.evaluate(f, a), see = t => p.getByText(t).first().waitFor(), click = t => p.locator('button:visible', { hasText: t }).first().click(), tab = t => p.locator('nav button', { hasText: t }).click();
  const shot = async n => { assert(await ev(() => document.documentElement.scrollWidth <= innerWidth), n + ' 橫向溢出'); if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
  const login = async () => { await click('商家登入'); await p.fill('#pw', 'demo1234'); await click('登入'); await see('上架中'); };
  await p.goto('file://' + path.resolve(process.argv[3] || path.join(__dirname, '../demo.html'))); await see('手工蛋糕');
  const png = Buffer.from((await ev(() => { const c = document.createElement('canvas'); c.width = 1100; c.height = 1460; const x = c.getContext('2d'); for (let i = 0; i < 9000; i++) { x.fillStyle = `hsl(${Math.random() * 60} 60% ${30 + Math.random() * 60}%)`; x.fillRect(Math.random() * 1100, Math.random() * 1460, 25, 25); } return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  const soon = await ev(() => Utilities.formatDate(new Date(Date.now() + 5 * 864e5), TZ, 'yyyy-MM-dd'));
  try { await body({ p, ev, see, click, tab, shot, login, png, soon }); assert.deepEqual(errs, []); console.log('通過：' + name); return true; }
  catch (e) { console.error('失敗：' + name + '\n' + e.stack.slice(0, 1800), errs); return false; } finally { await p.close(); }
};
const customer = part('客人登記與伺服器防呆', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await shot('1-shop');
  for (let i = 0; i < 3; i++) await p.getByLabel('增加 紅棗').click();
  await see('送出登記　共 $470');
  await p.getByLabel('增加 造型吊飾 B').click(); assert(await p.locator('[data-a=send]').isDisabled()); await see('還差 1 個湊成一組');
  await p.getByLabel('增加 造型吊飾 D').click(); await see('送出登記　共 $720');
  await click('送出登記'); await see('請填姓名'); await p.fill('#name', '=小紅'); await click('送出登記'); await see('登記好了'); await shot('2-done');
  assert.deepEqual(await ev(() => orderRows_().filter(r => r['姓名'] === '=小紅').map(r => [r['商品'], r['數量'], r['小計']])), [['紅棗', 3, 470], ['造型吊飾 B', 1, 125], ['造型吊飾 D', 1, 125]]);
  await click('回到商品頁'); await see('我登記過的'); await click('取消這筆'); await click('再按一次'); await see('已取消');
  assert.equal(await ev(() => orderRows_().filter(r => r['狀態'] === '已取消').length), 1);

  // ---- 伺服器防呆
  const g = await ev(() => {
    __ocr = ['x']; // 讓試玩版走到真正的 adminOcr
    const d = getShop().data, a = d.posts[0].items[0], set = d.posts[3], q = { requestId: 'x', name: '測', items: [{ id: a.id, qty: 1 }], total: 170 }, t = o => placeOrder(Object.assign({}, q, o));
    return [t({ requestId: 'b', total: 1 }).error, t({ requestId: 'c', date: '2020-01-01' }).error, t({ requestId: 'd', items: [{ id: a.id, qty: -1 }] }).error, t({ requestId: 'e', items: [{ id: set.items[0].id, qty: 1 }] }).error, t({ requestId: 'f', items: [{ id: 'nope', qty: 1 }] }).error,
      t({}).data[0].code === t({}).data[0].code, ['adminData', 'adminOcr', 'adminImport', 'adminSetStatus', 'adminSetDate', 'adminSetShip', 'adminSavePost', 'adminSetOn', 'adminSaveSettings'].every(f => window[f]('bad', 'x', []).auth), adminLogin('no').error, (() => { try { setPassword(); return 'OPEN'; } catch (e) { return 'blocked'; } })()];
  });
  assert.match(g[0], /價格/); assert.match(g[1], /日期/); assert.match(g[2], /數量/); assert.match(g[3], /還差 1/); assert.match(g[4], /不存在/); assert.deepEqual(g.slice(5), [true, true, '密碼不對。', 'blocked']);
  assert(await ev(() => { for (let k = 0; k < 500; k++) { const R = n => 1 + Math.floor(Math.random() * n), p = Math.random() < .5 ? { mode: '成組', setSize: R(4) + 1, setPrice: R(500), items: [] } : { mode: '單件', items: [0, 1, 2].map(id => ({ id, price: R(300), bulkQty: Math.random() < .5 ? R(3) + 1 : '', bulkPrice: R(500) })) }, l = [0, 1, 2].map(id => ({ id, qty: R(9) })); if (JSON.stringify(cost(p, l)) !== JSON.stringify(cost_(p, l))) return false; } return true; }), '前後端算錢不一致');

  // ---- 現貨選日期、宅配、預購不能選日期
  await p.getByLabel('增加 紅棗').click(); await see('這是預購，到貨後會在群組通知'); assert.equal(await p.locator('#fdate').count(), 0);
  await p.getByLabel('增加 原味 4吋').click(); await see('現貨哪一天來拿'); await see('預購的部分'); await p.fill('#fdate', soon); await p.fill('#name', '阿混'); await shot('11-mix'); await click('送出登記'); await see('登記好了'); await see('來拿');
  assert.deepEqual(await ev(() => orderRows_().filter(r => r['姓名'] === '阿混').map(r => [r['商品'], r['狀態'], r['取貨日期'], r['取貨方式']])), [['紅棗', '已登記', '', '自取'], ['原味 4吋', '已到貨', soon, '自取']]);
  await click('回到商品頁'); await p.waitForFunction(() => document.querySelectorAll('[data-a=cancel]').length === 3); // 吊飾、紅棗、蛋糕
  const c2 = await ev(() => { const code = orderRows_().find(r => r['商品'] === '原味 4吋')['訂單編號'], set = d => setCol_(rowsOf_([code]), '取貨日期', d), was = orderRows_().find(r => r['訂單編號'] === code)['取貨日期']; set(today_()); const a = cancelOrder(code).error; set(was); return [a, cancelOrder(code).ok]; });
  assert.match(c2[0], /已經在處理/); assert.equal(c2[1], true, '取貨日前，現貨要能自己取消');
  await p.getByLabel('增加 原味 4吋').click(); await click('宅配到家'); await see('加運費共 $380'); await see('送出登記　商品共 $280'); assert.equal(await p.locator('#fdate').count(), 0); await click('送出登記'); await see('宅配請填');
  await p.fill('#fto', '王小明'); await p.fill('#fphone', '0912345678'); await p.fill('#faddr', '示範市示範路 2 號 3 樓'); await see('只用來寄這次的貨'); await shot('12-ship'); await click('送出登記'); await see('登記好了'); await see('盡快寄出');
  assert.deepEqual(await ev(() => { const r = orderRows_().pop(); return [r['取貨方式'], r['收件人'], r['電話'], r['地址'], r['取貨日期']]; }), ['宅配', '王小明', '0912345678', '示範市示範路 2 號 3 樓', '']);
  const leak = await ev(() => JSON.stringify([getShop(), myOrders(orderRows_().map(r => r['訂單編號'])), load('mine', []), S.last])); assert(!/0912345678|示範路/.test(leak), '電話地址外流');
  const sh = await ev(() => { const d = getShop().data, cake = d.posts.find(x => x.title === '手工蛋糕').items[0], q = { requestId: 'z1', name: '測', method: '宅配', items: [{ id: cake.id, qty: 1 }], total: 280, to: '甲', phone: '0912', addr: '短' }, a = placeOrder(q).error; const set = settings_(); put_(TABS.settings, 2, [['店名', set.shop], ['宅配', '沒有']].map(x => ({ '項目': x[0], '內容': x[1] }))); CacheService.getScriptCache().remove('shop'); return [a, placeOrder(Object.assign({}, q, { requestId: 'z2', phone: '0912345678', addr: '示範市示範路 9 號' })).error]; });
  assert.match(sh[0], /收件人、電話和地址/);

});

const arrive = part('到貨通知與取貨', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login(); await shot('3-posts');
  await p.locator('.card', { hasText: '公館紅棗乾' }).locator('[data-a=notice]').click(); await see('還沒通知 4 筆');
  // 到貨不夠：紅棗登記 5 包只到 2 包，先登記的先拿，通知裡交代還要等的人
  await p.locator('summary', { hasText: '到貨數量不夠' }).click(); await p.getByLabel('紅棗 到幾個').fill('2'); await p.getByLabel('紅棗 到幾個').blur(); await p.waitForFunction(() => S.note.short); await shot('19-short');
  assert.deepEqual(await ev(() => live().filter(o => o.post === S.note.id && o.status === '已登記').map(o => [o.name, !S.note.no[o.code]])), [['小魚', true], ['阿宏', false], ['Mei 林', true], ['小晴', false]]);
  await p.getByLabel('紅棗 到幾個').fill(''); await p.getByLabel('紅棗 到幾個').blur(); await p.waitForFunction(() => !S.note.short); assert.equal(await p.locator('.tick input:checked').count(), 4);
  await p.getByLabel('紅棗 到幾個').fill('4'); await p.getByLabel('紅棗 到幾個').blur(); await see('分完剩 1'); // 小晴要 2 包，剩 1 包不夠
  await p.locator('.tick', { hasText: '阿宏' }).locator('input').uncheck(); await p.locator('.tick', { hasText: '小晴' }).locator('input').check(); await see('分完剩 0'); await click('到貨了，產生通知（3 筆）'); await see('已標記到貨'); await shot('4-notice');
  assert.match(await p.innerText('#msg'), /【公館紅棗乾】到貨了\n@小魚 @Mei 林\n可以來拿囉[\s\S]*@小晴\n宅配的會盡快寄出\n\n這批數量不夠，照登記先後先給前面的。\n@阿宏\n要再等一下/); await see('還沒通知 1 筆');
  await tab('取貨'); await see('可拿的共 $300'); await shot('5-pick');
  await p.locator('.card', { hasText: '小魚' }).locator('[data-a=picked]').click(); await see('已拿 ✓');
  await p.fill('#find', '阿宏'); await see('還沒到貨'); assert.equal(await p.locator('#list h3').count(), 1);
  assert.equal(await p.locator('[data-od]').count(), 0, '預購沒到貨不能約日期');
  await p.fill('#find', 'Mei'); await p.locator('[data-od]').first().fill(soon); await p.waitForFunction(d => orderRows_().find(r => r['姓名'] === 'Mei 林')['取貨日期'] === d, soon);
  // 宅配：要寄出、改地址、寄出了
  await p.fill('#find', ''); await click('要寄出'); await see('要寄的共 $400'); await see('示範市示範路 1 號'); await shot('13-send');
  await click('改收件資料'); await p.locator('[data-h=phone]').fill('0987654321'); await click('儲存收件資料'); await see('已儲存'); await see('0987654321');
  await click('寄出了'); await see('已寄 ✓');
  // 舊版留下的訂單沒有文字格式，補電話時開頭的 0 不能不見
  assert.equal(await ev(() => { const r = orderRows_().find(x => x['姓名'] === '阿宏'); Object.keys(__sheets['訂單'].f).forEach(k => { if (+k.split(',')[1] > 13) delete __sheets['訂單'].f[k]; }); adminSetShip(S.token, r['訂單編號'], { method: '宅配', to: '阿宏', phone: '0911222333', addr: '示範市示範路 5 號' }); return orderRows_().find(x => x['姓名'] === '阿宏')['電話']; }), '0911222333');

});

const posts = part('貼文、圖片、設定', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login();
  // 填到一半被重新載入，草稿要還在
  const paste = t => ev(t => { const x = document.querySelector('#edesc'); x.value = t; x.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' })); }, t);
  await tab('貼文'); await click('新貼文'); await p.fill('#etitle', '草稿測試'); await p.fill('#edesc', '寫到一半'); await p.reload(); await login(); await click('新貼文'); await see('接著上次');
  assert.deepEqual([await p.inputValue('#etitle'), await p.inputValue('#edesc')], ['草稿測試', '寫到一半']); await click('不存'); await click('新貼文'); assert.equal(await p.inputValue('#etitle'), '');
  // 店長貼上自己的文案：清掉 AI 的符號和開場白，第一行帶入標題，內容不動
  await click('我有做好的海報'); await click('複製做圖指令'); await see('先填價格'); await p.getByLabel('價格', { exact: true }).fill('60'); await click('複製做圖指令'); await see('先貼上文案');
  await paste('沒問題！以下是團購文案：\n\n**🌿 雙色饅頭 🌿**\n\n護眼明目，好吃，台灣唯一\n\n---\n\n* 成分：麵粉、抹茶\n* 冷凍保存');
  assert.deepEqual([await p.inputValue('#etitle'), await p.inputValue('#edesc')], ['雙色饅頭', '🌿 雙色饅頭 🌿\n\n護眼明目，好吃，台灣唯一\n\n・成分：麵粉、抹茶\n・冷凍保存']); await see('可能被認定'); await see('要有資料證明');
  const take = (t, title) => ev(([t, title]) => { const e = { title, desc: t }; takeCopy(e); return [e.title, e.desc, dropTitle(e)]; }, [t, title]);
  assert.deepEqual(await take('冬天想喝熱的？\n這包很香。', ''), ['冬天想喝熱的？', '冬天想喝熱的？\n這包很香。', '這包很香。']); // 改了標題，第一行不能跟著不見
  assert.deepEqual(await take('冬天想喝熱的？\n這包很香。', '黑糖薑茶'), ['黑糖薑茶', '冬天想喝熱的？\n這包很香。', '冬天想喝熱的？\n這包很香。']);
  // GPT 常見的開場白、結尾客套話、引用和跳脫符號；自己寫的句子不能被刪
  assert.deepEqual(await take('當然可以！以下是適合 LINE 團購的版本：\n\n> **黑糖薑茶**\n> 暖暖喝一杯\n\n### 特色\n- 台灣黑糖\n- 單包 \\*30g\\*\n\n---\n\n如果你需要，我也可以幫你改成更活潑的版本！', ''), ['黑糖薑茶', '黑糖薑茶\n暖暖喝一杯\n\n特色\n・台灣黑糖\n・單包 *30g*', '暖暖喝一杯\n\n特色\n・台灣黑糖\n・單包 *30g*']);
  assert.deepEqual((await take('黑糖薑茶\n如果你怕冷，這包很適合。\n需要的話留言 +1', ''))[1], '黑糖薑茶\n如果你怕冷，這包很適合。\n需要的話留言 +1');
  assert.deepEqual(await take('只有一行', ''), ['', '只有一行', '只有一行']); assert.deepEqual((await take('這是我最推的一款\n很好用', ''))[1], '這是我最推的一款\n很好用');
  await p.fill('#etitle', '測試組合'); await click('加一個款式'); await p.locator('[data-k=name]').nth(0).fill('原味'); await p.locator('[data-k=name]').nth(1).fill('抹茶');
  await p.setInputFiles('#file', [1, 2].map(i => ({ name: i + '.png', mimeType: 'image/png', buffer: png }))); await p.getByAltText('圖 2').waitFor(); await shot('6-edit');
  assert.match(await ev(() => aiText(S.edit)), /品名：測試組合[\s\S]*A 原味 \$60／個\nB 抹茶 \$60／個\n文案：\n🌿 雙色饅頭/);
  // 選產品照片就自動出海報；改價格要跟著變；療效字不能上海報
  await click('放照片，自動做海報'); await click('上架，產生'); await see('還沒選產品照片');
  await p.setInputFiles('#prod', { name: 'p.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => { const i = document.querySelector('#made'); return i && i.naturalWidth === 1080 && i.naturalHeight === 1350; }); await shot('16-auto');
  const was = await ev(() => S.edit.made); await p.getByLabel('A 價格').fill('65'); await p.waitForFunction(w => S.edit.made !== w && document.querySelector('#made').src === S.edit.made, was); assert(await ev(() => S.edit.made.length <= 4e5));
  assert.deepEqual(await ev(() => points({ title: '枸杞', points: null, desc: '枸杞\n護眼明目，顆粒大又飽滿。\n・全台第一\n・600g 夾鏈袋裝\n・2 包 $300\n・開封後請冷藏' })), ['600g 夾鏈袋裝', '開封後請冷藏', '顆粒大又飽滿']);
  assert(await ev(() => { draft(); const d = localStorage.getItem('draft') || JSON.stringify(load('draft', {})); return d.length < 5000; }), '草稿不能存照片');
  await p.getByLabel('A 價格').fill('60'); await click('我有做好的海報'); assert.equal(await p.locator('.pv').count(), 2);
  await click('上架，產生'); await see('發到 LINE'); await see('長按圖片就能存'); await shot('7-publish'); assert.match(await p.innerText('#post'), /A 原味 💰\$60／個[\s\S]*https:[\s\S]*在下面留言：A\+1、B\+1/); await click('完成');
  const kept = await ev(() => { const x = posts_().find(q => q.title === '測試組合'), r = getPhotos(x.photos).data; return x.photos.map(i => r[i].length); }); assert(kept.length === 2 && kept.every(n => n > 1e5 && n <= 4e5));
  await p.locator('.card', { hasText: '測試組合' }).locator('[data-a=edit]').click(); await click('✕'); await click('儲存'); await see('已儲存');
  assert.equal(await ev(() => posts_().find(q => q.title === '測試組合').items.map(i => i.name).join()), '抹茶');

  // 自動海報上架：只存海報一張，發文頁看得到
  await click('新貼文'); await p.getByLabel('價格', { exact: true }).fill('120'); await paste('抹茶餅乾\n酥脆不膩。\n・奶蛋素'); await p.setInputFiles('#prod', { name: 'p.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => S.edit.made); await click('上架，產生'); await see('發到 LINE');
  await p.waitForFunction(() => { const i = document.querySelector('[alt="海報 1"]'); return i && i.naturalWidth === 1080; }); assert.equal(await ev(() => posts_().find(q => q.title === '抹茶餅乾').photos.length), 1); await shot('17-pub'); await click('完成');
  await p.locator('.card', { hasText: '抹茶餅乾' }).locator('[data-a=edit]').click(); assert.equal(await p.locator('.pv').count(), 1); await click('儲存'); await see('已儲存'); assert.equal(await ev(() => posts_().find(q => q.title === '抹茶餅乾').photos.length), 1, '修改文字時海報不能不見');

  // 設定、下架再開
  await tab('設定'); await p.fill('#nd', soon); await p.fill('#nt', '晚上'); await click('儲存設定'); await p.waitForFunction(() => settings_().dates.length && !S.busy); assert.deepEqual(await ev(() => [settings_().dates, settings_().slots]), [[soon], ['晚上']]);
  await tab('貼文'); await p.locator('.card', { hasText: '手工蛋糕' }).locator('[data-a=off]').click(); await see('已下架 1 篇'); await p.locator('summary').click(); await click('再開一次'); await click('上架，產生'); await see('發到 LINE');
  assert.deepEqual(await ev(() => posts_(sold_()).filter(q => q.title === '手工蛋糕').map(q => [q.on, q.items.length, q.items[0].sold])), [[false, 4, 0], [true, 4, 0]]);
});

const reading = part('讀接龍', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login();
  const [d1, d2] = await ev(() => [3, 7].map(n => { const d = Utilities.formatDate(new Date(Date.now() + n * 864e5), TZ, 'yyyy-MM-dd'); return +d.slice(5, 7) + '/' + +d.slice(8); }));
  const read = async (title, texts) => {
    await tab('讀接龍'); if (await p.locator('[data-a=reparse]').count()) await click('全部重來');
    await p.locator('[data-a=only]', { hasText: title }).click(); await ev(t => { __ocr = t; }, texts);
    await p.setInputFiles('#shots', texts.map((_, i) => ({ name: i + '.png', mimeType: 'image/png', buffer: png }))); await see('核對一下');
    return ev(() => S.rows.map(r => [r.use ? badRow(r) ? '紅' : '好' : r.dup.slice(0, 4), r.name, r.items.map(i => (i.id ? byId(scope(), i.id).name : '?') + '×' + i.qty).join(), r.date ? +r.date.slice(5, 7) + '/' + +r.date.slice(8) : '', r.time, r.note]));
  };
  await ev(() => { __ocrFail = 1; }); // 第一次被限流，應自動重試
  assert.deepEqual(await read('造型吊飾', ['21:36\n某某團購 (500)\nLINE POINTS 20點直達\n留言 5 回應\nabc 湯圓\nC+1\n10小時前\nwilly\nB+D各1個，共1組\n9小時前\n花花世界 小美\nb+d 各1個\n謝謝\n9小時前\n⭐店長・貼文者\n@abc 湯圓 兩個一組\n6小時前\n說些什麼吧']),
    [['紅', 'abc 湯圓', '造型吊飾 C×1', '', '', ''], ['好', 'willy', '造型吊飾 B×1,造型吊飾 D×1', '', '', ''], ['好', '花花世界 小美', '造型吊飾 B×1,造型吊飾 D×1', '', '', '']]);
  assert.equal(await ev(() => Object.keys(__docs).length), 0, '暫存檔沒刪');
  assert(await p.locator('[data-a=import]').isDisabled()); await p.locator('.bad [data-a=skip]').click(); await click('加入訂單（2 筆）'); await see('加入 2 筆');
  const cake = ['留言 6\n回應\n月小亮\n野生藍莓🫐1個* 6吋\n' + d1 + ' (三) 晚上取貨。\n1\n1天前的11:10\n⭐店長・貼文者\n@月小亮 好的\n1天前的11:27\n林小雲\n原味*1，22/23晚取\n1天前的17:01\n林小雲\n' + d1 + ' (w3)晚取\n1天前的17:02\nmika\n原味4吋1個，' + d2 + '星期二晚上共修前\n取\n15小時前\n明明\n藍莓4吋一個',
    '留言 6\n明明\n藍莓4吋一個\n原味 4吋 兩個\n' + d1 + '(三)取\n12小時前\nLin B\n@Amy 小張 @明明 到貨\n2小時前'];
  assert.deepEqual(await read('手工蛋糕', cake), [['好', '月小亮', 'D 野生藍莓 6吋×1', d1, '晚上', ''], ['紅', '林小雲', '?×1', d1, '晚上', ''], ['好', 'mika', 'A 原味 4吋×1', d2, '晚上', '共修前 取'], ['好', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', ''], ['重複出現', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', '']]);
  await see('沒寫清楚'); await shot('8-review'); await p.locator('.bad select[data-k=id]').selectOption({ label: 'B 原味 6吋' }); await click('加入訂單（4 筆）'); await see('加入 4 筆'); await shot('9-pick');
  assert.deepEqual((await read('手工蛋糕', cake)).map(r => r[0]), ['登記過', '登記過', '登記過', '登記過', '重複出現']); // 補過尺寸的那筆也認得
  assert.equal((await read('手工蛋糕', ['留言 1\nmika\n原味4吋3個\n1小時前']))[0][0], '好'); await see('這篇已登記過'); // 改數量要提醒
  assert.deepEqual(await read('公館紅棗乾', ['留言 3\n大頭\n紅棗2包 枸杞1包\n1小時前\n小強\n我要2包紅棗 不要太甜\n1小時前\n安安\n+2\n剛剛']), [['好', '大頭', 'A 紅棗×2,B 枸杞×1', '', '', ''], ['好', '小強', 'A 紅棗×2', '', '', '不要太甜'], ['紅', '安安', '?×2', '', '', '']]);
  // 宅配要認得；預購寫的日期只能放備註，不能當成取貨日
  assert.deepEqual(await read('公館紅棗乾', ['留言 2\n阿珠\n紅棗2包 宅配\n1小時前\n阿水\n紅棗1包 ' + d1 + '拿\n1小時前']), [['好', '阿珠', 'A 紅棗×2', '', '', ''], ['好', '阿水', 'A 紅棗×1', '', '', '客人寫 ' + d1 + ' 拿']]);
  assert.deepEqual(await ev(() => S.rows.map(r => r.method)), ['宅配', '自取']); await see('補地址'); await shot('14-review2'); await click('加入訂單（2 筆）'); await see('加入 2 筆');
  await p.fill('#find', '阿珠'); await see('還沒有收件地址'); assert.deepEqual(await ev(() => orderRows_().slice(-2).map(r => [r['取貨方式'], r['取貨日期'], r['狀態']])), [['宅配', '', '已登記'], ['自取', '', '已登記']]);
  // 電腦版記事本：上面有海報字、沒有「留言」標題、寫尺寸、時間寫「前天」
  await ev(() => { const v = adminSavePost(S.token, { title: '護膝', desc: '', supply: '預購', mode: '單件', setSize: 2, setPrice: '', photos: [], items: ['S', 'M', 'L', 'LL'].map((n, i) => ({ code: 'ABCD'[i], name: n, price: 100, unit: '個', limit: '', bulkQty: '', bulkPrice: '' })) }); if (!v.ok) throw new Error(v.error); }); await ev(() => refresh().then(render));
  const pc = '護膝\n一般/M號 34~37cm\n較大/L號 37~40cm\n+4\n4\n12月22日 上午 10:25\nkiki 圓仔\nM,2個\n12月22日 下午 12:28\nwenwen\nL+2。\n前天 下午 5:20\n小青\nS、M各1\n前天 下午 6:20\n小編\n@kiki 圓仔 @wenwen 到貨\n前天 下午 8:18\n請寫下您的留言\n貼文';
  assert.deepEqual((await read('護膝', [pc])).map(r => r.slice(0, 3)), [['好', 'kiki 圓仔', 'B M×2'], ['好', 'wenwen', 'C L×2'], ['好', '小青', 'A S×1,B M×1']]);
  assert.deepEqual((await read('護膝', ['留言 6\n甲\nLL\n1小時前\n乙\nM+1 取消\n1小時前\n丙\nM+1\n1小時前\n丙\n改成3個\n1小時前\n丁\n取消\n1小時前\n戊\nL+1\n1小時前\n戊\n取消\n剛剛'])).map(r => r.slice(0, 3)),
    [['好', '甲', 'D LL×1'], ['紅', '乙', 'B M×1'], ['好', '丙', 'B M×3'], ['寫取消，', '丁', ''], ['紅', '戊', 'C L×1']]); await see('後來又留言「取消」'); await shot('18-cancel');
  await p.locator('.bad [data-a=okRow]').first().click(); assert.equal(await p.locator('.bad').count(), 1); await p.locator('.bad [data-a=skip]').click(); await click('加入訂單（3 筆）'); await see('加入 3 筆');
  assert.deepEqual((await read('護膝', ['留言 2\n甲\n取消\n剛剛\n丙\n改M+1\n剛剛'])).map(r => r.slice(0, 3)), [['紅', '甲', ''], ['紅', '丙', 'B M×1']]); await see('客人要取消。請到取貨頁取消'); await see('客人要改數量');
  // 其他常見寫法
  const many = await ev(() => { const it = scope(), al = names(it), f = t => { const r = parseLine(t, it, [], al); return r.items.map(i => (i.id ? byId(it, i.id).name.split(' ')[1] : '?') + i.qty).join() + (r.stop ? '!' : ''); }; return ['m號+1', '2L', 'M加二', 'M一打', 'SM各1', 'M x2, L x1', '都+1', '改M+2', 'M+1 改 M+3', 'M+1 M+1'].map(f); });
  assert.deepEqual(many, ['M1', 'L2', 'M2', 'M12', 'S1,M1', 'M2,L1', 'S1,M1,L1,LL1', 'M2', 'M3', 'M2']);
  // 貼文字（編號接龍）
  await tab('讀接龍'); await click('全部重來'); await p.locator('[data-a=only]', { hasText: '歐包' }).click(); await p.locator('summary').click(); await p.fill('#raw', '歐包開團\n1. 阿美 +2\n2. 阿國 歐包3 ' + d1 + '\n3.'); await click('整理'); await see('核對一下');
  assert.deepEqual(await ev(() => S.rows.map(r => [r.name, r.items[0].qty])), [['阿美', 2], ['阿國', 3]]);
  // 試玩版的示範截圖
  await click('全部重來'); await click('用示範截圖'); await see('核對一下'); await shot('10-demo');
});

(async () => {
  const b = await chromium.launch(), ok = await Promise.all([customer, arrive, posts, reading].map(f => f(b))); await b.close();
  if (ok.every(Boolean)) console.log('全部通過'); else process.exit(1);
})();
