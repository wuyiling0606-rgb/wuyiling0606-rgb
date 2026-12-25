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
  // 編碼宣告要在最前面（規範為前 1024 位元組），字型放最後，否則部分預覽器無法顯示
  .replace('<head>\n<meta charset="utf-8">', () => '<head>\n<meta charset="utf-8">\n<title>線上登記（試玩）</title>\n<meta name="claude:search" content="團購小店的線上訂購試玩版。顧客可瀏覽新品、搜尋商品、加入數量並送出登記；店家登入後可上架商品、讀取接龍截圖、標記到貨，並依日期查看取貨名單。米白與暖棕色的手機版面，內容皆為示範資料。">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<style>@font-face{font-family:Brush;font-weight:700;font-display:block;src:url(data:font/woff2;base64,' + b64(path.join(__dirname, 'brush.woff2')) + ') format("woff2")}</style>')
  .replace("<script>\nvar PAGE = '<?= page ?>'", () => inject + "location.search.indexOf('page=admin') >= 0 ? 'admin' : 'shop'")
  .replace("'<?= post ?>'", "''")
  .replace('</body>', () => '<script>\n' + r('demo-extra.js') + '</script>\n</body>'));
const enc = fs.readFileSync(out).indexOf('charset='); if (enc < 0 || enc > 1000) { console.error('編碼宣告太後面：' + enc); process.exit(1); }
