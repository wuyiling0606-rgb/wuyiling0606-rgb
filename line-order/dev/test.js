// node dev/build-demo.js && node dev/test.js [截圖資料夾]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
(async () => {
  const shots = process.argv[2], b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = async n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const click = t => p.locator('button:visible', { hasText: t }).first().click();
  await p.goto('file://' + path.resolve(__dirname, '../demo.html'));
  const ev = (f, a) => p.evaluate(f, a);
  // 客人下單
  await p.getByLabel('增加 鮮奶吐司').click(); await p.getByLabel('增加 鮮奶吐司').click(); await shot('1-shop');
  await click('送出登記'); await p.getByText('請填姓名').waitFor();
  await p.fill('#name', '=王小明'); await p.locator('[data-a=date]').first().click(); await click('下午'); await click('送出登記');
  await p.getByText('登記好了').waitFor(); await shot('2-done');
  await click('回到商品頁'); await p.getByText('我登記過的').waitFor();
  assert.equal(await ev(() => orderRows_().filter(r => r['姓名'] === '=王小明').length), 1);
  await click('取消這筆'); await click('再按一次'); await p.getByText('我登記過的').waitFor({ state: 'detached' });
  assert.equal(await ev(() => orderRows_().find(r => r['姓名'] === '=王小明')['狀態']), '已取消');
  // 伺服器端防呆
  const g = await ev(() => { const s = getShop().data, a = s.products[0], q = { requestId: 'x1', name: '測', date: s.settings.dates[0], time: '上午', items: [{ id: a.id, qty: 1 }], total: 120 };
    const t = o => placeOrder(Object.assign({}, q, o));
    return [t({ requestId: 'a', items: [{ id: a.id, qty: 28 }], total: null }).error, t({ requestId: 'b', total: 1 }).error, t({ requestId: 'c', date: '2020-01-01' }).error, t({ requestId: 'd', items: [{ id: a.id, qty: -1 }] }).error,
      t({}).data.code === t({}).data.code, adminData('bad').auth, adminLogin('no').error, (() => { try { setPassword(); return 'OPEN'; } catch (e) { return 'blocked'; } })()]; });
  assert.match(g[0], /只剩/); assert.match(g[1], /價格/); assert.match(g[2], /日期/); assert.match(g[3], /數量/); assert.deepEqual(g.slice(4), [true, true, '密碼不對。', 'blocked']);
  // 商家
  await click('商家登入'); await p.fill('#pw', 'demo1234'); await click('登入'); await p.getByText('要準備').waitFor(); await shot('3-pick');
  await click('拿走了'); await p.getByText('已拿 ✓').waitFor();
  // 拍照上架 → 商品圖 + 貼文
  await click('商品'); await click('拍照上架');
  const png = Buffer.from((await ev(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2200; const x = c.getContext('2d'); for (let i = 0; i < 9000; i++) { x.fillStyle = `hsl(${20 + Math.random() * 30} 60% ${40 + Math.random() * 40}%)`; x.fillRect(Math.random() * 3000, Math.random() * 2200, 90, 90); } return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await p.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: png }); await p.getByAltText('商品照片').waitFor();
  await p.fill('#ename', '奶油可頌'); await p.fill('#eprice', '60'); await p.fill('#eunit', '個'); await click('上架，並產生');
  await p.waitForFunction(() => document.querySelector('#poster') && document.querySelector('#poster').src); await shot('4-publish');
  assert.match(await p.innerText('#post'), /奶油可頌】\$60／個[\s\S]*https:[\s\S]*接龍/);
  await click('完成');
  // 接龍
  const [d1, d2] = await ev(() => settings_().dates.map(d => +d.slice(5, 7) + '/' + +d.slice(8)));
  const wd = await ev(() => '日一二三四五六'[new Date(settings_().dates[1] + 'T00:00').getDay()]);
  const text = ['新品開團 吐司120元', `1. 小美 吐司2 可頌3 ${d1}`, `2、陳太太 2條吐司 3個可頌 ${d2} 下午3點`, `3. 阿國 芋頭酥x12 週${wd}`, `4. 大頭 鮮奶吐司兩條 ${d1} 要切片`, `5. Amy 可頌＋1 1/1`, `6. 林太太 吐司2 芋頭酥6 ${d1}`, '7.'].join('\n');
  await click('貼接龍'); await p.fill('#raw', text); await click('整理'); await p.getByText('核對一下').waitFor(); await shot('5-paste');
  const rows = await ev(() => S.rows.map(r => [r.name, r.date.slice(5), r.time, r.items.map(i => find(i.id).name.slice(-2) + i.qty).join(), r.note, r.dup]));
  const iso = await ev(() => settings_().dates.map(d => d.slice(5)));
  assert.deepEqual(rows, [['小美', iso[0], '', '吐司2,可頌3', '', false], ['陳太太', iso[1], '下午3點', '吐司2,可頌3', '', false], ['阿國', iso[1], '', '頭酥12', '', false], ['大頭', iso[0], '', '吐司2', '要切片', false], ['Amy', '', '', '可頌1', '', false], ['林太太', iso[0], '', '吐司2,頭酥6', '', true]]);
  assert(await p.locator('[data-a=import]').isDisabled());
  await p.locator('.bad select[data-k=date]').selectOption({ index: 1 }); await click('加入取貨表'); await p.getByText('要準備').waitFor(); await shot('6-pick2');
  await click('貼接龍'); await p.fill('#raw', text.replace(/5\. .*\n/, '')); await click('整理'); await p.getByText('已登記過略過 5 筆').waitFor();
  await click('回去重貼'); await p.fill('#raw', `1. 小美 吐司5 ${d1}`); await click('整理'); await p.getByText('同一天已登記過').waitFor();
  // 設定、下架再開
  await click('設定'); await p.fill('#nt', '晚上'); await click('儲存設定'); await p.getByText('已儲存').waitFor();
  assert.deepEqual(await ev(() => settings_().slots), ['上午', '下午', '晚上']); await shot('7-set');
  await click('商品'); await p.locator('[data-a=off]').first().click(); await p.locator('summary').click(); await click('再開一次'); await click('上架，並產生'); await p.locator('#poster').waitFor();
  assert.equal(await ev(() => products_().filter(x => x.on && x.name === '鮮奶吐司').length), 1);
  assert(await ev(() => document.documentElement.scrollWidth <= innerWidth), '橫向溢出');
  assert.deepEqual(errs, []); console.log('全部通過'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
