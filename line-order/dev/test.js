// node dev/build-demo.js && node dev/test.js [截圖資料夾] [要測的試玩檔]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const shots = process.argv[2];
const part = (name, body) => async b => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/讀圖第|ERR_FAILED/.test(m.text()) && errs.push(m.text()));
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
  await shot('1-shop'); const kinds = t => p.getByLabel('選擇款式：' + t).click(), pay = async () => { await ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); /* 填欄位會捲動畫面，等按鈕換好再判斷 */ if (await p.locator('[data-a=toBuy]').count()) { await click('下一步：確認明細'); await p.waitForTimeout(650); } await click('送出登記'); };
  // 一項一列、用小圖，點了才看整張海報；新品專區只放 7 天內上架的
  const hs = await p.locator('#goods section').evaluateAll(l => l.map(x => x.offsetHeight)); assert(hs.every(n => n <= 180), '商品列太高：' + hs); assert.equal(await p.locator('#goods .photo').count(), 0);
  assert.deepEqual(await p.locator('.fresh b').allInnerTexts(), ['造型吊飾', '亞麻蔓越莓歐包']); assert.deepEqual(await p.locator('.fresh i').allInnerTexts(), ['$250／2 個', '$120']);
  assert.deepEqual(await ev(() => [6, 7].map(n => isNew({ since: Utilities.formatDate(new Date(Date.now() - n * 864e5), TZ, 'yyyy-MM-dd') }))), [true, false]);
  await p.locator('.fresh').first().click(); assert.equal(await p.locator('#goods section').count(), 1); await see('四款'); await p.getByLabel('增加 造型吊飾 B').waitFor(); await click('查看全部商品');
  await p.getByLabel('放大圖片：公館紅棗乾').click(); await p.waitForFunction(() => { const i = document.querySelector('#zoom .photo'); return document.querySelector('#zoom').open && i && i.clientWidth > 300 && i.naturalWidth > 700; }); assert.match(await p.innerText('#zoom'), /煮茶煲湯也很方便[\s\S]*開封後請冷藏/); await shot('23-zoom'); await click('關閉'); assert(!await ev(() => document.querySelector('#zoom').open));
  // 列表直接露出文案開頭，長的才有「看更多」；放大海報時附完整文案
  assert.match(await p.locator('section', { hasText: '亞麻' }).locator('.tease').innerText(), /^外皮酥脆/); await see('回烤 5 分鐘'); await p.getByLabel('看更多介紹：亞麻蔓越莓歐包').click(); assert.equal(await p.locator('section .pre').innerText(), '外皮酥脆、內裡濕潤，每一口都吃得到蔓越莓。\n\n・300g\n・加入亞麻籽，回烤 5 分鐘風味更佳'); await p.getByLabel('收起介紹：亞麻蔓越莓歐包').click(); assert.equal(await p.locator('section .pre').count(), 0);
  assert(!await ev(() => /看更多/.test(vItem(Object.assign({}, S.shop.posts[3], { desc: '共四款，請依圖片選擇代號。' })))), '短文案不用放看更多'); assert.deepEqual(await ev(() => ['🌿🌿\n紅棗\n很甜', '———\n很甜\n・600g', ''].map(d => tease({ title: '紅棗', desc: d }))), ['很甜', '很甜 ・600g', '']);
  await kinds('公館紅棗乾');
  for (let i = 0; i < 3; i++) await p.getByLabel('增加 紅棗').click();
  await see('共 $470');
  assert.equal(await p.getByLabel('增加 造型吊飾 B').count(), 0); await kinds('造型吊飾'); await p.getByLabel('增加 造型吊飾 B').click(); assert(await p.locator('[data-a=send]').isDisabled()); await see('尚差 1 個即可成組');
  await p.getByLabel('增加 造型吊飾 D').click(); await see('共 $720');
  // 還沒看到明細時，按鈕先帶過去，不會直接送出
  await ev(() => { scrollTo(0, 0); bar(); }); await p.locator('.bar button').dblclick(); assert.equal(await ev(() => S.err + S.busy), 'false', '連點兩下不能直接送出'); await p.waitForTimeout(650); await p.waitForFunction(() => { const y = document.querySelector('#buy').getBoundingClientRect().top; return y >= 0 && y < innerHeight - 200; }); await click('送出登記'); await see('請填寫姓名'); await shot('24-buy'); await p.fill('#name', '=小紅'); await see('訂購明細'); await see('數量 3（含多件優惠）'); await pay(); await see('登記完成'); await see('$470'); await shot('2-done');
  assert.deepEqual(await ev(() => orderRows_().filter(r => r['姓名'] === '=小紅').map(r => [r['商品'], r['數量'], r['小計']])), [['紅棗', 3, 470], ['造型吊飾 B', 1, 125], ['造型吊飾 D', 1, 125]]);
  await click('返回商品頁'); await click('我的登記紀錄（2 筆）'); await click('取消此筆登記'); await click('再按一次'); await see('已取消');
  assert.equal(await ev(() => orderRows_().filter(r => r['狀態'] === '已取消').length), 1);

  // ---- 搜尋、分類：打字不能失去游標，購物車要保留；沒有分類就不顯示分類列
  const list = () => p.locator('#goods section h3').allInnerTexts();
  await p.getByLabel('增加 亞麻蔓越莓歐包').click(); await p.locator('#q').pressSequentially('藍莓'); assert.deepEqual(await list(), ['手工蛋糕']); assert.equal(await ev(() => document.activeElement.id), 'q'); await see('共 $120'); await shot('20-search');
  // 打字中畫面更新：游標留在原位；注音選字時不重畫、不搜尋，選完才更新
  await p.fill('#q', '手蛋糕'); await ev(() => { document.querySelector('#q').setSelectionRange(1, 1); render(); }); await p.keyboard.type('工'); assert.equal(await p.inputValue('#q'), '手工蛋糕'); assert.deepEqual(await list(), ['手工蛋糕']);
  await p.fill('#q', ''); const ime = await ev(() => { const q = document.querySelector('#q'), n = () => document.querySelectorAll('#goods section').length, go = (t, v) => { if (v != null) q.value = v; q.dispatchEvent(t === 'input' ? new InputEvent('input', { bubbles: true }) : new CompositionEvent(t, { bubbles: true })); }; q.focus(); go('compositionstart'); go('input', 'ㄌㄢ'); render(); const a = [n(), q.isConnected]; go('input', '藍莓'); go('compositionend'); return a.concat(n(), document.querySelector('#q').value, typing); });
  assert.deepEqual(ime, [4, true, 1, '藍莓', false]);
  await p.fill('#q', '紅棗 夾鏈'); assert.deepEqual(await list(), ['公館紅棗乾']); await p.fill('#q', '不存在的'); await see('查無符合的商品'); await p.fill('#q', '');
  assert.deepEqual(await p.locator('#goods h2').allInnerTexts(), ['食品', '日用品']); assert.deepEqual(await list(), await ev(() => ['食品', '日用品'].flatMap(c => S.shop.posts.filter(x => x.cat === c).map(x => x.title).reverse())), '同一分類內，新的在前'); assert.deepEqual(await ev(() => [[5, 5], [5, 7]].map(l => lowPrice({ mode: '單件', items: l.map(price => ({ price })) }))), ['$5', '$5 起']); await p.locator('[data-a=qCat]', { hasText: '日用品' }).click(); assert.deepEqual(await list(), ['造型吊飾']); await p.locator('[data-a=qCat]', { hasText: '全部' }).click(); assert.equal((await list()).length, 4);
  assert.deepEqual(await ev(() => [cats([{ cat: '' }, {}]), cats([{ cat: '食品' }, { cat: '' }])]), [[], ['食品', '其他']]);
  await ev(() => { S.open = {}; S.post = S.shop.posts[2].id; render(); }); assert.deepEqual(await list(), ['手工蛋糕']); await see('每天早上現做'); await p.getByLabel('增加 原味 4吋').waitFor(); await ev(() => { S.open = { mine: true }; }); await click('查看全部商品'); assert.equal((await list()).length, 4); // 從連結直接開到某項商品
  await p.getByLabel('減少 亞麻蔓越莓歐包').click(); assert(!await ev(() => /"(src|points)"/.test(JSON.stringify(getShop()))), '海報原圖不用給顧客');

  // ---- 伺服器防呆
  const g = await ev(() => {
    __ocr = ['x']; // 讓試玩版走到真正的 adminOcr
    const d = getShop().data, a = d.posts[0].items[0], set = d.posts[3], q = { requestId: 'x', name: '測', items: [{ id: a.id, qty: 1 }], total: 170 }, t = o => placeOrder(Object.assign({}, q, o));
    return [t({ requestId: 'b', total: 1 }).error, t({ requestId: 'c', date: '2020-01-01' }).error, t({ requestId: 'd', items: [{ id: a.id, qty: -1 }] }).error, t({ requestId: 'e', items: [{ id: set.items[0].id, qty: 1 }] }).error, t({ requestId: 'f', items: [{ id: 'nope', qty: 1 }] }).error,
      t({}).data[0].code === t({}).data[0].code, ['adminData', 'adminOcr', 'adminImport', 'adminSetStatus', 'adminSetDate', 'adminSetShip', 'adminSavePost', 'adminSetOn', 'adminSaveSettings'].every(f => window[f]('bad', 'x', []).auth), adminLogin('no').error, (() => { try { setPassword(); return 'OPEN'; } catch (e) { return 'blocked'; } })()];
  });
  assert.match(g[0], /價格/); assert.match(g[1], /日期/); assert.match(g[2], /數量/); assert.match(g[3], /尚差 1/); assert.match(g[4], /不存在/); assert.deepEqual(g.slice(5), [true, true, '密碼錯誤。', 'blocked']);
  assert(await ev(() => { for (let k = 0; k < 500; k++) { const R = n => 1 + Math.floor(Math.random() * n), p = Math.random() < .5 ? { mode: '成組', setSize: R(4) + 1, setPrice: R(500), items: [] } : { mode: '單件', items: [0, 1, 2].map(id => ({ id, price: R(300), bulkQty: Math.random() < .5 ? R(3) + 1 : '', bulkPrice: R(500) })) }, l = [0, 1, 2].map(id => ({ id, qty: R(9) })); if (JSON.stringify(cost(p, l)) !== JSON.stringify(cost_(p, l))) return false; } return true; }), '前後端算錢不一致');

  // ---- 現貨選日期、宅配、預購不能選日期
  await kinds('公館紅棗乾'); await p.getByLabel('增加 紅棗').click(); await see('此為預購商品，到貨後將於群組通知'); assert.equal(await p.locator('#fdate').count(), 0);
  await kinds('手工蛋糕'); await p.getByLabel('增加 原味 4吋').click(); await see('現貨取貨日期'); await see('預購商品'); await p.fill('#fdate', soon); await p.fill('#name', '阿混'); await shot('11-mix'); await pay(); await see('登記完成'); await see(' 取貨');
  assert.deepEqual(await ev(() => orderRows_().filter(r => r['姓名'] === '阿混').map(r => [r['商品'], r['狀態'], r['取貨日期'], r['取貨方式']])), [['紅棗', '已登記', '', '自取'], ['原味 4吋', '已到貨', soon, '自取']]);
  await click('返回商品頁'); await p.waitForFunction(() => document.querySelectorAll('[data-a=cancel]').length === 3); // 吊飾、紅棗、蛋糕
  const c2 = await ev(() => { const code = orderRows_().find(r => r['姓名'] === '阿混' && r['商品'] === '原味 4吋')['訂單編號'], set = d => setCol_(rowsOf_([code]), '取貨日期', d), was = orderRows_().find(r => r['訂單編號'] === code)['取貨日期']; set(today_()); const a = cancelOrder(code).error; set(was); return [a, cancelOrder(code).ok]; });
  assert.match(c2[0], /已開始處理/); assert.equal(c2[1], true, '取貨日前，現貨要能自己取消');
  await p.getByLabel('增加 原味 4吋').click(); await click('宅配到家'); await see('含運費共 $380'); await see('商品共 $280'); assert.equal(await p.locator('#fdate').count(), 0); await pay(); await see('選擇宅配時');
  await p.fill('#fto', '王小明'); await p.fill('#fphone', '0912345678'); await p.fill('#faddr', '示範市示範路 2 號 3 樓'); await see('僅用於寄送本次商品'); await shot('12-ship'); await pay(); await see('登記完成'); await see('將盡快寄出');
  assert.deepEqual(await ev(() => { const r = orderRows_().pop(); return [r['取貨方式'], r['收件人'], r['電話'], r['地址'], r['取貨日期']]; }), ['宅配', '王小明', '0912345678', '示範市示範路 2 號 3 樓', '']);
  const leak = await ev(() => JSON.stringify([getShop(), myOrders(orderRows_().map(r => r['訂單編號'])), load('mine', []), S.last])); assert(!/0912345678|示範路/.test(leak), '電話地址外流');
  const sh = await ev(() => { const d = getShop().data, cake = d.posts.find(x => x.title === '手工蛋糕').items[0], q = { requestId: 'z1', name: '測', method: '宅配', items: [{ id: cake.id, qty: 1 }], total: 280, to: '甲', phone: '0912', addr: '短' }, a = placeOrder(q).error; const set = settings_(); put_(TABS.settings, 2, [['店名', set.shop], ['宅配', '沒有']].map(x => ({ '項目': x[0], '內容': x[1] }))); CacheService.getScriptCache().remove('shop'); return [a, placeOrder(Object.assign({}, q, { requestId: 'z2', phone: '0912345678', addr: '示範市示範路 9 號' })).error]; });
  assert.match(sh[0], /收件人、電話及地址/);

});

const arrive = part('到貨通知與取貨', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login(); await shot('3-posts');
  await p.locator('.card', { hasText: '公館紅棗乾' }).locator('[data-a=notice]').click(); await see('待通知 4 筆');
  // 到貨不夠：紅棗登記 5 包只到 2 包，先登記的先拿，通知裡交代還要等的人
  await p.locator('summary', { hasText: '到貨數量不足' }).click(); await p.getByLabel('紅棗 到貨數量').fill('2'); await p.getByLabel('紅棗 到貨數量').blur(); await p.waitForFunction(() => S.note.short); await shot('19-short');
  assert.deepEqual(await ev(() => live().filter(o => o.post === S.note.id && o.status === '已登記').map(o => [o.name, !S.note.no[o.code]])), [['小魚', true], ['阿宏', false], ['Mei 林', true], ['小晴', false]]);
  await p.getByLabel('紅棗 到貨數量').fill(''); await p.getByLabel('紅棗 到貨數量').blur(); await p.waitForFunction(() => !S.note.short); assert.equal(await p.locator('.tick input:checked').count(), 4);
  await p.getByLabel('紅棗 到貨數量').fill('4'); await p.getByLabel('紅棗 到貨數量').blur(); await see('分配後剩餘 1'); // 小晴要 2 包，剩 1 包不夠
  await p.locator('.tick', { hasText: '阿宏' }).locator('input').uncheck(); await p.locator('.tick', { hasText: '小晴' }).locator('input').check(); await see('分配後剩餘 0'); await click('確認到貨並產生通知（3 筆）'); await see('已標記到貨'); await shot('4-notice');
  assert.match(await p.innerText('#msg'), /【公館紅棗乾】到貨通知\n@小魚 @Mei 林\n您的商品已到貨，敬請前來取貨。[\s\S]*@小晴\n您的宅配商品已到貨，將盡快寄出。\n\n本批到貨數量不足，依登記順序優先安排。\n@阿宏\n您的商品將於下一批到貨後另行通知/); await see('待通知 1 筆');
  // 依日期：一打開就是今天；逾期、未約定日期各自一格；取完的留在當天名單並標示
  await tab('取貨'); await see('待取 2 人，應收 $840'); await see('另有 2 人的商品已到貨、尚未約定日期'); await shot('30-today');
  assert.deepEqual(await p.locator('.day').evaluateAll(l => l.map(b => [b.querySelector('b').textContent, b.querySelector('i').textContent, b.getAttribute('aria-pressed')])), [['逾期', '1 人', 'false'], ['今天', '2 人', 'true'], ['明天', '1 人', 'false'], ['未約定', '2 人', 'false']]);
  assert.deepEqual(await p.locator('#list h3').allInnerTexts(), ['小凱', '雅雯'], '同一天依取貨時間排列');
  await p.locator('.card', { hasText: '小凱' }).locator('[data-a=picked]').click(); await see('待取 1 人，應收 $520；已取 1 人'); await click('更新'); await p.waitForFunction(() => !S.busy); assert.deepEqual(await p.locator('#list h3').allInnerTexts(), ['雅雯', '小凱'], '取完的排到後面');
  assert.match(await ev(() => listText()), /^今天 \d+\/\d+（.）取貨\n待取 1 人，應收 \$520；已取 1 人\n\n原味 6吋 ×1\n/);
  await p.locator('.day.late').click(); await see('逾期未取'); assert.deepEqual(await p.locator('#list h3').allInnerTexts(), ['文文']);
  // 頁面放到隔天再打開：原本的明天變成今天，今天沒取的變逾期
  await tab('取貨'); await ev(() => { window.__today = today_; const t = new Date(Date.parse(today_()) + 864e5).toISOString().slice(0, 10); today_ = () => t; quiet(); }); await p.waitForFunction(() => document.querySelector('.day[aria-pressed=true]').innerText.startsWith('今天') && document.querySelector('#list h3').innerText === '阿芳'); assert.equal(await p.locator('.day.late i').innerText(), '2 人');
  await ev(() => { today_ = window.__today; quiet(); }); await p.waitForFunction(() => S.data.today === today_()); await p.locator('.day', { hasText: '今天' }).click(); await p.waitForFunction(() => document.querySelector('#list h3').innerText === '雅雯');
  // 店家正在操作時，背景更新不能蓋掉
  assert.equal(await ev(async () => { const o = S.data.orders.find(x => x.name === '雅雯'); quiet(); act.n++; o.name = '測試中'; await new Promise(r => setTimeout(r, 400)); const same = S.data.orders.includes(o); o.name = '雅雯'; return same; }), true);
  // 資料沒變就不重畫；已經往下滑時只提示，名單不移動，才不會按到別人
  const still = down => ev(async down => { const el = document.querySelector('#list'); if (down) { S.data.orders[0].note = '不同'; scrollTo(0, 400); } quiet(); await new Promise(r => setTimeout(r, 400)); const same = el.isConnected; delete S.data.orders[0].note; scrollTo(0, 0); return [same, document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent]; }, down);
  await click('更新'); await p.waitForFunction(() => !S.busy); assert.equal((await still(false))[0], true); assert.deepEqual(await still(true), [true, '訂單有更新，請點選上方「更新」']); await click('更新'); await p.waitForFunction(() => !S.busy);
  await p.locator('.day[data-v=N]').click(); await see('可取貨合計 $300'); await see('數量 2（含多件優惠）'); await shot('5-pick');
  assert.match(await ev(() => listText()), /小魚　合計 \$300\n   紅棗 ×2 \$300\n2. Mei 林　合計 \$340\n   枸杞 ×1 \$340/); // 每個人的每樣商品都有自己的金額
  await p.locator('.card', { hasText: '小魚' }).locator('[data-a=picked]').click(); await see('已取貨 ✓');
  await p.fill('#find', '阿宏'); await see('尚未到貨'); assert.equal(await p.locator('#list h3').count(), 1);
  await click('修改訂單'); assert.equal(await p.locator('[data-od]').count(), 0, '預購沒到貨不能約日期');
  await p.fill('#find', 'Mei'); await click('修改訂單'); await p.locator('[data-od]').first().fill(soon); await p.waitForFunction(d => orderRows_().find(r => r['姓名'] === 'Mei 林')['取貨日期'] === d, soon);
  // 宅配：要寄出、改地址、寄出了
  await p.fill('#find', ''); assert.equal(await p.locator('.day', { hasText: '未約定' }).locator('i').innerText(), '0 人', '約好日期後要移到那一天'); await click('待寄出'); await see('待寄出合計 $400'); await see('示範市示範路 1 號'); await shot('13-send');
  await click('修改訂單'); await click('修改收件資料'); await p.locator('[data-h=phone]').fill('0987654321'); await click('儲存收件資料'); await see('已儲存'); await see('0987654321');
  await click('確認寄出'); await see('已寄出 ✓');
  // 舊版留下的訂單沒有文字格式，補電話時開頭的 0 不能不見
  assert.equal(await ev(() => { const r = orderRows_().find(x => x['姓名'] === '阿宏'); Object.keys(__sheets['訂單'].f).forEach(k => { if (+k.split(',')[1] > 13) delete __sheets['訂單'].f[k]; }); adminSetShip(S.token, r['訂單編號'], { method: '宅配', to: '阿宏', phone: '0911222333', addr: '示範市示範路 5 號' }); return orderRows_().find(x => x['姓名'] === '阿宏')['電話']; }), '0911222333');

});

const posts = part('貼文、圖片、設定', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  assert.equal(await p.getByText('返回後台').count(), 0, '顧客不能看到後台按鈕'); await login();
  // 後台每一頁都能直接到前台，再回到原本那一頁；填到一半的貼文要還在
  for (const t of ['讀取接龍', '取貨', '設定', '貼文']) {
    await tab(t); const b = p.getByRole('button', { name: '查看顧客頁面' }); assert.equal(await b.count(), 1); assert((await b.boundingBox()).y < 100, t + ' 頁的前台按鈕要在最上方');
    await b.click(); await see('新品專區'); if (t === '貼文') await shot('25-preview'); await click('返回後台'); await p.locator('nav button[aria-pressed=true]', { hasText: t }).waitFor(); await p.waitForFunction(() => !S.busy);
  }
  await shot('26-admin'); await click('新貼文'); await p.fill('#etitle', '寫到一半'); await click('查看顧客頁面'); await see('新品專區'); await click('返回後台'); await p.waitForFunction(() => !S.busy); assert.equal(await p.inputValue('#etitle'), '寫到一半'); await click('不儲存');
  // 剛上架的商品，切到前台就要看得到；登出後按鈕要消失
  await ev(() => { adminSavePost(S.token, { title: '切換測試', desc: '', supply: '預購', mode: '單件', photos: [], items: [{ code: '', name: '', price: 10, unit: '個' }] }); }); await click('查看顧客頁面'); await p.locator('#goods h3', { hasText: '切換測試' }).waitFor(); await click('返回後台'); await tab('設定'); await click('登出'); await click('查看顧客頁面'); await see('新品專區'); assert.equal(await p.getByText('返回後台').count(), 0); await p.reload(); await see('手工蛋糕'); await login();
  // 填到一半被重新載入，草稿要還在
  const paste = t => ev(t => { const x = document.querySelector('#edesc'); x.value = t; x.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' })); }, t);
  await tab('貼文'); await click('新貼文'); await p.fill('#etitle', '草稿測試'); await p.fill('#edesc', '寫到一半'); await p.reload(); await login(); await click('新貼文'); await see('已載入未完成的草稿');
  assert.deepEqual([await p.inputValue('#etitle'), await p.inputValue('#edesc')], ['草稿測試', '寫到一半']); await click('不儲存'); await click('新貼文'); assert.equal(await p.inputValue('#etitle'), '');
  // 店長貼上自己的文案：清掉 AI 的符號和開場白，第一行帶入標題，內容不動
  await click('使用已完成的海報'); await click('複製製圖指令'); await see('請先填寫價格'); await p.getByLabel('價格', { exact: true }).fill('60'); await click('複製製圖指令'); await see('請先貼上文案');
  await paste('沒問題！以下是團購文案：\n\n**🌿 雙色饅頭 🌿**\n\n護眼明目，好吃，台灣唯一\n\n---\n\n* 成分：麵粉、抹茶\n* 冷凍保存');
  assert.deepEqual([await p.inputValue('#etitle'), await p.inputValue('#edesc')], ['雙色饅頭', '🌿 雙色饅頭 🌿\n\n護眼明目，好吃，台灣唯一\n\n・成分：麵粉、抹茶\n・冷凍保存']); await see('可能被認定為誇大'); await see('須有佐證資料');
  const take = (t, title) => ev(([t, title]) => { const e = { title, desc: t }; takeCopy(e); return [e.title, e.desc, dropTitle(e)]; }, [t, title]);
  assert.deepEqual(await take('冬天想喝熱的？\n這包很香。', ''), ['冬天想喝熱的？', '冬天想喝熱的？\n這包很香。', '這包很香。']); // 改了標題，第一行不能跟著不見
  assert.deepEqual(await take('冬天想喝熱的？\n這包很香。', '黑糖薑茶'), ['黑糖薑茶', '冬天想喝熱的？\n這包很香。', '冬天想喝熱的？\n這包很香。']);
  // GPT 常見的開場白、結尾客套話、引用和跳脫符號；自己寫的句子不能被刪
  assert.deepEqual(await take('當然可以！以下是適合 LINE 團購的版本：\n\n> **黑糖薑茶**\n> 暖暖喝一杯\n\n### 特色\n- 台灣黑糖\n- 單包 \\*30g\\*\n\n---\n\n如果你需要，我也可以幫你改成更活潑的版本！', ''), ['黑糖薑茶', '黑糖薑茶\n暖暖喝一杯\n\n特色\n・台灣黑糖\n・單包 *30g*', '暖暖喝一杯\n\n特色\n・台灣黑糖\n・單包 *30g*']);
  assert.deepEqual((await take('黑糖薑茶\n如果你怕冷，這包很適合。\n需要的話留言 +1', ''))[1], '黑糖薑茶\n如果你怕冷，這包很適合。\n需要的話留言 +1');
  assert.deepEqual(await take('只有一行', ''), ['', '只有一行', '只有一行']); assert.deepEqual((await take('這是我最推的一款\n很好用', ''))[1], '這是我最推的一款\n很好用');
  await p.fill('#etitle', '測試組合'); await click('新增款式'); await p.locator('[data-k=name]').nth(0).fill('原味'); await p.locator('[data-k=name]').nth(1).fill('抹茶');
  await p.setInputFiles('#file', [1, 2].map(i => ({ name: i + '.png', mimeType: 'image/png', buffer: png }))); await p.getByAltText('圖 2').waitFor(); await shot('6-edit');
  assert.match(await ev(() => aiText(S.edit)), /品名：測試組合[\s\S]*A 原味 \$60／個\nB 抹茶 \$60／個\n文案：\n🌿 雙色饅頭/);
  // 選擇產品照片就自動出海報；改價格要跟著變；療效字不能上海報
  await click('上傳照片，自動製作海報'); await click('上架並產生'); await see('尚未選擇產品照片');
  await p.setInputFiles('#prod', { name: 'p.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => { const i = document.querySelector('#made'); return i && i.naturalWidth === 1080 && i.naturalHeight === 1350; }); await shot('16-auto');
  const was = await ev(() => S.edit.made); await p.getByLabel('A 價格').fill('65'); await p.waitForFunction(w => S.edit.made !== w && document.querySelector('#made').src === S.edit.made, was); assert(await ev(() => S.edit.made.length <= 4e5));
  assert.deepEqual(await ev(() => points({ title: '枸杞', points: null, desc: '枸杞\n護眼明目，顆粒大又飽滿。\n・全台第一\n・600g 夾鏈袋裝\n・2 包 $300\n・開封後請冷藏' })), ['600g 夾鏈袋裝', '開封後請冷藏', '顆粒大又飽滿']);
  // 真實文案常見寫法：價格單獨一行、規格與成分、「特色：說明」；標題的括號不能拆成一半
  assert.deepEqual(await ev(() => points({ title: '防風手套', points: null, desc: '防風手套\n$280\n280元\n#時尚簡約風\n✔ 可觸控螢幕：戴著也能滑手機\n尺寸：約長 23.5cm\n成分：聚酯纖維，彈性纖維\n瓶身：不鏽鋼（樹脂塗層）\n✔ 改善睡眠\n以前買過那種很難戴的手套嗎？\n內裡刷毛，保暖舒適' })), ['可觸控螢幕', '時尚簡約風', '內裡刷毛']);
  assert.deepEqual(await ev(() => ['【季節限定】老欉柳丁來囉！', '【公館紅棗乾】', '紅棗乾】與【枸杞', '🌿抹茶（40g）'].map(plain)), ['【季節限定】老欉柳丁來囉！', '公館紅棗乾', '【紅棗乾】與【枸杞】', '抹茶（40g）']);
  assert(await ev(() => { draft(); const d = localStorage.getItem('draft') || JSON.stringify(load('draft', {})); return d.length < 5000; }), '草稿不能存照片');
  await p.getByLabel('A 價格').fill('60'); await click('使用已完成的海報'); assert.equal(await p.locator('.pv').count(), 2);
  await click('上架並產生'); await see('發布至 LINE'); await see('長按圖片即可儲存'); await shot('7-publish'); assert.match(await p.innerText('#post'), /A 原味 💰\$60／個[\s\S]*https:[\s\S]*於下方留言：A\+1、B\+1/); await click('完成');
  assert(await ev(() => { const x = posts_().find(q => q.title === '測試組合'); return x.small && getPhotos([x.small]).data[x.small].length < 45000; }), '自己的海報也要有小圖');
  const kept = await ev(() => { const x = posts_().find(q => q.title === '測試組合'), r = getPhotos(x.photos).data; return x.photos.map(i => r[i].length); }); assert(kept.length === 2 && kept.every(n => n > 1e5 && n <= 4e5));
  await p.locator('.card', { hasText: '測試組合' }).locator('[data-a=edit]').click(); await click('✕'); await click('儲存'); await see('已儲存');
  assert.equal(await ev(() => posts_().find(q => q.title === '測試組合').items.map(i => i.name).join()), '抹茶');

  // 自動海報上架：只存海報一張，發文頁看得到
  await click('新貼文'); await p.getByLabel('價格', { exact: true }).fill('120'); await paste('抹茶餅乾\n酥脆不膩。\n・奶蛋素'); await p.setInputFiles('#prod', { name: 'p.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => S.edit.made); await click('上架並產生'); await see('發布至 LINE');
  await p.waitForFunction(() => { const i = document.querySelector('[alt="海報 1"]'); return i && i.naturalWidth === 1080; }); assert.equal(await ev(() => posts_().find(q => q.title === '抹茶餅乾').photos.length), 1); await shot('17-pub'); await click('完成');
  // 之後改價格，海報要跟著更新；原本的照片要留著
  const poster = () => ev(() => { const x = posts_().find(q => q.title === '抹茶餅乾'); return [x.photos.length, getPhotos(x.photos).data[x.photos[0]], x.src, x.cat, x.points, x.small, (getPhotos([x.small]).data[x.small] || '').length]; }), before = await poster();
  await p.locator('.card', { hasText: '抹茶餅乾' }).locator('[data-a=edit]').click(); await p.waitForFunction(() => S.edit && S.edit.made); await p.getByLabel('價格', { exact: true }).fill('99'); await click('保健品'); await p.waitForTimeout(500); await click('儲存'); await see('已儲存');
  const after = await poster(); assert.equal(after[0], 1); assert.notEqual(after[1], before[1], '海報要換成新價格'); assert.equal(after[2], before[2]); assert(after[2] && after[3] === '保健品'); assert(after[5] && after[5] === before[5] && after[6] < 45000, '小圖要沿用而且要小：' + after[6]);
  assert.equal(await ev(() => { const used = [].concat(...posts_().map(x => x.photos.concat(x.src || [], x.small || []))); return Object.keys(index_(read_(TABS.photos).map(r => ({ id: r['照片編號'] })))).filter(k => !used.includes(k)).length; }), 0, '用不到的照片要刪掉');
  // 選照片失敗：訊息在旁邊，原本那張留著；重新載入後照片還在；iPhone 的 HEIC 要說清楚
  await p.route('**/cdn.jsdelivr.net/**', r => r.abort()); await click('新貼文'); const pick = (buffer, name) => p.setInputFiles('#prod', { name, mimeType: '', buffer });
  await pick(png, 'a.png'); await p.waitForFunction(() => S.edit.made && !S.making); await pick(Buffer.from('xx'), 'b.jpg'); await see('此圖片無法開啟'); assert(await ev(() => S.edit.raw && document.querySelector('#made').src === S.edit.made)); await shot('21-picerr');
  await pick(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(900)]), 'c.heic'); await see('HEIC 格式'); await p.reload(); await login(); await click('新貼文'); await p.waitForFunction(() => S.edit.raw && S.edit.made); await click('不儲存'); await click('新貼文'); assert(!await ev(() => S.edit.raw)); await click('不儲存');
  // 貼文搜尋
  await p.locator('#gq').pressSequentially('蔓越莓'); assert.deepEqual(await p.locator('#plist h3').allInnerTexts(), ['亞麻蔓越莓歐包']); await shot('22-posts'); await p.fill('#gq', '');

  // 設定、下架再開
  await tab('設定'); await p.fill('#nd', soon); await p.fill('#nt', '晚上'); await click('儲存設定'); await p.waitForFunction(() => settings_().dates.length && !S.busy); assert.deepEqual(await ev(() => [settings_().dates, settings_().slots]), [[soon], ['晚上']]);
  await tab('貼文'); await p.locator('.card', { hasText: '手工蛋糕' }).locator('[data-a=off]').click(); await see('已下架 1 篇'); await p.locator('summary').click(); await click('重新上架'); await click('上架並產生'); await see('發布至 LINE');
  assert.deepEqual(await ev(() => posts_(sold_()).filter(q => q.title === '手工蛋糕').map(q => [q.on, q.items.length, q.items[0].sold])), [[false, 4, 1], [true, 4, 0]]);
});

const reading = part('讀取接龍', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login();
  const [d1, d2] = await ev(() => [3, 7].map(n => { const d = Utilities.formatDate(new Date(Date.now() + n * 864e5), TZ, 'yyyy-MM-dd'); return +d.slice(5, 7) + '/' + +d.slice(8); }));
  const read = async (title, texts) => {
    await tab('讀取接龍'); if (await p.locator('[data-a=reparse]').count()) await click('重新開始');
    await p.locator('[data-a=only]', { hasText: title }).click(); await ev(t => { __ocr = t; }, texts);
    await p.setInputFiles('#shots', texts.map((_, i) => ({ name: i + '.png', mimeType: 'image/png', buffer: png }))); await see('核對訂單');
    return ev(() => S.rows.map(r => [r.use ? badRow(r) ? '紅' : '好' : r.dup.slice(0, 4), r.name, r.items.map(i => (i.id ? byId(scope(), i.id).name : '?') + '×' + i.qty).join(), r.date ? +r.date.slice(5, 7) + '/' + +r.date.slice(8) : '', r.time, r.note]));
  };
  // 貼文清單要連動：別的手機上架的會出現；選過的下架後要重選，不能默默改用全部商品比對
  const which = () => p.locator('#which button').allInnerTexts(); await tab('讀取接龍'); assert(!(await which()).includes('連動測試'));
  const nid = await ev(() => adminSavePost(S.token, { title: '連動測試', desc: '', supply: '預購', mode: '單件', photos: [], items: [{ code: '', name: '', price: 10, unit: '個' }] }).data); await tab('貼文'); await tab('讀取接龍'); await p.locator('#which button', { hasText: '連動測試' }).click(); assert.equal(await ev(() => scope().length), 1);
  await ev(id => { adminSetOn(S.token, id, false); }, nid); await tab('貼文'); await tab('讀取接龍'); await p.waitForFunction(() => !S.only); assert(!(await which()).includes('連動測試')); assert.match(await ev(() => notReady()), /請先選擇留言所屬的貼文/);
  await tab('貼文'); await tab('讀取接龍'); await ev(() => { window.__same = document.querySelector('#shots'); }); await p.waitForTimeout(300); assert(await ev(() => window.__same.isConnected), '背景更新不能換掉選檔案的欄位');
  await ev(() => { __ocrFail = 1; }); // 第一次被限流，應自動重試
  assert.deepEqual(await read('造型吊飾', ['21:36\n某某團購 (500)\nLINE POINTS 20點直達\n留言 5 回應\nabc 湯圓\nC+1\n10小時前\nwilly\nB+D各1個，共1組\n9小時前\n花花世界 小美\nb+d 各1個\n謝謝\n9小時前\n⭐店長・貼文者\n@abc 湯圓 兩個一組\n6小時前\n說些什麼吧']),
    [['紅', 'abc 湯圓', '造型吊飾 C×1', '', '', ''], ['好', 'willy', '造型吊飾 B×1,造型吊飾 D×1', '', '', ''], ['好', '花花世界 小美', '造型吊飾 B×1,造型吊飾 D×1', '', '', '']]);
  assert.equal(await ev(() => Object.keys(__docs).length), 0, '暫存檔沒刪');
  assert(await p.locator('[data-a=import]').isDisabled()); await p.locator('.bad [data-a=skip]').click(); await click('加入訂單（2 筆）'); await see('已加入 2 筆');
  const cake = ['留言 6\n回應\n月小亮\n野生藍莓🫐1個* 6吋\n' + d1 + ' (三) 晚上取貨。\n1\n1天前的11:10\n⭐店長・貼文者\n@月小亮 好的\n1天前的11:27\n林小雲\n原味*1，22/23晚取\n1天前的17:01\n林小雲\n' + d1 + ' (w3)晚取\n1天前的17:02\nmika\n原味4吋1個，' + d2 + '星期二晚上共修前\n取\n15小時前\n明明\n藍莓4吋一個',
    '留言 6\n明明\n藍莓4吋一個\n原味 4吋 兩個\n' + d1 + '(三)取\n12小時前\nLin B\n@Amy 小張 @明明 到貨\n2小時前'];
  assert.deepEqual(await read('手工蛋糕', cake), [['好', '月小亮', 'D 野生藍莓 6吋×1', d1, '晚上', ''], ['紅', '林小雲', '?×1', d1, '晚上', ''], ['好', 'mika', 'A 原味 4吋×1', d2, '晚上', '共修前 取'], ['好', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', ''], ['重複出現', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', '']]);
  await see('內容不明確'); await shot('8-review'); await p.locator('.bad select[data-k=id]').selectOption({ label: 'B 原味 6吋' }); await click('加入訂單（4 筆）'); await see('加入 4 筆'); await shot('9-pick');
  assert.deepEqual((await read('手工蛋糕', cake)).map(r => r[0]), ['已登記過', '已登記過', '已登記過', '已登記過', '重複出現']); // 補過尺寸的那筆也認得
  assert.equal((await read('手工蛋糕', ['留言 1\nmika\n原味4吋3個\n1小時前']))[0][0], '好'); await see('此貼文已登記過'); // 改數量要提醒
  assert.deepEqual(await read('公館紅棗乾', ['留言 3\n大頭\n紅棗2包 枸杞1包\n1小時前\n小強\n我要2包紅棗 不要太甜\n1小時前\n安安\n+2\n剛剛']), [['好', '大頭', 'A 紅棗×2,B 枸杞×1', '', '', ''], ['好', '小強', 'A 紅棗×2', '', '', '不要太甜'], ['紅', '安安', '?×2', '', '', '']]);
  // 宅配要認得；預購寫的日期只能放備註，不能當成取貨日
  assert.deepEqual(await read('公館紅棗乾', ['留言 2\n阿珠\n紅棗2包 宅配\n1小時前\n阿水\n紅棗1包 ' + d1 + '拿\n1小時前']), [['好', '阿珠', 'A 紅棗×2', '', '', ''], ['好', '阿水', 'A 紅棗×1', '', '', '顧客希望 ' + d1 + ' 取貨']]);
  assert.deepEqual(await ev(() => S.rows.map(r => r.method)), ['宅配', '自取']); await see('補填地址'); await shot('14-review2'); await click('加入訂單（2 筆）'); await see('已加入 2 筆');
  await p.fill('#find', '阿珠'); await see('尚未填寫收件地址'); assert.deepEqual(await ev(() => orderRows_().slice(-2).map(r => [r['取貨方式'], r['取貨日期'], r['狀態']])), [['宅配', '', '已登記'], ['自取', '', '已登記']]);
  // 電腦版記事本：上面有海報字、沒有「留言」標題、寫尺寸、時間寫「前天」
  await ev(() => { const v = adminSavePost(S.token, { title: '護膝', desc: '', supply: '預購', mode: '單件', setSize: 2, setPrice: '', photos: [], items: ['S', 'M', 'L', 'LL'].map((n, i) => ({ code: 'ABCD'[i], name: n, price: 100, unit: '個', limit: '', bulkQty: '', bulkPrice: '' })) }); if (!v.ok) throw new Error(v.error); }); await ev(() => refresh().then(render));
  const pc = '護膝\n一般/M號 34~37cm\n較大/L號 37~40cm\n+4\n4\n12月22日 上午 10:25\nkiki 圓仔\nM,2個\n12月22日 下午 12:28\nwenwen\nL+2。\n前天 下午 5:20\n小青\nS、M各1\n前天 下午 6:20\n小編\n@kiki 圓仔 @wenwen 到貨\n前天 下午 8:18\n請寫下您的留言\n貼文';
  assert.deepEqual((await read('護膝', [pc])).map(r => r.slice(0, 3)), [['好', 'kiki 圓仔', 'B M×2'], ['好', 'wenwen', 'C L×2'], ['好', '小青', 'A S×1,B M×1']]);
  assert.deepEqual((await read('護膝', ['留言 6\n甲\nLL\n1小時前\n乙\nM+1 取消\n1小時前\n丙\nM+1\n1小時前\n丙\n改成3個\n1小時前\n丁\n取消\n1小時前\n戊\nL+1\n1小時前\n戊\n取消\n剛剛'])).map(r => r.slice(0, 3)),
    [['好', '甲', 'D LL×1'], ['紅', '乙', 'B M×1'], ['好', '丙', 'B M×3'], ['留言取消', '丁', ''], ['紅', '戊', 'C L×1']]); await see('其後留言「取消」'); await shot('18-cancel');
  await p.locator('.bad [data-a=okRow]').first().click(); assert.equal(await p.locator('.bad').count(), 1); await p.locator('.bad [data-a=skip]').click(); await click('加入訂單（3 筆）'); await see('加入 3 筆');
  assert.deepEqual((await read('護膝', ['留言 2\n甲\n取消\n剛剛\n丙\n改M+1\n剛剛'])).map(r => r.slice(0, 3)), [['紅', '甲', ''], ['紅', '丙', 'B M×1']]); await see('顧客要求取消。請至取貨頁取消'); await see('顧客要求修改數量');
  // 其他常見寫法
  const many = await ev(() => { const it = scope(), al = names(it), f = t => { const r = parseLine(t, it, [], al); return r.items.map(i => (i.id ? byId(it, i.id).name.split(' ')[1] : '?') + i.qty).join() + (r.stop ? '!' : ''); }; return ['m號+1', '2L', 'M加二', 'M一打', 'SM各1', 'M x2, L x1', '都+1', '改M+2', 'M+1 改 M+3', 'M+1 M+1'].map(f); });
  assert.deepEqual(many, ['M1', 'L2', 'M2', 'M12', 'S1,M1', 'M2,L1', 'S1,M1,L1,LL1', 'M2', 'M3', 'M2']);
  // 貼文字（編號接龍）
  await tab('讀取接龍'); await click('重新開始'); await p.locator('[data-a=only]', { hasText: '歐包' }).click(); await p.locator('summary').click(); await p.fill('#raw', '歐包開團\n1. 阿美 +2\n2. 阿國 歐包3 ' + d1 + '\n3.'); await click('整理'); await see('核對訂單');
  assert.deepEqual(await ev(() => S.rows.map(r => [r.name, r.items[0].qty])), [['阿美', 2], ['阿國', 3]]);
  // 試玩版的示範截圖
  await click('重新開始'); await click('使用示範截圖'); await see('核對訂單'); await shot('10-demo');
});

(async () => {
  const b = await chromium.launch(), ok = await Promise.all([customer, arrive, posts, reading].map(f => f(b))); await b.close();
  if (ok.every(Boolean)) console.log('全部通過'); else process.exit(1);
})();
