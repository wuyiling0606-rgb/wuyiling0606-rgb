// node dev/build-demo.js [輸出檔] [圖1.jpg 圖2.jpg] → 單檔試玩版，假資料、不連網
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = process.argv[2] || path.join(__dirname, '../demo.html');
const pics = process.argv.slice(3).map(f => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'));
if (pics.some(x => x.length > 400000)) { console.error('圖片太大，請先縮到 290 KB 以下的 JPG。'); process.exit(1); }
// 試玩版把兩個檔放在同一頁，名稱一樣會互相蓋掉
const names = t => t.match(/^(?:var|let|const|function) [\w$]+/gm).map(x => x.split(' ')[1]), gs = names(r('../Code.gs')), same = names(r('../Index.html')).filter(n => gs.includes(n));
if (same.length) { console.error('Code.gs 和 Index.html 有同名的：' + same); process.exit(1); }
const inject = '<script>\n' + [r('mock.js'), 'window.POSTERS = ' + JSON.stringify(pics) + ';', r('../Code.gs'), r('seed.js')].join('\n') + '\n</script>\n<script>\nvar PAGE = ';
fs.writeFileSync(out, r('../Index.html')
  .replace('<head>', () => '<head>\n<title>線上登記（試玩）</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">')
  .replace("<script>\nvar PAGE = '<?= page ?>'", () => inject + "location.search.indexOf('page=admin') >= 0 ? 'admin' : 'shop'")
  .replace("'<?= post ?>'", "''")
  .replace('</body>', () => '<script>\n' + r('demo-extra.js') + '</script>\n</body>'));
