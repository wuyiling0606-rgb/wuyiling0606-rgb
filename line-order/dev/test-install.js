// node dev/test-install.js [小幫手檔案] [截圖資料夾]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs');
(async () => {
  const file = path.resolve(process.argv[2] || path.join(__dirname, '../install.html')), dir = process.argv[3], b = await chromium.launch(), errs = [];
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\s+$/, '');
  for (const w of [1100, 390]) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.setDefaultTimeout(6000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto('file://' + file);
    const next = () => p.click('[data-next]'), clip = () => p.evaluate(() => navigator.clipboard.readText()), got = {};
    for (let i = 0; i < 8; i++) {
      await p.locator('h2').waitFor(); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' 第 ' + (i + 1) + ' 步橫向溢出');
      const btn = p.locator('[data-copy]'); if (await btn.count()) { const f = await btn.getAttribute('data-copy'); await btn.click(); await p.getByText('已複製，共').waitFor(); got[f] = await clip(); assert((await p.innerText('.good')).includes(String(src(f).split('\n').length))); }
      if (i === 6) {
        const id = 'AKfycb' + 'x'.repeat(60), ok = 'https://script.google.com/macros/s/' + id + '/exec';
        for (const [u, m] of [[ok.replace('exec', 'dev'), /測試用/], ['https://docs.google.com/spreadsheets/d/abc/edit', /試算表的網址/], ['https://script.google.com/home/projects/abc/edit', /編輯程式/], ['hello', /不完整/]]) { await p.fill('#url', u); assert.match(await p.innerText('.err:visible'), m); assert.equal(await p.locator('.link').count(), 0); }
        await p.fill('#url', 'https://script.google.com/a/macros/example.com/s/' + id + '/exec'); await p.getByText('可能屬於公司或學校帳號').waitFor();
        await p.fill('#url', ' ' + ok + '?x=1 '); assert.deepEqual(await p.locator('.link code').allInnerTexts(), [ok, ok + '?page=admin']); await p.locator('.link [data-text]').nth(1).click(); await p.getByText('已複製網址').waitFor(); assert.equal(await clip(), ok + '?page=admin');
      }
      if (dir) { await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); await p.screenshot({ path: path.join(dir, 'in' + w + '-' + (i + 1) + '.png'), fullPage: true }); }
      if (i < 7) await next();
    }
    for (const f of ['Code.gs', 'Index.html', 'appsscript.json']) assert(got[f] === src(f), f + ' 複製出來和原始檔不同，請重跑 build-install.js');
    await p.reload(); await p.getByText('第 8 步').first().waitFor(); for (let i = 0; i < 4; i++) await p.check('#t' + i); await p.getByText('安裝完成').waitFor();
    await c.close();
  }
  // 不能自動複製時，要讓人手動複製
  const p = await b.newPage(); await p.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.execCommand = () => false; }); await p.goto('file://' + file); await p.click('[data-next]'); await p.click('[data-copy]'); await p.getByText('瀏覽器不允許自動複製').waitFor();
  assert.equal(await p.evaluate(() => { const t = document.querySelector('#mt'); return t.value.slice(t.selectionStart, t.selectionEnd); }), src('Code.gs'));
  assert.deepEqual(errs, []); await b.close(); console.log('安裝小幫手：全部通過');
})().catch(e => { console.error(e.stack.slice(0, 1500)); process.exit(1); });
