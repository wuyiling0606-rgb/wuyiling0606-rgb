// node dev/build-install.js [輸出檔] → 安裝小幫手，把三個要貼的檔案包進一頁
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const files = {}; ['Code.gs', 'Index.html', 'appsscript.json'].forEach(f => { files[f] = r('../' + f).replace(/\s+$/, ''); }); // 去掉檔尾空行，行號才對得上
JSON.parse(files['appsscript.json']);
fs.writeFileSync(process.argv[2] || path.join(__dirname, '../install.html'), r('install.src.html').replace('/*FILES*/null', () => JSON.stringify(files).replace(/</g, '\\u003c')));
