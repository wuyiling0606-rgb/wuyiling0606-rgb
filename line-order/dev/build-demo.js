// node dev/build-demo.js → 產生 demo.html（單檔、假資料、不連網）
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const inject = '<script>\n' + [r('mock.js'), r('../Code.gs'), r('seed.js')].join('\n') + '\n</script>\n<script>\nvar PAGE = ';
const page = "location.search.indexOf('page=admin') >= 0 ? 'admin' : 'shop'";
fs.writeFileSync(path.join(__dirname, '../demo.html'), r('../Index.html')
  .replace('<head>', () => '<head>\n<title>線上登記（試玩）</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">')
  .replace("<script>\nvar PAGE = '<?= page ?>'", () => inject + page));
