// node dev/build-demo.js [輸出檔] [海報1.jpg 海報2.jpg 小圖1.jpg 小圖2.jpg] → 單檔試玩版，假資料、不連網
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = process.argv[2] || path.join(__dirname, '../demo.html');
const b64 = f => fs.readFileSync(f).toString('base64'), pics = process.argv.slice(3).map(f => 'data:image/jpeg;base64,' + b64(f)), at = f => path.join(__dirname, 'photos', f), shots = {};
fs.readdirSync(at('')).filter(f => /\.jpg$/.test(f)).forEach(f => { shots[f.slice(0, -4)] = 'data:image/jpeg;base64,' + b64(at(f)); });
if (pics.some(x => x.length > 400000)) { console.error('圖片太大，請先縮到 290 KB 以下的 JPG。'); process.exit(1); }
// 試玩版把兩個檔放在同一頁，名稱一樣會互相蓋掉
const names = t => t.match(/^(?:var|let|const|function) [\w$]+/gm).map(x => x.split(' ')[1]), gs = names(r('../Code.gs')), same = names(r('../Index.html')).filter(n => gs.includes(n));
if (same.length) { console.error('Code.gs 和 Index.html 有同名的：' + same); process.exit(1); }
const inject = '<script>\n' + [r('mock.js'), 'window.BRUSH = true; window.POSTERS = ' + JSON.stringify(pics) + '; window.PHOTOS = ' + JSON.stringify(shots) + ';', r('../Code.gs'), r('seed.js')].join('\n') + '\n</script>\n<script>\nvar PAGE = ';
fs.writeFileSync(out, r('../Index.html')
  .replace('<head>', () => '<head>\n<style>@font-face{font-family:Brush;font-weight:700;font-display:block;src:url(data:font/woff2;base64,' + b64(path.join(__dirname, 'brush.woff2')) + ') format("woff2")}</style>\n<title>線上登記（試玩）</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">')
  .replace("<script>\nvar PAGE = '<?= page ?>'", () => inject + "location.search.indexOf('page=admin') >= 0 ? 'admin' : 'shop'")
  .replace("'<?= post ?>'", "''")
  .replace('</body>', () => '<script>\n' + r('demo-extra.js') + '</script>\n</body>'));
