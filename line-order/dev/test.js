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
      t({}).data[0].code === t({}).data[0].code, ['adminData', 'adminOcr', 'adminImport', 'adminSetStatus', 'adminSetDate', 'adminSavePost', 'adminSetOn', 'adminSaveSettings'].every(f => window[f]('bad', 'x', []).auth), adminLogin('no').error, (() => { try { setPassword(); return 'OPEN'; } catch (e) { return 'blocked'; } })()];
  });
  assert.match(g[0], /價格/); assert.match(g[1], /日期/); assert.match(g[2], /數量/); assert.match(g[3], /還差 1/); assert.match(g[4], /不存在/); assert.deepEqual(g.slice(5), [true, true, '密碼不對。', 'blocked']);
  assert(await ev(() => { for (let k = 0; k < 500; k++) { const R = n => 1 + Math.floor(Math.random() * n), p = Math.random() < .5 ? { mode: '成組', setSize: R(4) + 1, setPrice: R(500), items: [] } : { mode: '單件', items: [0, 1, 2].map(id => ({ id, price: R(300), bulkQty: Math.random() < .5 ? R(3) + 1 : '', bulkPrice: R(500) })) }, l = [0, 1, 2].map(id => ({ id, qty: R(9) })); if (JSON.stringify(cost(p, l)) !== JSON.stringify(cost_(p, l))) return false; } return true; }), '前後端算錢不一致');

});

const arrive = part('到貨通知與取貨', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login(); await shot('3-posts');
  await p.locator('.card', { hasText: '公館紅棗乾' }).locator('[data-a=notice]').click(); await see('還沒通知 3 筆');
  await p.locator('.tick', { hasText: '阿宏' }).locator('input').uncheck(); await click('到貨了，產生通知（2 筆）'); await see('已標記到貨'); await shot('4-notice');
  assert.match(await p.innerText('#msg'), /【公館紅棗乾】到貨了\n@小魚 @Mei 林\n可以來拿囉/); await see('還沒通知 1 筆');
  await tab('取貨'); await see('可拿的共 $300'); await shot('5-pick');
  await p.locator('.card', { hasText: '小魚' }).locator('[data-a=picked]').click(); await see('已拿 ✓');
  await p.fill('#find', '阿宏'); await see('還沒到貨'); assert.equal(await p.locator('#list h3').count(), 1);
  await p.locator('[data-od]').first().fill(soon); await see('改成'); assert.equal(await ev(() => orderRows_().find(r => r['姓名'] === '阿宏')['取貨日期']), soon);

});

const posts = part('貼文、圖片、設定', async ({ p, ev, see, click, tab, shot, login, png, soon }) => {
  await login();
  await tab('貼文'); await click('新貼文'); await p.fill('#etitle', '測試組合'); await p.fill('#edesc', '護眼明目，好吃'); await see('可能被認定');
  await p.getByLabel('價格', { exact: true }).fill('60'); await click('加一個款式'); await p.locator('[data-k=name]').nth(0).fill('原味'); await p.locator('[data-k=name]').nth(1).fill('抹茶');
  await p.setInputFiles('#file', [1, 2].map(i => ({ name: i + '.png', mimeType: 'image/png', buffer: png }))); await p.getByAltText('圖 2').waitFor(); await shot('6-edit');
  assert.match(await ev(() => aiText(S.edit)), /A 原味 \$60／個\nB 抹茶 \$60／個/);
  await click('上架，產生'); await see('發到 LINE'); await shot('7-publish'); assert.match(await p.innerText('#post'), /A 原味 💰\$60／個[\s\S]*https:[\s\S]*在下面留言：A\+1、B\+1/); await click('完成');
  const kept = await ev(() => { const x = posts_().find(q => q.title === '測試組合'), r = getPhotos(x.photos).data; return x.photos.map(i => r[i].length); }); assert(kept.length === 2 && kept.every(n => n > 1e5 && n <= 4e5));
  await p.locator('.card', { hasText: '測試組合' }).locator('[data-a=edit]').click(); await click('✕'); await click('儲存'); await see('已儲存');
  assert.equal(await ev(() => posts_().find(q => q.title === '測試組合').items.map(i => i.name).join()), '抹茶');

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
  assert.deepEqual(await read('造型吊飾', ['21:36\n某某團購 (500)\nLINE POINTS 20點直達\n留言 5 回應\nabc 丸子\nC+1\n10小時前\nwilly\nB+D各1個，共1組\n9小時前\n花花世界 小美\nb+d 各1個\n謝謝\n9小時前\n⭐店長・貼文者\n@abc 丸子 兩個一組\n6小時前\n說些什麼吧']),
    [['紅', 'abc 丸子', '造型吊飾 C×1', '', '', ''], ['好', 'willy', '造型吊飾 B×1,造型吊飾 D×1', '', '', ''], ['好', '花花世界 小美', '造型吊飾 B×1,造型吊飾 D×1', '', '', '']]);
  assert.equal(await ev(() => Object.keys(__docs).length), 0, '暫存檔沒刪');
  assert(await p.locator('[data-a=import]').isDisabled()); await p.locator('.bad [data-a=skip]').click(); await click('加入訂單（2 筆）'); await see('加入 2 筆');
  const cake = ['留言 6\n回應\n月小亮\n野生藍莓🫐1個* 6吋\n' + d1 + ' (三) 晚上取貨。\n1\n1天前的11:10\n⭐店長・貼文者\n@月小亮 好的\n1天前的11:27\n林小雲\n原味*1，22/23晚取\n1天前的17:01\n林小雲\n' + d1 + ' (w3)晚取\n1天前的17:02\nmaca\n原味4吋1個，' + d2 + '星期二晚上共修前\n取\n15小時前\n明明\n藍莓4吋一個',
    '留言 6\n明明\n藍莓4吋一個\n原味 4吋 兩個\n' + d1 + '(三)取\n12小時前\nLin B\n@Amy 小張 @明明 到貨\n2小時前'];
  assert.deepEqual(await read('手工蛋糕', cake), [['好', '月小亮', 'D 野生藍莓 6吋×1', d1, '晚上', ''], ['紅', '林小雲', '?×1', d1, '晚上', ''], ['好', 'maca', 'A 原味 4吋×1', d2, '晚上', '共修前 取'], ['好', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', ''], ['重複出現', '明明', 'C 野生藍莓 4吋×1,A 原味 4吋×2', d1, '', '']]);
  await see('沒寫清楚'); await shot('8-review'); await p.locator('.bad select').selectOption({ label: 'B 原味 6吋' }); await click('加入訂單（4 筆）'); await see('加入 4 筆'); await shot('9-pick');
  assert.deepEqual((await read('手工蛋糕', cake)).map(r => r[0]), ['登記過', '登記過', '登記過', '登記過', '重複出現']); // 補過尺寸的那筆也認得
  assert.equal((await read('手工蛋糕', ['留言 1\nmaca\n原味4吋3個\n1小時前']))[0][0], '好'); await see('這篇已登記過'); // 改數量要提醒
  assert.deepEqual(await read('公館紅棗乾', ['留言 3\n大頭\n紅棗2包 枸杞1包\n1小時前\n小強\n我要2包紅棗 不要太甜\n1小時前\n安安\n+2\n剛剛']), [['好', '大頭', 'A 紅棗×2,B 枸杞×1', '', '', ''], ['好', '小強', 'A 紅棗×2', '', '', '不要太甜'], ['紅', '安安', '?×2', '', '', '']]);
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
